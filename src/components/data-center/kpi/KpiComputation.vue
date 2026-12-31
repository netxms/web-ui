<script setup>
/**
 * Computation of daily records on request: the notice that a setup change calls for it, the dialog
 * that starts it, and the state of the run. The server does not tell which days are outdated, so
 * the notice is only known to the page the change was made on.
 */
import { computed, ref, watch } from 'vue'
import { useConfirm } from 'primevue/useconfirm'
import Button from 'primevue/button'
import DatePicker from 'primevue/datepicker'
import Dialog from 'primevue/dialog'
import InputText from 'primevue/inputtext'
import ProgressBar from 'primevue/progressbar'
import FormField from '@/components/common/FormField.vue'
import MutationErrorState from '@/components/common/MutationErrorState.vue'
import { useBackgroundTask } from '@/queries/useDeviceConfigBackupQueries'
import {
  useComputeMissingKpiDays,
  useInvalidateKpi,
  useKpiCatalog,
  useKpiStatus,
  useRebuildKpiMetrics,
  useRecomputeKpiDays,
} from '@/queries/useKpiQueries'
import { parseDay, toDay } from '@/utils/kpiDisplay'
import { MAX_DIRECT_DAYS, addedDays, explicitRange } from '@/utils/kpiSetup'

const props = defineProps({
  facilityId: { type: Number, required: true },
  /** `{ from?, to? }` offered in the dialog; open ends as in `getKpiWindow` */
  range: { type: Object, default: () => ({}) },
})

const KINDS = {
  recompute: {
    header: 'Recompute Days',
    accept: 'Recompute',
    note: 'Replaces the stored records of these days, settled ones included, with values computed from the current metering profile, proxies, model parameters and collected data. Days without a record are computed too.',
    running: 'Recomputing',
    name: 'Recomputation',
  },
  missing: {
    header: 'Compute Missing Days',
    accept: 'Compute',
    note: 'Computes the days that have no record from the current metering profile, proxies, model parameters and collected data. Existing records stay as they are.',
    running: 'Computing missing days of',
    name: 'Computation of missing days',
  },
}

const confirm = useConfirm()
const status = useKpiStatus(() => props.facilityId)
const { data: catalog } = useKpiCatalog()
const invalidate = useInvalidateKpi()
const recomputation = useRecomputeKpiDays()
const missingComputation = useComputeMissingKpiDays()
const { mutate: rebuildMetrics } = useRebuildKpiMetrics()

const settledOutdated = ref(false)
/** `{ from, to }` of settled days computed with other proxies */
const proxyDays = ref(null)
/** The same with other model parameters */
const parameterDays = ref(null)
/** `{ from, to }` that a declaration added */
const newDays = ref(null)

/** @param {string} slot - tag; slots without a component are not part of the daily records */
function profileChanged(slot) {
  const definition = catalog.value?.slots.find((s) => s.tag === slot)
  if (definition?.component) settledOutdated.value = true
}

/** @param {{ key: string, value: string, previous: string|null }} change */
function declarationChanged({ key, value, previous }) {
  if (key !== 'entryIntoOperation') return
  const days = addedDays(previous, value)
  if (days) newDays.value = { from: days.from, to: newDays.value?.to ?? days.to }
}

/**
 * Adds the settled ones of the changed days to those already noted.
 *
 * @param {import('vue').Ref<{ from: string, to: string }|null>} noted
 * @param {{ from: string, to: string|null }} days - `to` null: open end
 */
function noteSettledDays(noted, { from: first, to: last }) {
  const { firstDay, lastSettledDay } = status.data.value ?? {}
  if (!lastSettledDay) return
  // Recomputing days before the first record would add new ones.
  const starts = [first, noted.value?.from].filter(Boolean).sort()
  const ends = [last ?? lastSettledDay, noted.value?.to].filter(Boolean).sort()
  const days = {
    from: firstDay && firstDay > starts[0] ? firstDay : starts[0],
    to: ends.at(-1) < lastSettledDay ? ends.at(-1) : lastSettledDay,
  }
  if (days.from <= days.to) noted.value = days
}

const proxyChanged = (days) => noteSettledDays(proxyDays, days)
const parametersChanged = (days) => noteSettledDays(parameterDays, days)

