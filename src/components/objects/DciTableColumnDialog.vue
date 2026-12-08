<script setup>
import { ref, computed, watch } from 'vue'
import Dialog from 'primevue/dialog'
import Button from 'primevue/button'
import InputText from 'primevue/inputtext'
import Select from 'primevue/select'
import Checkbox from 'primevue/checkbox'
import FormField from '@/components/common/FormField.vue'
import {
  TABLE_COLUMN_AGGREGATIONS,
  TABLE_COLUMN_DATA_TYPES,
  columnAggregation,
  newTableColumn,
  withAggregation,
} from '@/utils/dciTableColumns'
import { normalizeOid, oidError } from '@/utils/snmpOid'

const props = defineProps({
  visible: { type: Boolean, required: true },
  /** The column to edit; null adds one. */
  column: { type: Object, default: null },
  /** Names of the other columns. */
  existingNames: { type: Array, default: () => [] },
})

const emit = defineEmits(['update:visible', 'save'])

const name = ref('')
const displayName = ref('')
const dataType = ref('int32')
const aggregation = ref(0)
const instanceColumn = ref(false)
const snmpOid = ref('')
const convertSnmpStringToHex = ref(false)

watch(
  () => props.visible,
  (open) => {
    if (!open) return
    const column = props.column ?? newTableColumn()
    name.value = column.name ?? ''
    displayName.value = column.displayName ?? ''
    dataType.value = column.dataType ?? 'int32'
    aggregation.value = columnAggregation(column)
    instanceColumn.value = !!column.instanceColumn
    snmpOid.value = column.snmpOid ?? ''
    convertSnmpStringToHex.value = !!column.convertSnmpStringToHex
  },
  { immediate: true },
)

const trimmedName = computed(() => name.value.trim())
const nameError = computed(() =>
  props.existingNames.includes(trimmedName.value) ? 'A column with this name already exists.' : '',
)
const snmpOidError = computed(() => (snmpOid.value.trim() ? oidError(snmpOid.value) : ''))
const canSave = computed(() => !!trimmedName.value && !nameError.value && !snmpOidError.value)

function save() {
  if (!canSave.value) return
  const base = props.column ?? newTableColumn()
  const oid = normalizeOid(snmpOid.value)
  emit(
    'save',
    withAggregation(
      {
        ...base,
        name: trimmedName.value,
        displayName: displayName.value.trim() || trimmedName.value,
        dataType: dataType.value,
        instanceColumn: instanceColumn.value,
        snmpOid: oid || null,
        convertSnmpStringToHex: convertSnmpStringToHex.value,
      },
      aggregation.value,
    ),
  )
  emit('update:visible', false)
}

function cancel() {
  emit('update:visible', false)
}
</script>

<template>
  <Dialog
    :visible="visible"
    :header="column ? 'Edit Column' : 'Add Column'"
    modal
    :style="{ width: '520px' }"
    :breakpoints="{ '640px': '95vw' }"
    @update:visible="emit('update:visible', $event)"
  >
    <div class="column-form">
      <FormField
        label="Name"
        required
        :empty="!trimmedName"
        :error="nameError"
        v-slot="{ id, describedBy }"
      >
        <InputText
          :id="id"
          v-model="name"
          :aria-describedby="describedBy"
          :invalid="!!nameError"
          spellcheck="false"
          autofocus
          class="full-width"
          @keydown.enter.prevent="save"
        />
      </FormField>
      <FormField label="Display name" v-slot="{ id }">
        <InputText
          :id="id"
          v-model="displayName"
          :placeholder="trimmedName"
          class="full-width"
          @keydown.enter.prevent="save"
        />
      </FormField>

      <div class="form-row-inline">
        <FormField label="Data type" v-slot="{ id }">
          <Select
            v-model="dataType"
            :input-id="id"
            :options="TABLE_COLUMN_DATA_TYPES"
            option-label="label"
            option-value="value"
            class="full-width"
          />
        </FormField>
        <FormField label="Aggregation" v-slot="{ id }">
          <Select
            v-model="aggregation"
            :input-id="id"
            :options="TABLE_COLUMN_AGGREGATIONS"
            option-label="label"
            option-value="value"
            class="full-width"
          />
        </FormField>
      </div>

      <div class="checkbox-row">
        <Checkbox v-model="instanceColumn" input-id="column-instance" binary />
        <label for="column-instance">This column is the instance (key) column</label>
      </div>

      <FormField label="SNMP object ID" :error="snmpOidError" v-slot="{ id, describedBy }">
        <InputText
          :id="id"
          v-model="snmpOid"
          :aria-describedby="describedBy"
          :invalid="!!snmpOidError"
          spellcheck="false"
          class="full-width mono"
          @keydown.enter.prevent="save"
        />
      </FormField>
      <div class="checkbox-row">
        <Checkbox v-model="convertSnmpStringToHex" input-id="column-hex" binary />
        <label for="column-hex">Convert SNMP value to hexadecimal string</label>
      </div>
    </div>

    <template #footer>
      <Button label="Cancel" severity="secondary" text @click="cancel" />
      <Button
        label="Save"
        severity="primary"
        icon="pi pi-check"
        :disabled="!canSave"
        @click="save"
      />
    </template>
  </Dialog>
</template>

<style scoped>
.column-form {
  display: flex;
  flex-direction: column;
  gap: 0.875rem;
}

.full-width {
  width: 100%;
}

.mono {
  font-family: var(--font-mono);
}

.checkbox-row {
  display: flex;
  align-items: center;
  gap: 0.5rem;
}

.checkbox-row label {
  cursor: pointer;
}
</style>
