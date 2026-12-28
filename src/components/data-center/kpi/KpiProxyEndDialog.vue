<script setup>
/** Asks for the last day a proxy is in force. */
import { computed, ref, watch } from 'vue'
import Button from 'primevue/button'
import DatePicker from 'primevue/datepicker'
import Dialog from 'primevue/dialog'
import FormField from '@/components/common/FormField.vue'
import MutationErrorState from '@/components/common/MutationErrorState.vue'
import { useEndKpiProxy } from '@/queries/useKpiQueries'
import { formatValidity, kpiText, parseDay, slotLabel, toDay } from '@/utils/kpiDisplay'
import { changedProxyDays } from '@/utils/kpiSetup'

const props = defineProps({
  visible: { type: Boolean, required: true },
  facilityId: { type: Number, required: true },
  proxy: { type: Object, default: null },
})

/** @event saved {{ from: string, to: string|null }|null} - days whose values change */
const emit = defineEmits(['update:visible', 'saved'])

const { mutate, reset, isPending, error } = useEndKpiProxy()

const lastDay = ref(null)
const day = computed(() => (lastDay.value ? toDay(lastDay.value) : null))
const tooEarly = computed(() => !!day.value && !!props.proxy && day.value < props.proxy.validFrom)

watch(
  () => props.visible,
  (visible) => {
    if (!visible || !props.proxy) return
    reset()
    const today = toDay(new Date())
    const { validFrom } = props.proxy
    lastDay.value = parseDay(validFrom > today ? validFrom : today)
  },
  { immediate: true },
)

function close() {
  emit('update:visible', false)
}

function save() {
  const { proxy } = props
  const days = changedProxyDays(proxy, { ...proxy, validTo: day.value })
  mutate(
    { facilityId: props.facilityId, id: proxy.id, lastDay: day.value },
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
    header="End Proxy"
    modal
    :closable="!isPending"
    :style="{ width: '28rem' }"
    @update:visible="close"
  >
    <div v-if="proxy" class="kpi-form">
      <p class="kpi-form__subject" :title="proxy.slot">{{ slotLabel(proxy.slot) }}</p>
      <p class="kpi-form__note">
        {{ kpiText('proxyKind', proxy.kind) }}, valid {{ formatValidity(proxy) }}
      </p>
      <MutationErrorState :error="error" />
      <FormField
        label="Last day"
        hint="The proxy still counts on this day."
        required
        :empty="!day"
        v-slot="{ id, describedBy }"
      >
        <DatePicker
          v-model="lastDay"
          :input-id="id"
          date-format="yy-mm-dd"
          :invalid="tooEarly"
          :aria-describedby="describedBy"
          show-icon
        />
      </FormField>
      <p v-if="tooEarly" role="alert" class="kpi-form__error">
        The proxy starts on {{ proxy.validFrom }}.
      </p>
    </div>

    <template #footer>
      <Button label="Cancel" text severity="secondary" :disabled="isPending" @click="close" />
      <Button label="End" :disabled="!day || tooEarly" :loading="isPending" @click="save" />
    </template>
  </Dialog>
</template>

<style src="./kpiForm.css" scoped />
