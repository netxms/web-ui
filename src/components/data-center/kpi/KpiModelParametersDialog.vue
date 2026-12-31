<script setup>
/** Adds a set of model parameters, or replaces one; provider and object of a set never change. */
import { computed, ref, watch } from 'vue'
import Button from 'primevue/button'
import DatePicker from 'primevue/datepicker'
import Dialog from 'primevue/dialog'
import InputText from 'primevue/inputtext'
import Select from 'primevue/select'
import Textarea from 'primevue/textarea'
import FormField from '@/components/common/FormField.vue'
import MutationErrorState from '@/components/common/MutationErrorState.vue'
import { useSaveKpiModelParameterSet } from '@/queries/useKpiQueries'
import { parameterObjectText, parseDay, toDay, unitText } from '@/utils/kpiDisplay'
import {
  MAX_JUSTIFICATION_LENGTH,
  changedParameterDays,
  isEndOfParameters,
  parametersOf,
  parseParameterValue,
  requiredParameters,
} from '@/utils/kpiSetup'

const props = defineProps({
  visible: { type: Boolean, required: true },
  facilityId: { type: Number, required: true },
  /** The set to replace; null for a new one */
  parameterSet: { type: Object, default: null },
  /** Every set of the facility */
  sets: { type: Array, default: () => [] },
  /** From the catalog, only those with model parameters */
  providers: { type: Array, default: () => [] },
  /** Provider of a new set, unless the user selects another */
  defaultProvider: { type: String, default: null },
  /** Power domains of the facility, `{ id, name }` */
  domains: { type: Array, default: () => [] },
})

/** @event saved {string, { from: string, to: string|null }|null} - provider id, changed days */
const emit = defineEmits(['update:visible', 'saved'])

const { mutate, reset, isPending, error } = useSaveKpiModelParameterSet()

/** Not null, which a Select would show as nothing selected. */
const FACILITY = 0

const providerId = ref(null)
const object = ref(FACILITY)
const from = ref(null)
/** Texts by parameter name; those of the other object kind survive a change of the object */
const texts = ref({})
const justification = ref('')

watch(
  () => props.visible,
  (visible) => {
    if (!visible) return
    reset()
    const { parameterSet: set, providers, defaultProvider } = props
    const provider = providers.find((p) => p.id === defaultProvider) ?? providers[0]
    providerId.value = set?.providerId ?? provider?.id ?? null
    object.value = set?.objectId ?? FACILITY
    from.value = parseDay(set?.effectiveFrom ?? toDay(new Date()))
    texts.value = Object.fromEntries(
      Object.entries(set?.values ?? {}).map(([name, value]) => [name, String(value)]),
    )
    justification.value = set?.justification ?? ''
  },
  { immediate: true },
)

const provider = computed(() => props.providers.find((p) => p.id === providerId.value) ?? null)
const providerOptions = computed(() =>
  props.providers.map((p) => ({ value: p.id, label: p.displayName })),
)
const objectId = computed(() => object.value || null)
const objectOptions = computed(() => [
  { value: FACILITY, label: parameterObjectText({ objectId: null }) },
  ...props.domains.map(({ id, name }) => ({ value: id, label: name })),
])

const definitions = computed(() =>
  parametersOf(provider.value?.modelParameters ?? [], objectId.value),
)
const given = computed(() =>
  definitions.value.map((p) => p.name).filter((name) => texts.value[name]?.trim()),
)
/** The set only ends the previous one, and still does when nothing is entered. */
const staysEnd = computed(
  () => !!props.parameterSet && isEndOfParameters(props.parameterSet) && !given.value.length,
)
const required = computed(() =>
  staysEnd.value ? new Set() : requiredParameters(definitions.value, objectId.value, given.value),
)

