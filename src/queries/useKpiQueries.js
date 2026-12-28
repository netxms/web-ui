import { computed, toValue } from 'vue'
import { useMutation, useQuery, useQueryClient } from '@tanstack/vue-query'
import * as kpiApi from '@/api/kpiApi'
import { getKpiCatalog } from '@/api/dataCenterApi'
import { dataCenterKeys } from './useDataCenterQueries'
import { MODERATE_TIER, NO_RETRY_STATUSES, STATIC_TIER } from './config'

export const kpiKeys = {
  all: () => ['kpi'],
  status: (facilityId) => ['kpi', 'status', facilityId],
  window: (facilityId, range) => ['kpi', 'window', facilityId, range],
  gapMap: (facilityId, range) => ['kpi', 'gapMap', facilityId, range],
  records: (facilityId, range) => ['kpi', 'records', facilityId, range],
  profile: (facilityId) => ['kpi', 'profile', facilityId],
  declarations: (facilityId) => ['kpi', 'declarations', facilityId],
  proxies: (facilityId) => ['kpi', 'proxies', facilityId],
}

/** 409 is the server's answer about the facility's state, not a failure. */
function retry(failureCount, error) {
  if (error?.status === 400 || error?.status === 409) return false
  return NO_RETRY_STATUSES.has(error?.status) ? false : failureCount < 2
}

function useFacilityQuery(keyOf, read, facilityId) {
  return useQuery({
    queryKey: computed(() => keyOf(toValue(facilityId))),
    // The id may be gone when an invalidation reads the query again.
    queryFn: ({ queryKey, signal }) => read(queryKey[2], { signal }),
    enabled: computed(() => !!toValue(facilityId)),
    ...MODERATE_TIER,
    retry,
  })
}

/** @param {import('vue').MaybeRefOrGetter<number|null>} facilityId */
export function useKpiStatus(facilityId) {
  return useFacilityQuery(kpiKeys.status, kpiApi.getKpiStatus, facilityId)
}

/** Parameter as `useKpiStatus`. */
export function useKpiMeteringProfile(facilityId) {
  return useFacilityQuery(kpiKeys.profile, kpiApi.getKpiMeteringProfile, facilityId)
}

/** Parameter as `useKpiStatus`. */
export function useKpiDeclarations(facilityId) {
  return useFacilityQuery(kpiKeys.declarations, kpiApi.getKpiDeclarations, facilityId)
}

/** Parameter as `useKpiStatus`. */
export function useKpiProxies(facilityId) {
  return useFacilityQuery(kpiKeys.proxies, kpiApi.getKpiProxies, facilityId)
}

function useRangeQuery(keyOf, read, facilityId, range) {
  return useQuery({
    queryKey: computed(() => keyOf(toValue(facilityId), toValue(range))),
    queryFn: ({ queryKey, signal }) => read(queryKey[2], queryKey[3], { signal }),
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

/** Parameters as `useKpiWindow`. */
export function useKpiDailyRecords(facilityId, range) {
  return useRangeQuery(kpiKeys.records, kpiApi.getKpiDailyRecords, facilityId, range)
}

/** `{ slots, providers, definitionSets, declarationKeys }`. */
export function useKpiCatalog() {
  return useQuery({
    queryKey: dataCenterKeys.kpiCatalog(),
    queryFn: ({ signal }) => getKpiCatalog({ signal }),
    ...STATIC_TIER,
  })
}

/** Every KPI document depends on the setup and on the daily records. */
export function useInvalidateKpi() {
  const queryClient = useQueryClient()
  return () => {
    queryClient.invalidateQueries({ queryKey: kpiKeys.all() })
  }
}

function useKpiMutation(mutationFn) {
  return useMutation({ mutationFn, onSuccess: useInvalidateKpi() })
}

/** Variables: `{ facilityId, record }`. */
export function useSetKpiProfileRecord() {
  return useKpiMutation(({ facilityId, record }) => kpiApi.setKpiProfileRecord(facilityId, record))
}

/** Variables: `{ facilityId, slot }`. */
export function useDeleteKpiProfileRecord() {
  return useKpiMutation(({ facilityId, slot }) => kpiApi.deleteKpiProfileRecord(facilityId, slot))
}

/** Variables: `{ facilityId, declaration }`. */
export function useDeclareKpiValue() {
  return useKpiMutation(({ facilityId, declaration }) =>
    kpiApi.declareKpiValue(facilityId, declaration),
  )
}

/** Variables: `{ facilityId, id, proxy }`; without `id` the proxy is a new one. */
export function useSaveKpiProxy() {
  return useKpiMutation(({ facilityId, id, proxy }) =>
    id ? kpiApi.supersedeKpiProxy(facilityId, id, proxy) : kpiApi.addKpiProxy(facilityId, proxy),
  )
}

/** Variables: `{ facilityId, id, lastDay }`. */
export function useEndKpiProxy() {
  return useKpiMutation(({ facilityId, id, lastDay }) =>
    kpiApi.endKpiProxy(facilityId, id, lastDay),
  )
}

/** A run that fails at some day keeps the days before it. */
function useKpiComputation(compute) {
  return useMutation({
    mutationFn: ({ facilityId, request }) => compute(facilityId, request),
    onSettled: useInvalidateKpi(),
  })
}

/** Variables: `{ facilityId, request }`. With a `taskId` in the answer the days change later. */
export function useRecomputeKpiDays() {
  return useKpiComputation(kpiApi.recomputeKpiDays)
}

/** As `useRecomputeKpiDays`. */
export function useComputeMissingKpiDays() {
  return useKpiComputation(kpiApi.computeMissingKpiDays)
}

/** Variables: the facility id. */
export function useRebuildKpiMetrics() {
  return useMutation({ mutationFn: (facilityId) => kpiApi.rebuildKpiMetrics(facilityId) })
}
