import { computed, toValue } from 'vue'
import { useQuery } from '@tanstack/vue-query'
import * as kpiApi from '@/api/kpiApi'
import { getKpiCatalog } from '@/api/dataCenterApi'
import { dataCenterKeys } from './useDataCenterQueries'
import { MODERATE_TIER, NO_RETRY_STATUSES, STATIC_TIER } from './config'

export const kpiKeys = {
  status: (facilityId) => ['kpi', 'status', facilityId],
  window: (facilityId, range) => ['kpi', 'window', facilityId, range],
  gapMap: (facilityId, range) => ['kpi', 'gapMap', facilityId, range],
}

/** 409 is the server's answer about the facility's state, not a failure. */
function retry(failureCount, error) {
  if (error?.status === 400 || error?.status === 409) return false
  return NO_RETRY_STATUSES.has(error?.status) ? false : failureCount < 2
}

/** @param {import('vue').MaybeRefOrGetter<number|null>} facilityId */
export function useKpiStatus(facilityId) {
  return useQuery({
    queryKey: computed(() => kpiKeys.status(toValue(facilityId))),
    queryFn: ({ signal }) => kpiApi.getKpiStatus(toValue(facilityId), { signal }),
    enabled: computed(() => !!toValue(facilityId)),
    ...MODERATE_TIER,
    retry,
  })
}

function useRangeQuery(keyOf, read, facilityId, range) {
  return useQuery({
    queryKey: computed(() => keyOf(toValue(facilityId), toValue(range))),
    queryFn: ({ signal }) => read(toValue(facilityId), toValue(range), { signal }),
    enabled: computed(() => !!toValue(facilityId)),
    ...MODERATE_TIER,
    retry,
  })
}

/**
 * @param {import('vue').MaybeRefOrGetter<number>} facilityId
 * @param {import('vue').MaybeRefOrGetter<{ from?: string, to?: string }>} range
 */
export function useKpiWindow(facilityId, range) {
  return useRangeQuery(kpiKeys.window, kpiApi.getKpiWindow, facilityId, range)
}

/** Parameters as `useKpiWindow`. */
export function useKpiGapMap(facilityId, range) {
  return useRangeQuery(kpiKeys.gapMap, kpiApi.getKpiGapMap, facilityId, range)
}

/** `{ slots, providers, definitionSets, declarationKeys }`. */
export function useKpiCatalog() {
  return useQuery({
    queryKey: dataCenterKeys.kpiCatalog(),
    queryFn: ({ signal }) => getKpiCatalog({ signal }),
    ...STATIC_TIER,
  })
}
