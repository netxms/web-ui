import { computed, toValue } from 'vue'
import { useQuery } from '@tanstack/vue-query'
import * as findApi from '@/api/findApi'
import { MODERATE_TIER } from './config'

export const findKeys = {
  all: () => ['find'],
  macAddress: (macAddress) => ['find', 'mac-address', macAddress],
  ipAddress: (ipAddress, zoneUin) => ['find', 'ip-address', ipAddress, zoneUin],
}

/**
 * Keyed on the submitted address: the server walks switch forwarding databases, far too
 * expensive per keystroke. No refetch on focus for the same reason.
 *
 * @param {import('vue').MaybeRefOrGetter<string|null>} macAddress - normalized, or null for idle
 */
export function useMacAddressSearch(macAddress) {
  return useQuery({
    queryKey: computed(() => findKeys.macAddress(toValue(macAddress))),
    queryFn: () => findApi.findMacAddress({ macAddress: toValue(macAddress) }),
    enabled: computed(() => !!toValue(macAddress)),
    ...MODERATE_TIER,
    refetchOnWindowFocus: false,
  })
}

/**
 * Keyed on the submitted address and zone, for the same reason as the MAC address search.
 *
 * @param {import('vue').MaybeRefOrGetter<string|null>} ipAddress - empty for idle
 * @param {import('vue').MaybeRefOrGetter<number>} zoneUin
 */
export function useIpAddressSearch(ipAddress, zoneUin) {
  return useQuery({
    queryKey: computed(() => findKeys.ipAddress(toValue(ipAddress), toValue(zoneUin))),
    queryFn: () =>
      findApi.findIpAddress({ ipAddress: toValue(ipAddress), zoneUin: toValue(zoneUin) }),
    enabled: computed(() => !!toValue(ipAddress)),
    ...MODERATE_TIER,
    refetchOnWindowFocus: false,
  })
}
