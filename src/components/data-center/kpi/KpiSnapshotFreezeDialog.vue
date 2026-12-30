<script setup>
/** Freezes the first or the next version of a year's snapshot, which nobody can undo. */
import { computed, ref, watch } from 'vue'
import Button from 'primevue/button'
import Dialog from 'primevue/dialog'
import Textarea from 'primevue/textarea'
import FormField from '@/components/common/FormField.vue'
import MutationErrorState from '@/components/common/MutationErrorState.vue'
import { useFreezeKpiSnapshot } from '@/queries/useKpiQueries'
import { MAX_REASON_LENGTH } from '@/utils/kpiSnapshots'

const props = defineProps({
  visible: { type: Boolean, required: true },
  facilityId: { type: Number, required: true },
  year: { type: Number, default: null },
  /** Null for a year without a snapshot */
  currentVersion: { type: Number, default: null },
})

const emit = defineEmits(['update:visible'])

const { mutate, reset, isPending, error } = useFreezeKpiSnapshot()

const reason = ref('')
const text = computed(() => reason.value.trim())
const supersedes = computed(() => props.currentVersion != null)
const canFreeze = computed(() => !supersedes.value || !!text.value)

watch(
  () => props.visible,
  (visible) => {
    if (!visible) return
    reset()
    reason.value = ''
  },
)

function close() {
  emit('update:visible', false)
}

function freeze() {
  const request = { year: props.year, ...(text.value && { reason: text.value }) }
  mutate({ facilityId: props.facilityId, request }, { onSuccess: close })
}
</script>

<template>
  <Dialog
    :visible="visible"
    :header="supersedes ? 'Freeze New Snapshot Version' : 'Freeze Annual Snapshot'"
    modal
    :closable="!isPending"
    :style="{ width: '34rem' }"
    @update:visible="close"
  >
    <div class="kpi-form">
      <div>
        <p class="kpi-form__subject">Reporting year {{ year }}</p>
        <p class="kpi-form__note">
          <template v-if="supersedes">
            Version {{ currentVersion + 1 }} is frozen from the current data and supersedes version
            {{ currentVersion }}, which stays available.
          </template>
          <template v-else>
            The results of the year are frozen from the current data. The server also does this by
            itself once every day of the year is settled.
          </template>
        </p>
      </div>
      <MutationErrorState :error="error" />
      <FormField
        label="Reason"
        :hint="supersedes ? 'What changed since the previous version.' : ''"
        :required="supersedes"
        :empty="supersedes && !text"
        v-slot="{ id, describedBy }"
      >
        <Textarea
          :id="id"
          v-model="reason"
          rows="3"
          :maxlength="MAX_REASON_LENGTH"
          :aria-describedby="describedBy"
          class="w-full"
        />
      </FormField>
      <p class="kpi-form__warning">
        <i class="pi pi-exclamation-triangle" aria-hidden="true" />
        A frozen version cannot be changed or deleted, and declared values in effect in {{ year }}
        can no longer be replaced.
      </p>
    </div>

    <template #footer>
      <Button label="Cancel" text severity="secondary" :disabled="isPending" @click="close" />
      <Button label="Freeze" :disabled="!canFreeze" :loading="isPending" @click="freeze" />
    </template>
  </Dialog>
</template>

<style src="./kpiForm.css" scoped />

<style scoped>
.kpi-form__warning {
  display: flex;
  align-items: baseline;
  gap: 0.5rem;
  margin: 0;
  font-size: 0.875rem;
}

.kpi-form__warning i {
  color: var(--netxms-status-minor);
}
</style>
