<script setup>
/** Adds a ledger entry, or corrects one with a new version. */
import { computed, ref, watch } from 'vue'
import Button from 'primevue/button'
import Checkbox from 'primevue/checkbox'
import DatePicker from 'primevue/datepicker'
import Dialog from 'primevue/dialog'
import InputNumber from 'primevue/inputnumber'
import InputText from 'primevue/inputtext'
import Select from 'primevue/select'
import Textarea from 'primevue/textarea'
import FormField from '@/components/common/FormField.vue'
import MutationErrorState from '@/components/common/MutationErrorState.vue'
import { useKpiStatus, useSaveKpiLedgerEntry } from '@/queries/useKpiQueries'
import { kpiText, parseDay, toDay } from '@/utils/kpiDisplay'
import {
  ENERGY_TYPES,
  LEDGER_KINDS,
  MAX_REFERENCE_LENGTH,
  frozenYears,
  frozenYearsNote,
} from '@/utils/kpiLedger'
import { MAX_JUSTIFICATION_LENGTH } from '@/utils/kpiSetup'

const props = defineProps({
  visible: { type: Boolean, required: true },
  facilityId: { type: Number, required: true },
  /** The entry to correct; null for a new one */
  entry: { type: Object, default: null },
  /** Reporting year a new entry covers by default */
  year: { type: Number, required: true },
})

/** @event saved {object} - content of the entry */
const emit = defineEmits(['update:visible', 'saved'])

const { data: status } = useKpiStatus(() => (props.visible ? props.facilityId : null))
const { mutate, reset, isPending, error } = useSaveKpiLedgerEntry()

const options = (kind, codes) => codes.map((value) => ({ value, label: kpiText(kind, value) }))
const KIND_OPTIONS = options('ledgerKind', LEDGER_KINDS)
const ENERGY_OPTIONS = options('energyType', ENERGY_TYPES)

const kind = ref('PPA')
const energyType = ref('RENEWABLE')
const quantity = ref(null)
const periodFrom = ref(null)
const periodTo = ref(null)
const assetCommissioned = ref(null)
const productionFrom = ref(null)
const productionTo = ref(null)
const sameZone = ref(false)
const externalRef = ref('')
const justification = ref('')

watch(
  () => props.visible,
  (visible) => {
    if (!visible) return
    reset()
    const { entry, year } = props
    kind.value = entry?.kind ?? 'PPA'
    energyType.value = entry?.energyType ?? 'RENEWABLE'
    quantity.value = entry?.quantity ?? null
    periodFrom.value = parseDay(entry?.periodFrom ?? `${year}-01-01`)
    periodTo.value = parseDay(entry?.periodTo ?? `${year}-12-31`)
    assetCommissioned.value = parseDay(entry?.assetCommissioned)
    productionFrom.value = parseDay(entry?.productionFrom)
    productionTo.value = parseDay(entry?.productionTo)
    sameZone.value = entry?.sameZone ?? false
    externalRef.value = entry?.externalRef ?? ''
    justification.value = entry?.justification ?? ''
  },
  { immediate: true },
)

const isAdjustment = computed(() => kind.value === 'OS_ADJ')
const isGuarantee = computed(() => kind.value === 'GOO')

const quantityHint = computed(() => {
  if (!isAdjustment.value) return ''
  return energyType.value === 'RENEWABLE'
    ? 'Positive: generated on site and not metered. Negative: metered, but its guarantees of origin are not owned and cancelled by the facility.'
    : 'Generated on site and not metered.'
})
const quantityError = computed(() => {
  if (!(quantity.value < 0)) return ''
  if (!isAdjustment.value) return 'Only an on-site adjustment can be negative.'
  return energyType.value === 'NUCLEAR' ? 'Nuclear energy cannot be negative.' : ''
})

const reversed = (from, to) => !!from && !!to && from > to
const periodReversed = computed(() => reversed(periodFrom.value, periodTo.value))
const productionError = computed(() => {
  if (!isGuarantee.value) return ''
  if (!productionFrom.value !== !productionTo.value) return 'Give both days of production or none.'
  return reversed(productionFrom.value, productionTo.value)
    ? 'The first day of production is after the last one.'
    : ''
})

const text = computed(() => justification.value.trim())
const canSave = computed(
  () =>
    quantity.value != null &&
    !quantityError.value &&
    !!periodFrom.value &&
    !!periodTo.value &&
    !periodReversed.value &&
    !productionError.value &&
    !!text.value,
)

const day = (date) => (date ? toDay(date) : null)

/** Fields that do not apply to the kind are left out, as the server refuses them. */
const content = computed(() => ({
  kind: kind.value,
  energyType: energyType.value,
  quantity: quantity.value,
  periodFrom: day(periodFrom.value),
  periodTo: day(periodTo.value),
  assetCommissioned: isAdjustment.value ? null : day(assetCommissioned.value),
  productionFrom: isGuarantee.value ? day(productionFrom.value) : null,
  productionTo: isGuarantee.value ? day(productionTo.value) : null,
  sameZone: isGuarantee.value && sameZone.value,
  externalRef: externalRef.value.trim(),
  justification: text.value,
}))

