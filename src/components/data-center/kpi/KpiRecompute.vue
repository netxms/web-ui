<script setup>
/**
 * Recomputation of daily records: the notice that a setup change calls for it, the dialog that
 * starts it, and the state of the run. The server does not tell which days are outdated, so the
 * notice is only known to the page the change was made on.
 */
import { computed, ref, watch } from 'vue'
import Button from 'primevue/button'
import DatePicker from 'primevue/datepicker'
import Dialog from 'primevue/dialog'
import InputText from 'primevue/inputtext'
import ProgressBar from 'primevue/progressbar'
import FormField from '@/components/common/FormField.vue'
import MutationErrorState from '@/components/common/MutationErrorState.vue'
import { useBackgroundTask } from '@/queries/useDeviceConfigBackupQueries'
import {
  useInvalidateKpi,
  useKpiCatalog,
  useKpiStatus,
  useRecomputeKpiDays,
} from '@/queries/useKpiQueries'
import { parseDay, toDay } from '@/utils/kpiDisplay'
import { MAX_DIRECT_DAYS, explicitRange, opensEarlierDays } from '@/utils/kpiSetup'

const props = defineProps({
  facilityId: { type: Number, required: true },
  /** `{ from?, to? }` offered in the dialog; open ends as in `getKpiWindow` */
  range: { type: Object, default: () => ({}) },
})

const NOTICES = {
  profile: 'Settled days still use the previous metering profile.',
  earlierDays: 'Days after the new entry into operation may have no record yet.',
}

const status = useKpiStatus(() => props.facilityId)
const { data: catalog } = useKpiCatalog()
const invalidate = useInvalidateKpi()
const { mutate, reset, isPending, error } = useRecomputeKpiDays()

const pendingChanges = ref(new Set())
const notices = computed(() =>
  [...pendingChanges.value]
    // The engine recomputes provisional days itself.
    .filter((change) => change !== 'profile' || status.data.value?.lastSettledDay)
    .map((change) => NOTICES[change]),
)

/** @param {string} slot - tag; slots without a component are not part of the daily records */
function profileChanged(slot) {
  const definition = catalog.value?.slots.find((s) => s.tag === slot)
  if (definition?.component) pendingChanges.value.add('profile')
}

/** @param {{ key: string, value: string, previous: string|null }} change */
function declarationChanged({ key, value, previous }) {
  if (key === 'entryIntoOperation' && opensEarlierDays(previous, value)) {
    pendingChanges.value.add('earlierDays')
  }
}

const visible = ref(false)
const from = ref(null)
const to = ref(null)
const reason = ref('')

function open() {
  reset()
  const days = explicitRange(props.range)
  from.value = parseDay(days.from)
  to.value = parseDay(days.to)
  reason.value = ''
  visible.value = true
}

const reversed = computed(() => !!from.value && !!to.value && from.value > to.value)
const canStart = computed(
  () => !!from.value && !!to.value && !reversed.value && !!reason.value.trim(),
)
const inBackground = computed(() => {
  if (!from.value || !to.value) return false
  return Math.round((to.value - from.value) / 86400000) + 1 > MAX_DIRECT_DAYS
})

/** `{ from, to, taskId, changes }`; `changes` come back when the run does not complete. */
const run = ref(null)
const { data: task, error: taskError } = useBackgroundTask(() => run.value?.taskId ?? null)

const phase = computed(() => {
  if (!run.value) return null
  if (!run.value.taskId) return 'completed'
  if (taskError.value) return 'unknown'
  return ['completed', 'failed'].includes(task.value?.state) ? task.value.state : 'running'
})
const running = computed(() => phase.value === 'running')

watch(phase, (value) => {
  if (!run.value?.taskId || !value || value === 'running') return
  if (value !== 'completed') {
    for (const change of run.value.changes) pendingChanges.value.add(change)
  }
  // A failed run has recomputed the days before the one it stopped at.
  invalidate()
})

function start() {
  const days = { from: toDay(from.value), to: toDay(to.value) }
  mutate(
    { facilityId: props.facilityId, request: { ...days, reason: reason.value.trim() } },
    {
      onSuccess: (result) => {
        run.value = {
          ...days,
          taskId: result?.taskId ?? null,
          changes: [...pendingChanges.value],
        }
        pendingChanges.value.clear()
        visible.value = false
      },
    },
  )
}