const fields = computed(() =>
  definitions.value.map((p) => ({
    name: p.name,
    label: [p.name, unitText(p.unit)].filter(Boolean).join(', '),
    hint: p.description,
    required: required.value.has(p.name),
    empty: !given.value.includes(p.name),
    error:
      given.value.includes(p.name) && parseParameterValue(texts.value[p.name]) == null
        ? 'Not a number. Use a point as decimal separator.'
        : '',
  })),
)

const notes = computed(() =>
  [
    !provider.value &&
      'The KPI provider of this set is not registered on the server, so its values cannot be changed.',
    !objectId.value &&
      new Set(definitions.value.map((p) => p.scope)).size > 1 &&
      'Parameters of power domains can be left out for the whole facility, but only all together.',
    staysEnd.value && 'Without values, the previous set ends on this day.',
    props.parameterSet
      ? 'The current version stays in the history.'
      : 'A set cannot be deleted later, only replaced or ended.',
  ].filter(Boolean),
)

const text = computed(() => justification.value.trim())
const canSave = computed(
  () =>
    !!from.value &&
    !!text.value &&
    (staysEnd.value || !!given.value.length) &&
    fields.value.every((field) => !field.error && !(field.required && field.empty)),
)

function close() {
  emit('update:visible', false)
}

function save() {
  const { facilityId, sets, parameterSet: previous } = props
  const set = {
    providerId: providerId.value,
    objectId: objectId.value,
    effectiveFrom: toDay(from.value),
    values: Object.fromEntries(
      given.value.map((name) => [name, parseParameterValue(texts.value[name])]),
    ),
    justification: text.value,
  }
  const days = changedParameterDays(sets, previous, set)
  mutate(
    { facilityId, id: previous?.id ?? null, set },
    {
      onSuccess: () => {
        emit('saved', set.providerId, days)
        close()
      },
    },
  )
}
</script>

<template>
  <Dialog
    :visible="visible"
    :header="parameterSet ? 'Replace Model Parameters' : 'Add Model Parameters'"
    modal
    :closable="!isPending"
    :style="{ width: '34rem' }"
    @update:visible="close"
  >
    <div class="kpi-form">
      <p v-if="parameterSet" class="kpi-form__subject">
        {{ parameterObjectText(parameterSet) }}, {{ provider?.displayName ?? providerId }}
      </p>
      <MutationErrorState :error="error" />

      <template v-if="!parameterSet">
        <FormField v-if="providers.length > 1" label="KPI provider" v-slot="{ id }">
          <Select
            v-model="providerId"
            :input-id="id"
            :options="providerOptions"
            option-label="label"
            option-value="value"
            class="w-full"
          />
        </FormField>
        <FormField label="Object" v-slot="{ id }">
          <Select
            v-model="object"
            :input-id="id"
            :options="objectOptions"
            option-label="label"
            option-value="value"
            class="w-full"
          />
        </FormField>
      </template>

      <FormField
        label="First day"
        hint="In force until the first day of the next set of the same object."
        required
        :empty="!from"
        v-slot="{ id, describedBy }"
      >
        <DatePicker
          v-model="from"
          :input-id="id"
          date-format="yy-mm-dd"
          :aria-describedby="describedBy"
          show-icon
        />
      </FormField>

      <FormField
        v-for="field in fields"
        :key="field.name"
        :label="field.label"
        :hint="field.hint"
        :error="field.error"
        :required="field.required"
        :empty="field.empty"
        v-slot="{ id, describedBy }"
      >
        <InputText
          :id="id"
          v-model="texts[field.name]"
          :invalid="!!field.error"
          :aria-describedby="describedBy"
          autocomplete="off"
          class="w-full"
        />
      </FormField>

      <FormField
        label="Justification"
        hint="Where the values come from. It becomes part of annual snapshots."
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
        :label="parameterSet ? 'Replace' : 'Add'"
        :disabled="!canSave"
        :loading="isPending"
        @click="save"
      />
    </template>
  </Dialog>
</template>

<style src="./kpiForm.css" scoped />
