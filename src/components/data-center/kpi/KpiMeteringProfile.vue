<script setup>
/** How each quantity of a facility is metered: one row per quantity, stored through a dialog. */
import { computed, ref } from 'vue'
import { useConfirm } from 'primevue/useconfirm'
import { useToast } from 'primevue/usetoast'
import Button from 'primevue/button'
import AppTable from '@/components/common/AppTable.vue'
import KpiProfileDialog from './KpiProfileDialog.vue'
import {
  useDeleteKpiProfileRecord,
  useKpiCatalog,
  useKpiMeteringProfile,
} from '@/queries/useKpiQueries'
import { formatLevel, kpiText, slotLabel } from '@/utils/kpiDisplay'
import { configurableSlots } from '@/utils/kpiSetup'

const props = defineProps({
  facilityId: { type: Number, required: true },
  canManage: { type: Boolean, default: false },
})

/** @event changed {string} - tag of the slot whose record was saved or cleared */
const emit = defineEmits(['changed'])

const confirm = useConfirm()
const toast = useToast()

const catalog = useKpiCatalog()
const profile = useKpiMeteringProfile(() => props.facilityId)
const { mutateAsync: deleteRecord } = useDeleteKpiProfileRecord()

const error = computed(() => profile.error.value ?? catalog.error.value)
const loading = computed(() => profile.isLoading.value || catalog.isLoading.value)

const columns = computed(() => [
  { id: 'label', field: 'label', label: 'Quantity', width: 220 },
  { id: 'state', field: 'state', label: 'State', width: 120 },
  { id: 'expected', field: 'expected', label: 'Expected meters', width: 130 },
  { id: 'level', field: 'level', label: 'Summing level', width: 190 },
  { id: 'comments', field: 'comments', label: 'Comment', width: 240 },
  ...(props.canManage ? [{ id: 'actions', field: 'actions', label: '', width: 90 }] : []),
])

const recordOf = (tag) => profile.data.value?.find((record) => record.slot === tag) ?? null

const rows = computed(() => {
  if (!profile.data.value) return []
  return configurableSlots(catalog.data.value?.slots).map(({ tag }) => {
    const record = recordOf(tag)
    return {
      id: tag,
      label: slotLabel(tag),
      declared: !!record,
      state: record ? kpiText('slotState', record.state) : 'Not declared',
      expected: record?.state === 'METERED' ? record.expectedBindings : '',
      level: formatLevel(record?.summingLevel),
      comments: record?.comments ?? '',
    }
  })
})

const dialogVisible = ref(false)
const editedSlot = ref(null)

function edit(row) {
  if (!props.canManage) return
  editedSlot.value = row.id
  dialogVisible.value = true
}

function clear(row) {
  confirm.require({
    header: 'Clear Metering Profile',
    message: 'Clear metering profile record',
    subject: row.label,
    details: [
      'The quantity counts as absent until it is declared again.',
      'The comment is lost with the record.',
    ],
    icon: 'pi pi-exclamation-triangle',
    rejectLabel: 'Cancel',
    acceptLabel: 'Clear',
    acceptClass: 'p-button-danger',
    accept: async () => {
      try {
        await deleteRecord({ facilityId: props.facilityId, slot: row.id })
      } catch (err) {
        toast.add({
          severity: 'error',
          summary: 'Clear Failed',
          detail: err?.message || 'The record could not be cleared.',
          life: 5000,
        })
        return
      }
      emit('changed', row.id)
    },
  })
}
</script>

<template>
  <div class="kpi-setup-table">
    <AppTable
      :columns="columns"
      :rows="rows"
      :loading="loading"
      :error="error"
      :row-class="canManage ? () => 'kpi-setup-table__row' : null"
      resize-fit
      @row-click="edit"
      @retry="error === catalog.error.value ? catalog.refetch() : profile.refetch()"
    >
      <template #cell="{ col, row }">
        <span v-if="col.id === 'label'" :title="row.id">{{ row.label }}</span>
        <span
          v-else-if="col.id === 'state'"
          :class="{ 'kpi-setup-table__missing': !row.declared }"
          >{{ row.state }}</span
        >
        <span v-else-if="col.id === 'actions'" class="kpi-setup-table__actions">
          <Button
            icon="pi pi-pencil"
            text
            size="small"
            severity="secondary"
            :aria-label="`Edit ${row.label}`"
            @click.stop="edit(row)"
          />
          <Button
            icon="pi pi-eraser"
            text
            size="small"
            severity="secondary"
            :disabled="!row.declared"
            :aria-label="`Clear ${row.label}`"
            @click.stop="clear(row)"
          />
        </span>
        <template v-else>{{ row[col.field] }}</template>
      </template>
    </AppTable>

    <KpiProfileDialog
      v-model:visible="dialogVisible"
      :facility-id="facilityId"
      :slot-tag="editedSlot"
      :record="recordOf(editedSlot)"
      @saved="emit('changed', $event)"
    />
  </div>
</template>

<style src="./kpiSetupTable.css" scoped />