const notices = computed(() => {
  const list = []
  // The engine recomputes provisional days itself.
  if (settledOutdated.value && status.data.value?.lastSettledDay) {
    list.push({
      id: 'settled',
      text: 'Settled days still use the previous metering profile.',
      action: 'Recompute…',
      open: () => open(),
      dismiss: () => (settledOutdated.value = false),
    })
  }
  if (proxyDays.value) {
    list.push({
      id: 'proxies',
      text: `Settled days in ${proxyDays.value.from} – ${proxyDays.value.to} still use the previous proxies.`,
      action: 'Recompute…',
      open: () => open('recompute', proxyDays.value),
      dismiss: () => (proxyDays.value = null),
    })
  }
  if (parameterDays.value) {
    list.push({
      id: 'parameters',
      text: `Settled days in ${parameterDays.value.from} – ${parameterDays.value.to} still use the previous model parameters.`,
      action: 'Recompute…',
      open: () => open('recompute', parameterDays.value),
      dismiss: () => (parameterDays.value = null),
    })
  }
  if (newDays.value) {
    const { from: first, to: last } = newDays.value
    list.push({
      id: 'newDays',
      text: `With the earlier entry into operation, ${first} – ${last} may have no records yet.`,
      action: 'Compute missing days…',
      open: () => open('missing', newDays.value),
      dismiss: () => (newDays.value = null),
    })
  }
  return list
})

const visible = ref(false)
const kind = ref('recompute')
const from = ref(null)
const to = ref(null)
const reason = ref('')

const texts = computed(() => KINDS[kind.value])
const computation = computed(() => (kind.value === 'missing' ? missingComputation : recomputation))
const isPending = computed(() => computation.value.isPending.value)
const error = computed(() => computation.value.error.value)

/**
 * @param {'recompute'|'missing'} [what]
 * @param {{ from?: string, to?: string }} [range] - days to offer
 */
function open(what = 'recompute', range = props.range) {
  kind.value = what
  computation.value.reset()
  const days = explicitRange(range)
  from.value = parseDay(days.from)
  to.value = parseDay(days.to)
  reason.value = ''
  visible.value = true
}

const reversed = computed(() => !!from.value && !!to.value && from.value > to.value)
const canStart = computed(
  () =>
    !!from.value &&
    !!to.value &&
    !reversed.value &&
    (kind.value === 'missing' || !!reason.value.trim()),
)
const inBackground = computed(() => {
  if (!from.value || !to.value) return false
  return Math.round((to.value - from.value) / 86400000) + 1 > MAX_DIRECT_DAYS
})

/**
 * `{ kind, from, to, taskId, computedDays, notices }`, or `{ kind: 'rebuild', phase, reason }`;
 * the notices a run takes away come back when it does not complete.
 */
const run = ref(null)
const { data: task, error: taskError } = useBackgroundTask(() => run.value?.taskId ?? null)

const phase = computed(() => {
  if (!run.value) return null
  if (run.value.kind === 'rebuild') return run.value.phase
  if (!run.value.taskId) return 'completed'
  if (taskError.value) return 'unknown'
  return ['completed', 'failed'].includes(task.value?.state) ? task.value.state : 'running'
})
const running = computed(() => phase.value === 'running')

watch(phase, (value) => {
  if (!run.value?.taskId || !value || value === 'running') return
  if (value !== 'completed') {
    settledOutdated.value ||= run.value.notices.settledOutdated
    newDays.value ??= run.value.notices.newDays
    proxyDays.value ??= run.value.notices.proxyDays
    parameterDays.value ??= run.value.notices.parameterDays
  }
  // A failed run has computed the days before the one it stopped at.
  invalidate()
})

function start() {
  const days = { from: toDay(from.value), to: toDay(to.value) }
  const what = kind.value
  const request = what === 'missing' ? days : { ...days, reason: reason.value.trim() }
  computation.value.mutate(
    { facilityId: props.facilityId, request },
    {
      onSuccess: (result) => {
        const recomputed = what === 'recompute'
        const covered = (range) =>
          range && days.from <= range.from && days.to >= range.to ? range : null
        const taken = {
          settledOutdated: recomputed && settledOutdated.value,
          proxyDays: recomputed ? covered(proxyDays.value) : null,
          parameterDays: recomputed ? covered(parameterDays.value) : null,
          newDays: covered(newDays.value),
        }
        if (taken.settledOutdated) settledOutdated.value = false
        if (taken.proxyDays) proxyDays.value = null
        if (taken.parameterDays) parameterDays.value = null
        if (taken.newDays) newDays.value = null
        run.value = {
          kind: what,
          ...days,
          taskId: result?.taskId ?? null,
          computedDays: result?.computedDays ?? null,
          notices: taken,
        }
        visible.value = false
      },
    },
  )
}

function rebuild() {
  confirm.require({
    header: 'Rebuild Mirrored Metrics',
    message: 'Rebuild mirrored metrics',
    details: [
      'All collected values of the metrics that mirror the daily records are deleted and written again from these records.',
      'The daily records do not change.',
    ],
    icon: 'pi pi-exclamation-triangle',
    rejectLabel: 'Cancel',
    acceptLabel: 'Rebuild',
    accept: () => {
      run.value = { kind: 'rebuild', phase: 'running' }
      rebuildMetrics(props.facilityId, {
        onSuccess: () => (run.value = { kind: 'rebuild', phase: 'completed' }),
        onError: (err) => (run.value = { kind: 'rebuild', phase: 'failed', reason: err?.message }),
      })
    },
  })
}

