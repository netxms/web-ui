// KPI engine answers for the facility fixture (kpi_json.cpp and kpi_gapmap.cpp in the server's
// core). The previous year is complete; this year a freshwater meter is rejected and silent since
// December 1, and the generator emission factor is not declared.
import { getObject } from './objectStore.js'

const COMPONENTS = {
  EIT: 2580,
  EDC_GROSS: 3590,
  EDC_BG: 4.2,
  RES_OS: 210,
  HU: 0,
  WIN: 5.6,
  WIN_FRE: 5.1,
  REUSE: 640,
}

const DAY_MS = 86400000
const isoDay = (ms) => new Date(ms).toISOString().slice(0, 10)

/** Facility id, or null with the response failed as the server fails it. */
export function kpiFacility(req, res) {
  const parts = req.url.split('?')[0].split('/').filter(Boolean)
  const object = getObject(Number(parts[parts.indexOf('objects') + 1]))
  if (object?.class === 'Facility') return object
  res.statusCode = object ? 400 : 404
  return null
}

function range(req) {
  const query = new URL(req.url, 'http://mock').searchParams
  const to = query.get('to') ?? isoDay(Date.now() - DAY_MS)
  return { from: query.get('from') ?? `${to.slice(0, 4)}-01-01`, to }
}

function daysOf({ from, to }) {
  const days = []
  for (let t = Date.parse(from); t <= Date.parse(to); t += DAY_MS) days.push(isoDay(t))
  return days
}

const thisYear = () => new Date().getUTCFullYear()
const lacksFreshwater = (day) => day >= `${thisYear()}-12-01`

export function kpiStatus(facility) {
  const yesterday = Date.now() - DAY_MS
  return {
    facilityId: facility.id,
    enabled: true,
    providerId: 'kpidirect',
    methodVersion: '1.0',
    skipReason: null,
    inDesign: false,
    clipDay: null,
    firstDay: `${thisYear() - 1}-01-01`,
    lastComputedDay: isoDay(yesterday),
    lastSettledDay: isoDay(yesterday - 5 * DAY_MS),
    provisionalDays: 5,
    snapshots: [],
  }
}

const defined = (value, spread = 0) => ({
  value,
  undefined: null,
  lower: value * (1 - spread),
  upper: value * (1 + spread),
})
const missing = (reason) => ({ value: null, undefined: reason, lower: null, upper: null })
const rating = (value, low = value, high = value) => ({ value, low, high, margin: 0.04 })

export function kpiWindow(facility, req) {
  const { from, to } = range(req)
  const days = daysOf({ from, to })
  const water = days.filter(lacksFreshwater).length
  const current = to >= `${thisYear()}-01-01`
  const sum = (id) => COMPONENTS[id] * days.length
  const kpis = {
    PUE: defined(sum('EDC_GROSS') / sum('EIT'), 0.012),
    WUE: water ? missing('MISSING_INPUT') : defined((sum('WIN_FRE') / sum('EIT')) * 1000, 0.03),
    ERF: defined(sum('REUSE') / sum('EDC_GROSS')),
    REF: defined(0.41),
    LEEF: defined(0.41),
  }
  const grid = (sum('EDC_GROSS') - sum('EDC_BG') - sum('RES_OS')) * 0.0925
  const generator = current ? missing('FACTOR_NOT_DECLARED') : defined(sum('EDC_BG') * 0.7)
  const emissions = current ? generator : defined(grid + generator.value)
  const factor = (value) => [{ dayFrom: from, dayTo: to, factor: value }]
  return {
    facilityId: facility.id,
    clipDay: null,
    dayFrom: from,
    dayTo: to,
    setId: 'EED-2026',
    setVersion: '2',
    components: Object.fromEntries(
      Object.keys(COMPONENTS).map((id) => {
        const lost = id === 'WIN_FRE' ? water : 0
        const value = (sum(id) / days.length) * (days.length - lost)
        return [
          id,
          {
            value,
            quality: id === 'REUSE' ? 'PROXY' : 'MEASURED',
            lower: value * 0.99,
            upper: value * 1.01,
            completeness: ((days.length - lost) / days.length) * 0.998,
            daysTotal: days.length,
            daysMissing: lost,
          },
        ]
      }),
    ),
    quantities: {},
    kpis,
    eitBasis: { lowest: 2, shares: [0, 0, 0.12, 0.88] },
    nonConformantBasis: false,
    negativeOnSiteRenewable: false,
    classApplicable: true,
    pueClass: rating('C', 'B', 'C'),
    wueClass: water ? null : rating('B'),
    ledger: [
      {
        entry: { id: 4, kind: 'PPA', energyType: 'RENEWABLE', quantity: 480000 },
        reportYear: Number(to.slice(0, 4)),
        qualifies: true,
        quantity: 'ERES_PPA',
        nc: false,
        volume: 480000,
        reason: 'ASSET_AGE_UNKNOWN',
        reasonCode: 3,
        windowVolume: 480000,
      },
    ],
    ledgerEntryIds: [4],
    carbon: {
      methodId: 'CUE-LB',
      methodVersion: '2',
      cue: current ? generator : defined(emissions.value / sum('EIT')),
      emissions,
      gridEmissions: defined(grid),
      generatorEmissions: generator,
      gridEnergy: defined(grid / 0.0925),
      generatorEnergy: defined(sum('EDC_BG')),
      gridFactors: factor(92.5),
      generatorFactors: current ? [] : factor(700),
      factorBasis: 'National residual mix, location-based',
      negativeGridEnergy: false,
    },
  }
}

