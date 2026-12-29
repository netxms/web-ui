<script setup>
/** Withdraws a ledger entry: a version with quantity 0 supersedes it. */
import { computed, ref, watch } from 'vue'
import Button from 'primevue/button'
import Dialog from 'primevue/dialog'
import Textarea from 'primevue/textarea'
import FormField from '@/components/common/FormField.vue'
import MutationErrorState from '@/components/common/MutationErrorState.vue'
import { useKpiStatus, useSaveKpiLedgerEntry } from '@/queries/useKpiQueries'
import { formatNumber, kpiText } from '@/utils/kpiDisplay'
import { frozenYears, frozenYearsNote, ledgerContent } from '@/utils/kpiLedger'
import { MAX_JUSTIFICATION_LENGTH } from '@/utils/kpiSetup'

const props = defineProps({
  visible: { type: Boolean, required: true },
  facilityId: { type: Number, required: true },
  entry: { type: Object, default: null },
})

const emit = defineEmits(['update:visible'])

const { data: status } = useKpiStatus(() => (props.visible ? props.facilityId : null))
const { mutate, reset, isPending, error } = useSaveKpiLedgerEntry()

const justification = ref('')
const text = computed(() => justification.value.trim())
const frozenNote = computed(() =>
  frozenYearsNote(frozenYears(status.value?.snapshots, [props.entry])),
)

watch(
  () => props.visible,
  (visible) => {
    if (!visible) return
    reset()
    justification.value = ''
  },
)

function close() {
  emit('update:visible', false)
}

function save() {
  const entry = { ...ledgerContent(props.entry), quantity: 0, justification: text.value }
  mutate({ facilityId: props.facilityId, id: props.entry.id, entry }, { onSuccess: close })
}
</script>

<template>
  <Dialog
    :visible="visible"
    header="Withdraw Ledger Entry"
    modal
    :closable="!isPending"
    :style="{ width: '32rem' }"
    @update:visible="close"
  >
    <div v-if="entry" class="kpi-form">
      <div>
        <p class="kpi-form__subject">
          {{ kpiText('ledgerKind', entry.kind) }}, {{ formatNumber(entry.quantity) }} kWh
        </p>
        <p class="kpi-form__note">
          {{ entry.periodFrom }} – {{ entry.periodTo
          }}<template v-if="entry.externalRef">, reference {{ entry.externalRef }}</template>
        </p>
      </div>
      <MutationErrorState :error="error" />
      <FormField
        label="Justification"
        hint="Why the entry does not count any more."
        required
        :empty="!text"
        v-slot="{ id, describedBy }"
      >
        <Textarea
          :id="id"
          v-model="justification"
          rows="3"
          :maxlength="MAX_JUSTIFICATION_LENGTH"
          :aria-describedby="describedBy"
          class="w-full"
        />
      </FormField>
      <p v-if="frozenNote" class="kpi-form__note">{{ frozenNote }}</p>
      <p class="kpi-form__note">
        The entry stays in the list with quantity 0, and its versions in the history.
      </p>
    </div>

    <template #footer>
      <Button label="Cancel" text severity="secondary" :disabled="isPending" @click="close" />
      <Button label="Withdraw" :disabled="!text" :loading="isPending" @click="save" />
    </template>
  </Dialog>
</template>

<style src="./kpiForm.css" scoped />
