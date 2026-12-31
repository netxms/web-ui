<script setup>
/** What the KPI computation noted about one day. */
import { computed } from 'vue'
import AppLink from '@/components/common/AppLink.vue'
import AppTable from '@/components/common/AppTable.vue'
import { bindingEnds } from '@/utils/kpiBindings'
import { componentLabel, formatNumber, kpiText, slotLabel } from '@/utils/kpiDisplay'
import { formatDateTime } from '@/utils/timeFormat'

const props = defineProps({
  /** The server's gap map of a period with the day */
  gapMap: { type: Object, required: true },
  /** `YYYY-MM-DD` */
  day: { type: String, required: true },
})

const COLUMNS = [
  { id: 'text', field: 'text', label: 'Finding', width: 330 },
  { id: 'subject', field: 'subject', label: 'Concerns', width: 230 },
  { id: 'time', field: 'time', label: 'Time', width: 300 },
  { id: 'detail', field: 'detail', label: 'Detail', width: 110 },
]

const metrics = computed(
  () =>
    new Map(
      props.gapMap.slots.flatMap((s) => s.bindings).map((b) => [b.dciId, bindingEnds(b).dci]),
    ),
)

/** `detail` depends on the code; the coverage is the one that reads better as a share. */
function detailText({ code, detail }) {
  if (detail == null) return ''
  if (code === 'INSUFFICIENT_COVERAGE') return `${formatNumber(detail * 100)} %`
  if (code === 'UNCOVERED_TIME') return `${formatNumber(detail / 3600)} h`
  return detail.toLocaleString()
}

const rows = computed(() => {
  const day = props.gapMap.days.find((d) => d.day === props.day)
  return (day?.diagnostics ?? []).map((d, i) => ({
    id: i,
    // The missing input is a slot tag or the name of a model parameter.
    text: [kpiText('diagnostic', d.code), d.inputName && slotLabel(d.inputName)]
      .filter(Boolean)
      .join(': '),
    code: d.code,
    subject: d.dciId
      ? (metrics.value.get(d.dciId) ?? { text: `[${d.dciId}]`, target: null })
      : { text: componentLabel(d.component), target: null },
    time: [d.from, d.to]
      .map((t) => formatDateTime(t))
      .filter(Boolean)
      .join(' – '),
    detail: detailText(d),
  }))
})
</script>

<template>
  <AppTable :columns="COLUMNS" :rows="rows" resize-fit>
    <template #cell="{ col, row }">
      <template v-if="col.id === 'subject'">
        <AppLink v-if="row.subject.target" :to="row.subject.target" class="kf-link">
          {{ row.subject.text }}
        </AppLink>
        <template v-else>{{ row.subject.text }}</template>
      </template>
      <span v-else-if="col.id === 'text'" :title="row.code">{{ row.text }}</span>
      <template v-else>{{ row[col.field] }}</template>
    </template>
    <template #empty>The server recorded no findings for this day.</template>
  </AppTable>
</template>

<style scoped>
.kf-link {
  color: var(--p-primary-color);
  text-decoration: none;
}

.kf-link:hover {
  text-decoration: underline;
}
</style>
