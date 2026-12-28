<script setup>
/** Declares a proxy, or replaces one; slot and kind of a proxy never change. */
import { computed, ref, watch } from 'vue'
import Button from 'primevue/button'
import DatePicker from 'primevue/datepicker'
import Dialog from 'primevue/dialog'
import InputNumber from 'primevue/inputnumber'
import Select from 'primevue/select'
import Textarea from 'primevue/textarea'
import FormField from '@/components/common/FormField.vue'
import MutationErrorState from '@/components/common/MutationErrorState.vue'
import { useKpiCatalog, useKpiMeteringProfile, useSaveKpiProxy } from '@/queries/useKpiQueries'
import { kpiText, parseDay, slotLabel, toDay, unitText } from '@/utils/kpiDisplay'
import {
  MAX_JUSTIFICATION_LENGTH,
  changedProxyDays,
  proxySlots,
  usesProxies,
} from '@/utils/kpiSetup'

const props = defineProps({
  visible: { type: Boolean, required: true },
  facilityId: { type: Number, required: true },
  /** The proxy to replace; null for a new one */
  proxy: { type: Object, default: null },
  /** Slot of a new proxy when it is given; otherwise the user selects it */
  slotTag: { type: String, default: null },
  /** `YYYY-MM-DD` a new proxy starts on, today by default */
  suggestedDay: { type: String, default: null },
})

/** @event saved {{ from: string, to: string|null }|null} - days whose values change */
const emit = defineEmits(['update:visible', 'saved'])

const { data: catalog } = useKpiCatalog()
const { data: profile } = useKpiMeteringProfile(() => (props.visible ? props.facilityId : null))
const { mutate, reset, isPending, error } = useSaveKpiProxy()

const tag = ref(null)
const kind = ref('ADD')
const quantity = ref(null)
const from = ref(null)
const to = ref(null)
const justification = ref('')

watch(
  () => props.visible,
  (visible) => {
    if (!visible) return
    reset()
    const { proxy } = props
    tag.value = proxy?.slot ?? props.slotTag
    kind.value = proxy?.kind ?? 'ADD'
    quantity.value = proxy?.dailyQuantity ?? null
    from.value = parseDay(proxy?.validFrom ?? props.suggestedDay ?? toDay(new Date()))
    to.value = parseDay(proxy?.validTo)
    justification.value = proxy?.justification ?? ''
  },
  { immediate: true },
)

const slots = computed(() =>
  proxySlots(catalog.value?.slots).map((slot) => ({ value: slot.tag, label: slotLabel(slot.tag) })),
)
const definition = computed(() => catalog.value?.slots.find((slot) => slot.tag === tag.value))
/** Undefined until the profile is read; a slot without a record counts as absent. */
const state = computed(() =>
  profile.value && tag.value
    ? (profile.value.find((record) => record.slot === tag.value)?.state ?? 'ABSENT')
    : undefined,
)

const kinds = computed(() =>
  ['ADD', 'DEDUCT'].map((value) => ({
    value,
    label: kpiText('proxyKind', value),
    disabled: value === 'DEDUCT' && state.value !== 'METERED',
  })),
)
watch(state, (value) => {
  if (!props.proxy && value !== 'METERED') kind.value = 'ADD'
})

const kindHint = computed(() => {
  if (kind.value === 'DEDUCT') return 'Subtracted from the metered value.'
  if (state.value === 'METERED') return 'Added to the metered value.'
  return state.value === 'PROXIED' ? 'Stands in for a meter.' : ''
})

const notes = computed(() =>
  [
    kind.value === 'DEDUCT' &&
      state.value &&
      state.value !== 'METERED' &&
      'The quantity is no longer declared as metered, so the server accepts only the end of this deduction.',
    kind.value === 'ADD' &&
      state.value &&
      !usesProxies(state.value) &&
      'The proxy is ignored until the metering profile declares the quantity as metered or proxied.',
    kind.value === 'ADD' &&
      definition.value?.component === 'EIT' &&
      'IT energy from a proxy counts as measured at the lowest basis, "other".',
    props.proxy
      ? 'The current version stays in the history.'
      : 'A proxy cannot be deleted later, only replaced or ended.',
  ].filter(Boolean),
)

const reversed = computed(() => !!from.value && !!to.value && from.value > to.value)
const text = computed(() => justification.value.trim())
const canSave = computed(
  () => !!tag.value && quantity.value != null && !!from.value && !reversed.value && !!text.value,
)

function close() {
  emit('update:visible', false)
}

function save() {
  const proxy = {
    slot: tag.value,
    kind: kind.value,
    dailyQuantity: quantity.value,
    validFrom: toDay(from.value),
    validTo: to.value ? toDay(to.value) : null,
    justification: text.value,
  }
  const days = usesProxies(state.value ?? 'METERED') ? changedProxyDays(props.proxy, proxy) : null
  mutate(
    { facilityId: props.facilityId, id: props.proxy?.id ?? null, proxy },
    {
      onSuccess: () => {
        emit('saved', days)
        close()
      },
    },
  )
}
</script>

<template>
  <Dialog
    :visible="visible"
    :header="proxy ? 'Replace Proxy' : 'Add Proxy'"
    modal
    :closable="!isPending"
    :style="{ width: '34rem' }"
    @update:visible="close"
  >
    <div class="kpi-form">
      <p v-if="proxy || slotTag" class="kpi-form__subject" :title="tag">{{ slotLabel(tag) }}</p>
      <MutationErrorState :error="error" />

      <FormField v-if="!proxy && !slotTag" label="Quantity" required :empty="!tag" v-slot="{ id }">
        <Select
          v-model="tag"
          :input-id="id"
          :options="slots"
          option-label="label"
          option-value="value"
          class="w-full"
        />
      </FormField>

      <FormField label="Kind" :hint="kindHint" v-slot="{ id, describedBy }">
        <Select
          v-model="kind"
          :input-id="id"
          :options="kinds"
          option-label="label"
          option-value="value"
          option-disabled="disabled"
          :disabled="!!proxy"
          :aria-describedby="describedBy"
          class="w-full"
        />
      </FormField>

      <FormField
        :label="definition ? `Amount per day, ${unitText(definition.unit)}` : 'Amount per day'"
        hint="For a day of 24 hours."
        required
        :empty="quantity == null"
        v-slot="{ id, describedBy }"
      >
        <InputNumber
          v-model="quantity"
          :input-id="id"
          :min="0"
          :max-fraction-digits="6"
          :aria-describedby="describedBy"
        />
      </FormField>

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
        <FormField label="Last day" hint="Empty: no end." v-slot="{ id, describedBy }">
          <DatePicker
            v-model="to"
            :input-id="id"
            date-format="yy-mm-dd"
            :invalid="reversed"
            :aria-describedby="describedBy"
            show-icon
            fluid
          />
        </FormField>
      </div>
      <p v-if="reversed" role="alert" class="kpi-form__error">
        The first day is after the last one.
      </p>

      <FormField
        label="Justification"
        hint="Where the amount comes from. It becomes part of annual snapshots."
        required
        :empty="!text"
        v-slot="{ id, describedBy }"
      >
        <Textarea
          :id="id"
          v-model="justification"
          rows="4"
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
        :label="proxy ? 'Replace' : 'Add'"
        :disabled="!canSave"
        :loading="isPending"
        @click="save"
      />
    </template>
  </Dialog>
</template>

<style src="./kpiForm.css" scoped />
