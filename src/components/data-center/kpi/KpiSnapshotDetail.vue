<script setup>
/** One frozen version of a year: its results, or what differs from another result of the year. */
import { computed } from 'vue'
import Button from 'primevue/button'
import AppLink from '@/components/common/AppLink.vue'
import LoadingState from '@/components/common/LoadingState.vue'
import MutationErrorState from '@/components/common/MutationErrorState.vue'
import QueryErrorState from '@/components/common/QueryErrorState.vue'
import KpiResults from './KpiResults.vue'
import KpiSnapshotComparison from './KpiSnapshotComparison.vue'
import { useKpiSnapshot, useKpiSnapshotFile, useKpiSnapshots } from '@/queries/useKpiQueries'
import { useUserDirectory } from '@/queries/useUserQueries'
import { downloadBlob } from '@/utils/fileDownload'
import { frozenByText, snapshotFileName, snapshotYears } from '@/utils/kpiSnapshots'
import { formatDateTime } from '@/utils/timeFormat'

const props = defineProps({
  facilityId: { type: Number, required: true },
  snapshotId: { type: Number, required: true },
  /** `'current'`, id of another snapshot, or null to show the results */
  comparedWith: { type: [String, Number], default: null },
  /** @type {import('vue').PropType<(id?: number, compare?: string|number) => object>} */
  snapshotTarget: { type: Function, required: true },
})

const list = useKpiSnapshots(() => props.facilityId)
const content = useKpiSnapshot(
  () => props.facilityId,
  () => props.snapshotId,
)
const { users } = useUserDirectory()
const file = useKpiSnapshotFile()

const info = computed(
  () => list.data.value?.snapshots.find((s) => s.id === props.snapshotId) ?? null,
)
const year = computed(
  () =>
    info.value &&
    snapshotYears(list.data.value).find((entry) => entry.year === info.value.reportingYear),
)
const isLatest = computed(() => year.value?.latest.id === props.snapshotId)
const isOutdated = computed(() => isLatest.value && year.value.state === 'OUTDATED')

const error = computed(() => list.error.value ?? content.error.value)

function retry() {
  if (list.error.value) list.refetch()
  if (content.error.value) content.refetch()
}

function download() {
  const name = snapshotFileName(props.facilityId, info.value)
  file.mutate(
    { facilityId: props.facilityId, id: props.snapshotId },
    { onSuccess: (blob) => downloadBlob(name, blob) },
  )
}
</script>

<template>
  <div class="kpi-snapshot">
    <AppLink :to="snapshotTarget()" class="ksd-link">
      <i class="pi pi-arrow-left" aria-hidden="true" /> All snapshots
    </AppLink>

    <QueryErrorState
      v-if="error"
      :error="error"
      :retrying="list.isFetching.value || content.isFetching.value"
      @retry="retry"
    />
    <LoadingState v-else-if="!info || !content.data.value" />

    <template v-else>
      <header class="ksd-head">
        <h3 class="ksd-title">
          Annual snapshot {{ info.reportingYear }}, version {{ info.version }}
        </h3>
        <nav class="ksd-tabs" aria-label="Snapshot content">
          <AppLink
            :to="snapshotTarget(snapshotId)"
            class="ksd-link"
            :aria-current="comparedWith ? undefined : 'page'"
          >
            Frozen results
          </AppLink>
          <AppLink
            :to="snapshotTarget(snapshotId, 'current')"
            class="ksd-link"
            :aria-current="comparedWith ? 'page' : undefined"
          >
            Comparison
          </AppLink>
        </nav>
        <Button
          label="Download JSON"
          icon="pi pi-download"
          size="small"
          severity="secondary"
          outlined
          class="ksd-download"
          :loading="file.isPending.value"
          @click="download"
        />
      </header>
      <MutationErrorState :error="file.error.value" />

      <div class="ksd-facts">
        <p>
          Frozen {{ formatDateTime(info.frozenAt) }} {{ frozenByText(info.frozenBy, users) }}
          <template v-if="!isLatest">
            · superseded,
            <AppLink :to="snapshotTarget(year.latest.id)" class="ksd-link">
              open version {{ year.latest.version }}
            </AppLink>
          </template>
        </p>
        <p v-if="info.reason" class="ksd-reason">Reason: {{ info.reason }}</p>
        <p v-if="isOutdated" class="ksd-outdated">
          <i class="pi pi-exclamation-triangle" aria-hidden="true" />
          Daily records, ledger entries or declarations of {{ info.reportingYear }} changed after
          this version was frozen.
        </p>
      </div>

      <KpiSnapshotComparison
        v-if="comparedWith"
        :facility-id="facilityId"
        :snapshot="info"
        :frozen-window="content.data.value.window"
        :compared-with="comparedWith"
        :versions="year.versions"
        :snapshot-target="snapshotTarget"
      />
      <KpiResults v-else :result="content.data.value.window" />
    </template>
  </div>
</template>

<style scoped>
.kpi-snapshot {
  display: grid;
  grid-template-columns: minmax(0, 1fr);
  gap: 1rem;
}

.ksd-link {
  justify-self: start;
  font-size: 0.875rem;
  color: var(--p-primary-color);
}

.ksd-link:hover {
  text-decoration: underline;
}

.ksd-head {
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  gap: 0.5rem 1.25rem;
}

.ksd-title {
  margin: 0;
  font-size: 1rem;
  font-weight: 600;
}

.ksd-tabs {
  display: flex;
  gap: 1rem;
}

.ksd-tabs [aria-current='page'] {
  font-weight: 600;
  color: var(--p-text-color);
}

.ksd-download {
  margin-left: auto;
}

.ksd-facts {
  display: grid;
  gap: 0.25rem;
  font-size: 0.875rem;
  color: var(--p-text-muted-color);
}

.ksd-facts p {
  margin: 0;
}

.ksd-reason {
  white-space: pre-line;
  overflow-wrap: anywhere;
}

.ksd-outdated i {
  color: var(--netxms-status-minor);
}
</style>