function rebuildText() {
  switch (phase.value) {
    case 'running':
      return 'Rebuilding mirrored metrics.'
    case 'completed':
      return 'Mirrored metrics rebuilt from the daily records.'
    default:
      return `Mirrored metrics could not be rebuilt: ${run.value.reason || 'the server gave no reason'}`
  }
}

function completedText(days) {
  if (run.value.kind === 'recompute') return `Recomputed ${days}.`
  const count = run.value.computedDays
  if (count == null) return `Computed the missing days of ${days}.`
  return count
    ? `Computed ${count} missing ${count === 1 ? 'day' : 'days'} of ${days}.`
    : `Nothing to compute in ${days}: every day that can be computed has a record.`
}

const runText = computed(() => {
  if (!run.value) return ''
  if (run.value.kind === 'rebuild') return rebuildText()
  const days = `${run.value.from} – ${run.value.to}`
  const { running: verb, name } = KINDS[run.value.kind]
  switch (phase.value) {
    case 'running':
      return `${verb} ${days}. The server continues if you leave this page.`
    case 'completed':
      return completedText(days)
    case 'failed':
      return `${name} (${days}) failed: ${task.value?.failureReason || 'the server gave no reason'}`
    default:
      return `${name} (${days}) was started, but the server no longer reports its state.`
  }
})

const PHASE_ICONS = {
  completed: 'pi pi-check-circle',
  failed: 'pi pi-times-circle',
  unknown: 'pi pi-question-circle',
}

defineExpose({
  open,
  rebuild,
  running,
  profileChanged,
  declarationChanged,
  proxyChanged,
  parametersChanged,
})
</script>

<template>
  <div v-if="notices.length || run" class="kpi-computation">
    <div
      v-for="notice in notices"
      :key="notice.id"
      class="kc-strip kc-strip--warning"
      role="status"
    >
      <i class="pi pi-exclamation-triangle" aria-hidden="true" />
      <span class="kc-strip__text">{{ notice.text }}</span>
      <Button
        :label="notice.action"
        size="small"
        severity="secondary"
        :disabled="running"
        @click="notice.open()"
      />
      <Button
        icon="pi pi-times"
        size="small"
        text
        severity="secondary"
        aria-label="Dismiss notice"
        @click="notice.dismiss()"
      />
    </div>
    <div v-if="run" class="kc-strip" :class="`kc-strip--${phase}`" role="status">
      <i v-if="!running" :class="PHASE_ICONS[phase]" aria-hidden="true" />
      <span class="kc-strip__text">{{ runText }}</span>
      <ProgressBar
        v-if="running"
        :value="task?.progress ?? 0"
        :show-value="false"
        :mode="task?.progress ? 'determinate' : 'indeterminate'"
        class="kc-strip__progress"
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
    :header="texts.header"
    modal
    :closable="!isPending"
    :style="{ width: '32rem' }"
  >
    <div class="kpi-form">
      <MutationErrorState :error="error" />
      <p class="kpi-form__note">{{ texts.note }}</p>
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
      <p v-if="reversed" role="alert" class="kc-error">The first day is after the last one.</p>
      <p v-else-if="inBackground" class="kpi-form__note">
        This period is computed in the background.
      </p>
      <FormField
        v-if="kind === 'recompute'"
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
      <Button :label="texts.accept" :disabled="!canStart" :loading="isPending" @click="start" />
    </template>
  </Dialog>
</template>

<style src="./kpiForm.css" scoped />

<style scoped>
.kpi-computation {
  display: flex;
  flex-direction: column;
  gap: 0.5rem;
}

.kc-strip {
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  gap: 0.5rem;
  padding: 0.375rem 0.75rem;
  border: 1px solid var(--p-content-border-color);
  border-radius: var(--p-border-radius-md);
  font-size: 0.875rem;
}

.kc-strip--warning,
.kc-strip--unknown {
  border-color: transparent;
  background: var(--netxms-status-warning-bg);
  color: var(--netxms-status-warning-text);
}

.kc-strip__text {
  flex: 1 1 16rem;
  overflow-wrap: anywhere;
}

.kc-strip__progress {
  flex: 1 1 8rem;
  height: 0.5rem;
}

.kc-strip--failed,
.kc-error {
  color: var(--p-red-500);
}

.kc-error {
  margin: 0;
  font-size: 0.8125rem;
}
</style>