const notes = computed(() => {
  const complete = content.value.periodFrom && content.value.periodTo
  const years = frozenYears(status.value?.snapshots, [props.entry, complete ? content.value : null])
  return [
    frozenYearsNote(years),
    props.entry
      ? 'The current version stays in the history.'
      : 'An entry cannot be deleted later, only corrected or withdrawn.',
  ].filter(Boolean)
})

function close() {
  emit('update:visible', false)
}

function save() {
  const entry = content.value
  mutate(
    { facilityId: props.facilityId, id: props.entry?.id ?? null, entry },
    {
      onSuccess: () => {
        emit('saved', entry)
        close()
      },
    },
  )
}
</script>

<template>
  <Dialog
    :visible="visible"
    :header="entry ? 'Correct Ledger Entry' : 'Add Ledger Entry'"
    modal
    :closable="!isPending"
    :style="{ width: '36rem' }"
    @update:visible="close"
  >
    <div class="kpi-form">
      <MutationErrorState :error="error" />

      <div class="kpi-form__days">
        <FormField label="Kind" v-slot="{ id }">
          <Select
            v-model="kind"
            :input-id="id"
            :options="KIND_OPTIONS"
            option-label="label"
            option-value="value"
            class="w-full"
          />
        </FormField>
        <FormField label="Energy" v-slot="{ id }">
          <Select
            v-model="energyType"
            :input-id="id"
            :options="ENERGY_OPTIONS"
            option-label="label"
            option-value="value"
            class="w-full"
          />
        </FormField>
      </div>

      <FormField
        label="Quantity, kWh"
        :hint="quantityHint"
        :error="quantityError"
        required
        :empty="quantity == null"
        v-slot="{ id, describedBy }"
      >
        <InputNumber
          v-model="quantity"
          :input-id="id"
          :max-fraction-digits="3"
          :invalid="!!quantityError"
          :aria-describedby="describedBy"
        />
      </FormField>

      <div class="kpi-form__days">
        <FormField label="First day" required :empty="!periodFrom" v-slot="{ id }">
          <DatePicker
            v-model="periodFrom"
            :input-id="id"
            date-format="yy-mm-dd"
            :invalid="periodReversed"
            show-icon
            fluid
          />
        </FormField>
        <FormField label="Last day" required :empty="!periodTo" v-slot="{ id }">
          <DatePicker
            v-model="periodTo"
            :input-id="id"
            date-format="yy-mm-dd"
            :invalid="periodReversed"
            show-icon
            fluid
          />
        </FormField>
      </div>
      <p v-if="periodReversed" role="alert" class="kpi-form__error">
        The first day is after the last one.
      </p>

      <FormField
        v-if="!isAdjustment"
        label="Asset commissioned"
        hint="Or last substantially refurbished. Without it the entry cannot meet the stricter (NC) requirements."
        v-slot="{ id, describedBy }"
      >
        <DatePicker
          v-model="assetCommissioned"
          :input-id="id"
          date-format="yy-mm-dd"
          :aria-describedby="describedBy"
          show-icon
        />
      </FormField>

      <template v-if="isGuarantee">
        <div class="kpi-form__days">
          <FormField label="First day of production" v-slot="{ id }">
            <DatePicker
              v-model="productionFrom"
              :input-id="id"
              date-format="yy-mm-dd"
              :invalid="!!productionError"
              show-icon
              fluid
            />
          </FormField>
          <FormField label="Last day of production" v-slot="{ id }">
            <DatePicker
              v-model="productionTo"
              :input-id="id"
              date-format="yy-mm-dd"
              :invalid="!!productionError"
              show-icon
              fluid
            />
          </FormField>
        </div>
        <p v-if="productionError" role="alert" class="kpi-form__error">{{ productionError }}</p>
        <label class="kle-check">
          <Checkbox v-model="sameZone" binary />
          Produced in the facility's bidding zone or Member State
        </label>
        <p class="kpi-form__note">
          The stricter (NC) requirements need the days of production and this confirmation.
          Production has to be in the same year, month or day as the period, by the declared
          granularity of guarantees of origin.
        </p>
      </template>

      <FormField label="Reference" hint="Certificate or contract number." v-slot="field">
        <InputText
          :id="field.id"
          v-model="externalRef"
          :maxlength="MAX_REFERENCE_LENGTH"
          :aria-describedby="field.describedBy"
          class="w-full"
        />
      </FormField>
      <FormField
        label="Justification"
        hint="It becomes part of annual snapshots."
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
      <p v-for="note in notes" :key="note" class="kpi-form__note">{{ note }}</p>
    </div>

    <template #footer>
      <Button label="Cancel" text severity="secondary" :disabled="isPending" @click="close" />
      <Button
        :label="entry ? 'Correct' : 'Add'"
        :disabled="!canSave"
        :loading="isPending"
        @click="save"
      />
    </template>
  </Dialog>
</template>

<style src="./kpiForm.css" scoped />

<style scoped>
.kle-check {
  display: flex;
  align-items: center;
  gap: 0.5rem;
  font-size: 0.875rem;
}
</style>
