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
  parameterSets: (facilityId) => ['kpi', 'parameterSets', facilityId],
  ledger: (facilityId) => ['kpi', 'ledger', facilityId],
  qualification: (facilityId, year) => ['kpi', 'qualification', facilityId, year],
  snapshots: (facilityId) => ['kpi', 'snapshots', facilityId],
  snapshot: (facilityId, id) => ['kpi', 'snapshot', facilityId, id],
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

/** Parameter as `useKpiStatus`. */
export function useKpiModelParameterSets(facilityId) {
  return useFacilityQuery(kpiKeys.parameterSets, kpiApi.getKpiModelParameterSets, facilityId)
}

/** Parameter as `useKpiStatus`. */
export function useKpiLedger(facilityId) {
  return useFacilityQuery(kpiKeys.ledger, kpiApi.getKpiLedger, facilityId)
}

/** Parameter as `useKpiStatus`. */
export function useKpiSnapshots(facilityId) {
  return useFacilityQuery(kpiKeys.snapshots, kpiApi.getKpiSnapshots, facilityId)
}

/** @param {import('vue').MaybeRefOrGetter<unknown>} period - what `read` takes after the id */
function usePeriodQuery(keyOf, read, facilityId, period) {
  return useQuery({
    queryKey: computed(() => keyOf(toValue(facilityId), toValue(period))),
    queryFn: ({ queryKey, signal }) => read(queryKey[2], queryKey[3], { signal }),
    enabled: computed(() => !!toValue(facilityId)),
    ...MODERATE_TIER,
    retry,
  })
}

/**
 * @param {import('vue').MaybeRefOrGetter<number>} facilityId
 * @param {import('vue').MaybeRefOrGetter<{ from?: string, to?: string, definitionSet?: string }>}
 *   range
 */
export function useKpiWindow(facilityId, range) {
  return usePeriodQuery(kpiKeys.window, kpiApi.getKpiWindow, facilityId, range)
}

/** Parameters as `useKpiWindow`. */
export function useKpiGapMap(facilityId, range) {
  return usePeriodQuery(kpiKeys.gapMap, kpiApi.getKpiGapMap, facilityId, range)
}

/** Parameters as `useKpiWindow`. */
export function useKpiDailyRecords(facilityId, range) {
  return usePeriodQuery(kpiKeys.records, kpiApi.getKpiDailyRecords, facilityId, range)
}

/** Year as a number; facility as `useKpiWindow`. */
export function useKpiLedgerQualification(facilityId, year) {
  return usePeriodQuery(kpiKeys.qualification, kpiApi.getKpiLedgerQualification, facilityId, year)
}

/** Not read without the id of a snapshot. */
export function useKpiSnapshot(facilityId, id) {
  const facility = () => (toValue(id) ? toValue(facilityId) : null)
  return usePeriodQuery(kpiKeys.snapshot, kpiApi.getKpiSnapshot, facility, id)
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

/** Variables: `{ facilityId, id, set }`; without `id` the set is a new one. */
export function useSaveKpiModelParameterSet() {
  return useKpiMutation(({ facilityId, id, set }) =>
    id
      ? kpiApi.supersedeKpiModelParameterSet(facilityId, id, set)
      : kpiApi.addKpiModelParameterSet(facilityId, set),
  )
}

/** Variables: `{ facilityId, id, entry }`; without `id` the entry is a new one. */
export function useSaveKpiLedgerEntry() {
  return useKpiMutation(({ facilityId, id, entry }) =>
    id
      ? kpiApi.supersedeKpiLedgerEntry(facilityId, id, entry)
      : kpiApi.addKpiLedgerEntry(facilityId, entry),
  )
}

/** Variables: `{ facilityId, request }`. */
export function useFreezeKpiSnapshot() {
  return useKpiMutation(({ facilityId, request }) => kpiApi.freezeKpiSnapshot(facilityId, request))
}

/** Variables: `{ facilityId, id }`; resolves with the stored document as a blob. */
export function useKpiSnapshotFile() {
  return useMutation({
    mutationFn: ({ facilityId, id }) => kpiApi.getKpiSnapshotFile(facilityId, id),
  })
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