const runText = computed(() => {
  if (!run.value) return ''
  const days = `${run.value.from} – ${run.value.to}`
  switch (phase.value) {
    case 'running':
      return `Recomputing ${days}. The server continues if you leave this page.`
    case 'completed':
      return `Recomputed ${days}.`
    case 'failed':
      return `Recomputation of ${days} failed: ${task.value?.failureReason || 'the server gave no reason'}`
    default:
      return `Recomputation of ${days} was started, but the server no longer reports its state.`
  }
})

const PHASE_ICONS = {
  completed: 'pi pi-check-circle',
  failed: 'pi pi-times-circle',
  unknown: 'pi pi-question-circle',
}

defineExpose({ open, running, profileChanged, declarationChanged })
</script>

<template>
  <div v-if="notices.length || run" class="kpi-recompute">
    <div v-if="notices.length" class="kr-strip kr-strip--warning" role="status">
      <i class="pi pi-exclamation-triangle" aria-hidden="true" />
      <span class="kr-strip__text">{{ notices.join(' ') }}</span>
      <Button
        label="Recompute…"
        size="small"
        severity="secondary"
        :disabled="running"
        @click="open"
      />
      <Button
        icon="pi pi-times"
        size="small"
        text
        severity="secondary"
        aria-label="Dismiss notice"
        @click="pendingChanges.clear()"
      />
    </div>
    <div v-if="run" class="kr-strip" :class="`kr-strip--${phase}`" role="status">
      <i v-if="!running" :class="PHASE_ICONS[phase]" aria-hidden="true" />
      <span class="kr-strip__text">{{ runText }}</span>
      <ProgressBar
        v-if="running"
        :value="task?.progress ?? 0"
        :show-value="false"
        :mode="task?.progress ? 'determinate' : 'indeterminate'"
        class="kr-strip__progress"
      />
      <Button
        v-else
        icon="pi pi-times"
        size="small"
        text
        severity="secondary"
        aria-label="Dismiss result"
        @click="run = null"
      />
    </div>
  </div>

  <Dialog
    v-model:visible="visible"
    header="Recompute Days"
    modal
    :closable="!isPending"
    :style="{ width: '32rem' }"
  >
    <div class="kpi-form">
      <MutationErrorState :error="error" />
      <p class="kpi-form__note">
        Replaces the stored records of these days, settled ones included, with values computed from
        the current metering profile, proxies and collected data. Days without a record are computed
        too.
      </p>
      <div class="kpi-form__days">
        <FormField label="First day" required :empty="!from" v-slot="{ id }">
          <DatePicker
            v-model="from"
            :input-id="id"
            date-format="yy-mm-dd"
            :invalid="reversed"
            show-icon
            fluid
          />
        </FormField>
        <FormField label="Last day" required :empty="!to" v-slot="{ id }">
          <DatePicker
            v-model="to"
            :input-id="id"
            date-format="yy-mm-dd"
            :invalid="reversed"
            show-icon
            fluid
          />
        </FormField>
      </div>
      <p v-if="reversed" role="alert" class="kr-error">The first day is after the last one.</p>
      <p v-else-if="inBackground" class="kpi-form__note">
        This period is computed in the background.
      </p>
      <FormField
        label="Reason"
        hint="Written to the audit log."
        required
        :empty="!reason.trim()"
        v-slot="{ id, describedBy }"
      >
        <InputText
          :id="id"
          v-model="reason"
          :aria-describedby="describedBy"
          :maxlength="255"
          class="w-full"
        />
      </FormField>
    </div>
    <template #footer>
      <Button
        label="Cancel"
        text
        severity="secondary"
        :disabled="isPending"
        @click="visible = false"
      />
      <Button label="Recompute" :disabled="!canStart" :loading="isPending" @click="start" />
    </template>
  </Dialog>
</template>

<style src="./kpiForm.css" scoped />

<style scoped>
.kpi-recompute {
  display: flex;
  flex-direction: column;
  gap: 0.5rem;
}

.kr-strip {
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  gap: 0.5rem;
  padding: 0.375rem 0.75rem;
  border: 1px solid var(--p-content-border-color);
  border-radius: var(--p-border-radius-md);
  font-size: 0.875rem;
}

.kr-strip--warning,
.kr-strip--unknown {
  border-color: transparent;
  background: var(--netxms-status-warning-bg);
  color: var(--netxms-status-warning-text);
}

.kr-strip__text {
  flex: 1 1 16rem;
  overflow-wrap: anywhere;
}

.kr-strip__progress {
  flex: 1 1 8rem;
  height: 0.5rem;
}

.kr-strip--failed,
.kr-error {
  color: var(--p-red-500);
}

.kr-error {
  margin: 0;
  font-size: 0.8125rem;
}
</style>
