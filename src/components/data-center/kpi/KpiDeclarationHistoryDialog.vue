<script setup>
/** Every value declared for one key, the latest first. */
import { computed } from 'vue'
import Dialog from 'primevue/dialog'
import AppTable from '@/components/common/AppTable.vue'
import { useUserDirectory } from '@/queries/useUserQueries'
import { kpiText } from '@/utils/kpiDisplay'
import { declarationValueText } from '@/utils/kpiSetup'
import { formatDateTime } from '@/utils/timeFormat'

const props = defineProps({
  visible: { type: Boolean, required: true },
  /** `{ key, format, values }` from the catalog */
  definition: { type: Object, default: null },
  records: { type: Array, default: () => [] },
})

defineEmits(['update:visible'])

const { users } = useUserDirectory({ enabled: () => props.visible })

const COLUMNS = [
  { id: 'effectiveFrom', field: 'effectiveFrom', label: 'Effective from', width: 120 },
  { id: 'value', field: 'value', label: 'Value', width: 240 },
  { id: 'createdAt', field: 'createdAt', label: 'Declared', width: 170 },
  { id: 'createdBy', field: 'createdBy', label: 'By', width: 130 },
  { id: 'frozen', field: 'frozen', label: '', width: 80 },
]

function userName(id) {
  return users.value.find((user) => user.id === id)?.name ?? `[${id}]`
}

const rows = computed(() =>
  props.records
    .map((record) => ({
      id: record.effectiveFrom,
      effectiveFrom: record.effectiveFrom,
      value: declarationValueText(props.definition?.format, record.value),
      createdAt: formatDateTime(record.createdAt),
      createdBy: userName(record.createdBy),
      frozen: record.frozen ? 'Frozen' : '',
    }))
    .sort((a, b) => b.effectiveFrom.localeCompare(a.effectiveFrom)),
)
</script>

<template>
  <Dialog
    :visible="visible"
    :header="definition ? kpiText('declaration', definition.key) : ''"
    modal
    :style="{ width: '48rem' }"
    @update:visible="$emit('update:visible', false)"
  >
    <div class="kpi-form">
      <div class="kdh-table">
        <AppTable :columns="COLUMNS" :rows="rows" resize-fit>
          <template #empty>Nothing declared.</template>
        </AppTable>
      </div>
      <p v-if="records.some((record) => record.frozen)" class="kpi-form__note">
        A frozen value is part of an annual snapshot and cannot be replaced.
      </p>
    </div>
  </Dialog>
</template>

<style src="./kpiForm.css" scoped />

<style scoped>
.kdh-table {
  display: grid;
  grid-template-columns: minmax(0, 1fr);
}
</style>