function binding(dciId, dciName, [ownerId, ownerName], [bindingObjectId, bindingObjectName], days) {
  return {
    dciId,
    dciName,
    ownerId,
    ownerName,
    bindingObjectId,
    bindingObjectName,
    qualifier: null,
    role: 'PRIMARY',
    kind: 'COUNTER',
    unitFactor: 1,
    nominalInterval: 300,
    measurementBasis: null,
    ratedPower: null,
    samples: { expected: days * 288, observed: days * 288 - 14, quality: null },
    warnings: [],
  }
}

const POINTS = [
  ['E_DC', 'eed.edc', 'eed.reuse_upgrade', null],
  ['E_IT', 'eed.eit', null, null],
  ['E_DC_BG', 'eed.edc_bg', null, null],
  ['W_IN', 'eed.win', null, null],
  ['W_IN_FRE', 'eed.win_fre', null, null],
  ['E_REUSE', 'eed.reuse', null, null],
  ['E_RES_OS', 'eed.res_os', null, null],
  ['E_RES_PPA', null, null, 'PPA'],
  ['E_RES_GOO', null, null, 'GOO'],
]

export function kpiGapMap(facility, req) {
  const { from, to } = range(req)
  const days = daysOf({ from, to })
  const current = to >= `${thisYear()}-01-01`
  const site = [facility.id, facility.name]
  const utility = [2090000010, 'Utility Feed']
  const generator = [2090000011, 'Generator G1']

  const slot = (tag, unit, state, extra = {}) => ({
    tag,
    unit,
    retired: false,
    deferred: false,
    profile: { slot: tag, state, expectedBindings: 0, summingLevel: null, comments: '' },
    effective: {
      state,
      expectedBindings: extra.expected ?? 0,
      summingLevel: extra.level ?? null,
      summingLevelDeclared: extra.level != null,
      measurementBasis: null,
    },
    issues: [],
    primaryBindings: extra.bindings?.length ?? 0,
    bindings: extra.bindings ?? [],
    rejected: extra.rejected ?? [],
    proxies: extra.proxies ?? [],
  })
  const level = (objectClass, domainType = null) => ({ class: objectClass, domainType })
  const meter = (id, name, on) => [binding(id, name, on, on, days.length)]

  return {
    facilityId: facility.id,
    facilityName: facility.name,
    from: `${from}T00:00:00Z`,
    to: `${to}T23:59:59Z`,
    firstDay: from,
    lastDay: to,
    engine: kpiStatus(facility),
    days: days.map((day) => {
      const lost = lacksFreshwater(day)
      return {
        day,
        state: Date.now() - Date.parse(day) < 6 * DAY_MS ? 'PROVISIONAL' : 'SETTLED',
        components: Object.fromEntries(
          Object.keys(COMPONENTS).map((id) => [
            id,
            id === 'REUSE' ? 'PROXY' : id === 'WIN_FRE' && lost ? 'MISSING' : 'MEASURED',
          ]),
        ),
        diagnostics: lost
          ? [
              {
                code: 'BINDING_COUNT_MISMATCH',
                component: 'WIN_FRE',
                dciId: null,
                from: null,
                to: null,
                detail: 1,
              },
            ]
          : [],
      }
    }),
    slots: [
      slot('eed.edc', 'kWh', 'METERED', {
        expected: 1,
        level: level('PowerDomain', 'GRID_ENTRY'),
        bindings: meter(90101, 'Active energy import', utility),
      }),
      slot('eed.edc_bg', 'kWh', 'METERED', {
        expected: 1,
        level: level('PowerDomain', 'GENERATOR'),
        bindings: meter(90102, 'Generated energy', generator),
      }),
      slot('eed.res_os', 'kWh', 'METERED', { bindings: meter(90103, 'PV energy', site) }),
      slot('eed.eit', 'kWh', 'METERED', {
        level: level('Rack'),
        bindings: meter(90104, 'IT energy', site),
      }),
      slot('eed.win', 'm³', 'METERED', { bindings: meter(90105, 'Water meter', site) }),
      slot('eed.win_fre', 'm³', 'METERED', {
        expected: current ? 2 : 1,
        bindings: meter(90106, 'Freshwater meter 1', site),
        rejected: current
          ? [
              {
                systemTag: 'eed.win_fre',
                dciId: 90107,
                ownerId: facility.id,
                ownerName: facility.name,
                bindingObjectId: facility.id,
                bindingObjectName: facility.name,
                reason: 'NO_UNIT',
              },
            ]
          : [],
      }),
      slot('eed.reuse', 'kWh', 'PROXIED', {
        proxies: [
          {
            id: 7,
            kind: 'ADD',
            dailyEffect: COMPONENTS.REUSE,
            validFrom: `${thisYear() - 1}-01-01`,
            validTo: null,
            daysInForce: days.length,
            justification: 'Heat supply contract, average of the last heating season',
          },
        ],
      }),
      slot('eed.reuse_upgrade', 'kWh', 'NOT_APPLICABLE'),
    ],
    eitBasis: null,
    ledger: [],
    definitionSet: {
      setId: 'EED-2026',
      setVersion: '2',
      dataPoints: POINTS.map(([id, slotTag, deductedSlot, ledger]) => ({
        id,
        slot: slotTag,
        deductedSlot,
        ledger,
        satisfied: slotTag != null || ledger === 'PPA',
      })),
    },
    snapshots: [],
    missingDeclarations: current ? ['certification', 'generatorEmissionFactor'] : [],
  }
}

/** Handler of a facility's KPI document. */
export function kpiHandler(read) {
  return (req, res) => {
    const facility = kpiFacility(req, res)
    return facility ? read(facility, req) : {}
  }
}
