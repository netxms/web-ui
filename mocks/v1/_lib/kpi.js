// KPI engine answers for the facility fixture (kpi_json.cpp and kpi_gapmap.cpp in the server's
// core). The previous year is complete; this year a freshwater meter is rejected and silent since
// December 1, and the certification and the generator emission factor are not declared. Days before
// the previous year have no record until they are computed. Setup changes are kept until the dev
// server restarts: with one freshwater meter expected, recomputed days have their freshwater intake.
import fs from 'node:fs'
import path from 'node:path'
import { fail, readBody } from './dataCenter.js'
import { getObject } from './objectStore.js'

const catalog = JSON.parse(fs.readFileSync(path.resolve('mocks/v1/kpi/catalog.json'), 'utf-8'))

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

const level = (objectClass, domainType = null) => ({ class: objectClass, domainType })

function seedSetup() {
  const lastYear = thisYear() - 1
  const profile = (slot, state, expectedBindings = 0, summingLevel = null, comments = '') => ({
    slot,
    state,
    expectedBindings,
    summingLevel,
    comments,
  })
  const declaration = (key, value, effectiveFrom = `${lastYear}-01-01`) => ({
    key,
    effectiveFrom,
    value,
    createdAt: `${effectiveFrom < `${thisYear()}-01-01` ? lastYear : thisYear()}-01-01T09:30:00Z`,
    createdBy: 1,
    frozen: effectiveFrom < `${thisYear()}-01-01`,
  })
  const proxy = (id, dailyQuantity, validFrom, justification, supersededBy = null) => ({
    id,
    slot: 'eed.reuse',
    kind: 'ADD',
    dailyQuantity,
    validFrom,
    validTo: null,
    justification,
    createdBy: 1,
    createdAt: `${lastYear}-0${id - 3}-10T08:15:00Z`,
    supersededBy,
  })
  return {
    profile: [
      profile('eed.edc', 'METERED', 1, level('PowerDomain', 'GRID_ENTRY'), 'Utility meter'),
      profile('eed.edc_bg', 'METERED', 1, level('PowerDomain', 'GENERATOR')),
      profile('eed.res_os', 'METERED', 1),
      profile('eed.eit', 'METERED', 1, level('Rack')),
      profile('eed.win', 'METERED', 1),
      profile('eed.win_fre', 'METERED', 2, null, 'City water, two inlets'),
      profile('eed.reuse', 'PROXIED'),
      profile('eed.reuse_upgrade', 'NOT_APPLICABLE'),
    ],
    declarations: [
      declaration('reportedName', 'Riga Data Center'),
      declaration('operatorName', 'Example Operator'),
      declaration('dcType', 'Colocation'),
      declaration('locationNuts3', 'LV006'),
      declaration('entryIntoOperation', '2019-04'),
      declaration('gridFlexibility', 'NO'),
      declaration('wasteHeatReuseReady', 'YES'),
      declaration('mixedUseBuilding', 'NO'),
      declaration('freshwaterBasis', 'REGULATION'),
      declaration('goGranularity', 'ANNUAL'),
      declaration('gridEmissionFactor', '104.2'),
      declaration('gridEmissionFactor', '92.5', `${thisYear()}-01-01`),
      declaration('gridEmissionFactor', '88', `${thisYear() + 1}-01-01`),
      declaration('emissionFactorBasis', 'National residual mix, location-based'),
    ],
    proxies: [
      proxy(5, 600, `${lastYear}-01-01`, 'Heat supply contract, contracted amount', 7),
      proxy(
        7,
        COMPONENTS.REUSE,
        `${lastYear}-01-01`,
        'Heat supply contract, average of the last heating season',
      ),
    ],
    ledger: seedLedger(lastYear),
    recomputed: [],
    computed: [],
  }
}

function seedLedger(lastYear) {
  const year = lastYear + 1
  const entry = (id, kind, quantity, [periodFrom, periodTo], extra) => ({
    id,
    kind,
    energyType: 'RENEWABLE',
    quantity,
    periodFrom,
    periodTo,
    assetCommissioned: null,
    productionFrom: null,
    productionTo: null,
    sameZone: false,
    externalRef: null,
    justification: '',
    createdBy: 1,
    createdAt: `${periodFrom.slice(0, 4)}-02-0${id}T10:00:00Z`,
    supersededBy: null,
    ...extra,
  })
  const wholeYear = (y) => [`${y}-01-01`, `${y}-12-31`]
  const certificate = {
    assetCommissioned: `${lastYear - 4}-06-15`,
    productionFrom: `${lastYear}-01-01`,
    productionTo: `${lastYear}-12-31`,
    sameZone: true,
    externalRef: `GO-${lastYear}-000123456789-0001 to GO-${lastYear}-000123606788-0001`,
  }
  return [
    entry(1, 'PPA', 960000, [`${lastYear}-01-01`, `${year}-12-31`], {
      externalRef: 'PPA-17',
      justification: 'Wind farm contract, annual volume by contract',
    }),
    entry(2, 'GOO', 120000, wholeYear(lastYear), {
      ...certificate,
      justification: 'Cancelled for the facility, first batch',
      supersededBy: 3,
    }),
    entry(3, 'GOO', 150000, wholeYear(lastYear), {
      ...certificate,
      justification: 'Cancelled for the facility, both batches',
      createdAt: `${year}-02-20T10:00:00Z`,
    }),
    entry(4, 'GOO', 90000, wholeYear(year), {
      ...certificate,
      productionFrom: `${year}-01-01`,
      productionTo: `${year}-12-31`,
      sameZone: false,
      externalRef: `GO-${year}-000987`,
      justification: 'Cancelled for the facility',
    }),
    entry(5, 'OS_ADJ', -4200, wholeYear(year), {
      justification: 'Guarantees of origin of the car park roof are sold',
    }),
  ]
}

/** Facility id -> setup changed since the start. */
const setups = new Map()

function setupOf(id) {
  if (!setups.has(id)) setups.set(id, seedSetup())
  return setups.get(id)
}

function lacksFreshwater(id, day) {
  return day >= `${thisYear()}-12-01` && !setupOf(id).recomputed.some(inRange(day))
}

const inRange = (day) => (range) => range.from <= day && day <= range.to

const hasRecord = (id, day) =>
  day >= `${thisYear() - 1}-01-01` || setupOf(id).computed.some(inRange(day))

const dayState = (day) => (Date.now() - Date.parse(day) < 6 * DAY_MS ? 'PROVISIONAL' : 'SETTLED')

/** Current proxies of a slot in force on any day of the range. */
function proxiesInForce(id, slot, from, to = from) {
  return setupOf(id).proxies.filter(
    (p) =>
      p.slot === slot && !p.supersededBy && p.validFrom <= to && (!p.validTo || p.validTo >= from),
  )
}

function qualityOf(facilityId, id, day) {
  if (id === 'REUSE') {
    return proxiesInForce(facilityId, 'eed.reuse', day).length ? 'PROXY' : 'MISSING'
  }
  return id === 'WIN_FRE' && lacksFreshwater(facilityId, day) ? 'MISSING' : 'MEASURED'
}

function declared(id, key, day) {
  return setupOf(id)
    .declarations.filter((d) => d.key === key && d.effectiveFrom <= day)
    .sort((a, b) => a.effectiveFrom.localeCompare(b.effectiveFrom))
    .at(-1)?.value
}

const dayCount = (from, to) => Math.max(0, (Date.parse(to) - Date.parse(from)) / DAY_MS + 1)
const later = (a, b) => (a > b ? a : b)
const earlier = (a, b) => (a < b ? a : b)

/** First stricter requirement a guarantee of origin does not meet. */
function guaranteeReason(entry, granularity) {
  if (!granularity) return 'GRANULARITY_NOT_DECLARED'
  if (!entry.productionFrom) return 'PRODUCTION_PERIOD_MISSING'
  const unit = (day) => day.slice(0, { ANNUAL: 4, MONTHLY: 7 }[granularity] ?? 10)
  const expected = unit(entry.periodFrom)
  if (unit(entry.periodTo) !== expected) return 'PERIOD_EXCEEDS_GRANULARITY'
  if (unit(entry.productionFrom) !== expected || unit(entry.productionTo) !== expected) {
    return 'PRODUCTION_PERIOD_MISMATCH'
  }
  return entry.sameZone ? 'NONE' : 'ZONE_NOT_MATCHED'
}

const currentEntries = (id) => setupOf(id).ledger.filter((e) => !e.supersededBy)

/** QualifyEed2026() and SumLedgerEntries() of the server. */
function ledgerContributions(facilityId, from, to, entries = currentEntries(facilityId)) {
  const contributions = []
  for (const entry of entries) {
    for (let year = Number(from.slice(0, 4)); year <= Number(to.slice(0, 4)); year++) {
      const first = later(entry.periodFrom, `${year}-01-01`)
      const last = earlier(entry.periodTo, `${year}-12-31`)
      const counted = dayCount(later(first, from), earlier(last, to))
      if (!counted) continue
      const days = dayCount(first, last)
      const partly = days < dayCount(entry.periodFrom, entry.periodTo)
      let reason = 'NONE'
      if (entry.kind === 'GOO') {
        reason = guaranteeReason(entry, declared(facilityId, 'goGranularity', `${year}-12-31`))
      }
      if (reason === 'NONE' && entry.kind !== 'OS_ADJ') {
        if (!entry.assetCommissioned) reason = 'ASSET_AGE_UNKNOWN'
        else if (entry.assetCommissioned < `${year - 10}-01-01`) reason = 'ASSET_TOO_OLD'
      }
      const volume = (entry.quantity * days) / dayCount(entry.periodFrom, entry.periodTo)
      const energy = entry.energyType === 'RENEWABLE' ? 'ERES' : 'ENUC'
      contributions.push({
        entry,
        reportYear: year,
        qualifies: true,
        quantity: `${energy}_${entry.kind === 'OS_ADJ' ? 'OS' : entry.kind}`,
        nc: reason === 'NONE' && entry.kind !== 'OS_ADJ',
        volume,
        reason: partly ? 'PERIOD_PARTLY_OUTSIDE' : reason,
        windowVolume: (volume * counted) / days,
      })
    }
  }
  return contributions
}

const volumeOf = (contributions, accept) =>
  contributions.filter(accept).reduce((sum, c) => sum + c.windowVolume, 0)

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
    snapshots: snapshotYears(facility),
  }
}

/** Snapshots with their content. The first version was frozen before a ledger entry was corrected. */
function snapshotsOf(facility) {
  const setup = setupOf(facility.id)
  if (!setup.snapshots) {
    setup.snapshots = []
    const year = thisYear() - 1
    const corrected = setup.ledger
      .filter((e) => !e.supersededBy)
      .map((e) => setup.ledger.find((old) => old.supersededBy === e.id) ?? e)
    addSnapshot(facility, year, { frozenAt: `${year + 1}-01-06T00:45:03Z`, frozenBy: 0 }, corrected)
    addSnapshot(facility, year, {
      frozenAt: `${year + 1}-02-21T08:12:40Z`,
      reason: 'Second batch of guarantees of origin added to the ledger',
    })
  }
  return setup.snapshots
}

const latestSnapshot = (facility, year) =>
  snapshotsOf(facility).findLast((s) => s.info.reportingYear === year)

function addSnapshot(facility, year, header, entries) {
  const setup = setupOf(facility.id)
  const previous = latestSnapshot(facility, year)?.info
  const days = { url: `/kpi?from=${year}-01-01&to=${year}-12-31` }
  const info = {
    id: setup.snapshots.length + 1,
    reportingYear: year,
    version: (previous?.version ?? 0) + 1,
    supersedes: previous?.id ?? null,
    setId: 'EED-2026',
    setVersion: '2',
    frozenAt: new Date().toISOString(),
    frozenBy: 1,
    reason: '',
    ...header,
  }
  const window = structuredClone(kpiWindow(facility, days, entries))
  delete window.facilityId
  delete window.clipDay
  const content = {
    format: 3,
    reportingYear: year,
    facility: { id: facility.id, name: facility.name, providerId: 'kpidirect' },
    definitionSet: { id: info.setId, version: info.setVersion },
    window,
    days: kpiDailyRecords(facility, days),
    declarations: structuredClone(setup.declarations),
  }
  setup.snapshots.push({ info, content })
  return info.id
}

/** IsSnapshotStale() of the server. */
function isStale(facility, { info }) {
  const { ledger, declarations, recomputed } = setupOf(facility.id)
  const [first, last] = [`${info.reportingYear}-01-01`, `${info.reportingYear}-12-31`]
  const covers = (from, to) => from <= last && to >= first
  return (
    ledger.some((e) => e.createdAt > info.frozenAt && covers(e.periodFrom, e.periodTo)) ||
    declarations.some((d) => d.createdAt > info.frozenAt && d.effectiveFrom <= last) ||
    recomputed.some((r) => r.at > info.frozenAt && covers(r.from, r.to))
  )
}

const firstUnsettledDay = (facility, year) =>
  daysOf({ from: `${year}-01-01`, to: `${year}-12-31` }).find(
    (day) => !hasRecord(facility.id, day) || dayState(day) !== 'SETTLED',
  ) ?? null

function snapshotYears(facility) {
  const computed = setupOf(facility.id).computed.map(({ from }) => Number(from.slice(0, 4)))
  const years = []
  for (let year = Math.min(thisYear() - 1, ...computed); year <= thisYear(); year++) {
    const latest = latestSnapshot(facility, year)
    const day = latest ? null : firstUnsettledDay(facility, year)
    years.push({
      year,
      status: latest ? 'FROZEN' : day ? 'BLOCKED' : 'NONE',
      snapshotId: latest?.info.id ?? null,
      version: latest?.info.version ?? null,
      frozenAt: latest?.info.frozenAt ?? null,
      stale: latest ? isStale(facility, latest) : null,
      firstUnsettledDay: day,
    })
  }
  return years
}

export const kpiSnapshotsHandler = kpiHandler((facility) => ({
  facilityId: facility.id,
  snapshots: snapshotsOf(facility).map((s) => s.info),
  years: snapshotYears(facility),
}))

export function kpiSnapshotHandler(req, res) {
  const facility = kpiFacility(req, res)
  if (!facility) return {}
  const snapshot = snapshotsOf(facility).find((s) => s.info.id === Number(slotOf(req)))
  return snapshot?.content ?? fail(res, 404, 'Facility has no snapshot with given ID')
}

export const kpiFreezeHandler = changeHandler((facility, { year, reason = '' }) => {
  if (!(year >= 1900 && year <= 9999)) return [400, 'Invalid reporting year']
  if (isBusy()) return [409, BUSY]
  const day = firstUnsettledDay(facility, year)
  if (day) return [409, `Year cannot be frozen: day ${day} has no settled records`]
  if (latestSnapshot(facility, year) && !reason.trim()) {
    return [400, 'Reason is required to supersede existing snapshot']
  }
  for (const declaration of setupOf(facility.id).declarations) {
    if (declaration.effectiveFrom <= `${year}-12-31`) declaration.frozen = true
  }
  return [201, { id: addSnapshot(facility, year, { reason: reason.trim() }) }]
})

const defined = (value, spread = 0) => ({
  value,
  undefined: null,
  lower: value * (1 - spread),
  upper: value * (1 + spread),
})
const missing = (reason) => ({ value: null, undefined: reason, lower: null, upper: null })
const rating = (value, low = value, high = value) => ({ value, low, high, margin: 0.04 })

/** Last year's generator factor is left out of the declarations to keep the gap of this year. */
function factorOf(id, key, day) {
  const value = declared(id, key, day)
  if (value != null) return Number(value)
  return day < `${thisYear()}-01-01` ? 700 : null
}

/** @param {object[]} [entries] - ledger entries to count, the current ones by default */
export function kpiWindow(facility, req, entries) {
  const { from, to } = range(req)
  const days = daysOf({ from, to })
  const water = days.filter((day) => lacksFreshwater(facility.id, day)).length
  const generatorFactor = factorOf(facility.id, 'generatorEmissionFactor', to)
  const sum = (id) => COMPONENTS[id] * days.length
  const unrecorded = days.filter((day) => !hasRecord(facility.id, day)).length
  const unproxied = days.filter((day) => qualityOf(facility.id, 'REUSE', day) === 'MISSING').length
  const contributions = ledgerContributions(facility.id, from, to, entries)
  const renewable = volumeOf(contributions, (c) => c.entry.energyType === 'RENEWABLE')
  const contracted = volumeOf(contributions, () => true)
  const kpis = {
    PUE: defined(sum('EDC_GROSS') / sum('EIT'), 0.012),
    WUE: water ? missing('MISSING_INPUT') : defined((sum('WIN_FRE') / sum('EIT')) * 1000, 0.03),
    ERF: unproxied ? missing('MISSING_INPUT') : defined(sum('REUSE') / sum('EDC_GROSS')),
    REF: defined((sum('RES_OS') + renewable) / sum('EDC_GROSS')),
    LEEF: defined((sum('RES_OS') + contracted) / sum('EDC_GROSS')),
  }
  if (unrecorded) for (const id of Object.keys(kpis)) kpis[id] = missing('MISSING_INPUT')
  const grid = (sum('EDC_GROSS') - sum('EDC_BG') - sum('RES_OS')) * 0.0925
  const generator =
    generatorFactor == null
      ? missing('FACTOR_NOT_DECLARED')
      : defined((sum('EDC_BG') * generatorFactor) / 1000)
  const emissions = generator.value == null ? generator : defined(grid + generator.value)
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
        const lost = Math.max(unrecorded, { WIN_FRE: water, REUSE: unproxied }[id] ?? 0)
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
    quantities: {
      E_DC: defined(sum('EDC_GROSS')),
      E_IT: defined(sum('EIT')),
      E_RES_GOO: defined(volumeOf(contributions, (c) => c.entry.kind === 'GOO')),
      E_RES_PPA: defined(volumeOf(contributions, (c) => c.entry.kind === 'PPA')),
    },
    kpis,
    eitBasis: { lowest: 2, shares: [0, 0, 0.12, 0.88] },
    nonConformantBasis: false,
    negativeOnSiteRenewable: false,
    classApplicable: true,
    pueClass: rating('C', 'B', 'C'),
    wueClass: water ? null : rating('B'),
    ledger: contributions,
    ledgerEntryIds: contributions.filter((c) => c.windowVolume).map((c) => c.entry.id),
    carbon: {
      methodId: 'CUE-LB',
      methodVersion: '2',
      cue: generator.value == null ? generator : defined(emissions.value / sum('EIT')),
      emissions,
      gridEmissions: defined(grid),
      generatorEmissions: generator,
      gridEnergy: defined(grid / 0.0925),
      generatorEnergy: defined(sum('EDC_BG')),
      gridFactors: factor(92.5),
      generatorFactors: generatorFactor == null ? [] : factor(generatorFactor),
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
  const { profile } = setupOf(facility.id)

  const slot = (tag, unit, extra = {}) => {
    const record = profile.find((r) => r.slot === tag) ?? null
    return {
      tag,
      unit,
      retired: false,
      deferred: false,
      context: false,
      requiredByProvider: false,
      profile: record,
      effective: {
        state: record?.state ?? 'ABSENT',
        expectedBindings: record?.expectedBindings ?? 0,
        summingLevel: record?.summingLevel ?? null,
        summingLevelDeclared: record?.summingLevel != null,
        measurementBasis: null,
      },
      issues: [],
      primaryBindings: record?.state === 'METERED' ? (extra.bindings?.length ?? 0) : 0,
      bindings: extra.bindings ?? [],
      rejected: extra.rejected ?? [],
      proxies: proxiesInForce(facility.id, tag, from, to).map((p) => ({
        id: p.id,
        kind: p.kind,
        dailyEffect: p.kind === 'ADD' ? p.dailyQuantity : -p.dailyQuantity,
        validFrom: p.validFrom,
        validTo: p.validTo,
        daysInForce: days.filter((day) => day >= p.validFrom && (!p.validTo || day <= p.validTo))
          .length,
        justification: p.justification,
      })),
    }
  }
  const hasSource = (tag) => {
    const state = profile.find((r) => r.slot === tag)?.state ?? 'ABSENT'
    if (state === 'PROXIED') return proxiesInForce(facility.id, tag, from, to).length > 0
    return state !== 'ABSENT'
  }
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
      const lost = lacksFreshwater(facility.id, day)
      if (!hasRecord(facility.id, day)) return { day, state: null }
      return {
        day,
        state: dayState(day),
        components: Object.fromEntries(
          Object.keys(COMPONENTS).map((id) => [id, qualityOf(facility.id, id, day)]),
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
                inputName: null,
              },
            ]
          : [],
      }
    }),
    slots: [
      slot('eed.edc', 'kWh', {
        bindings: meter(90101, 'Active energy import', utility),
      }),
      slot('eed.edc_bg', 'kWh', {
        bindings: meter(90102, 'Generated energy', generator),
      }),
      slot('eed.res_os', 'kWh', { bindings: meter(90103, 'PV energy', site) }),
      slot('eed.eit', 'kWh', {
        bindings: meter(90104, 'IT energy', site),
      }),
      slot('eed.win', 'm³', { bindings: meter(90105, 'Water meter', site) }),
      slot('eed.win_fre', 'm³', {
        bindings: [
          ...meter(90106, 'Freshwater meter 1', site),
          ...(current ? [] : meter(90107, 'Freshwater meter 2', site)),
        ],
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
      slot('eed.reuse', 'kWh'),
      slot('eed.reuse_upgrade', 'kWh'),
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
        satisfied: slotTag
          ? hasSource(slotTag)
          : ledgerContributions(facility.id, from, to).some(
              (c) => c.entry.kind === ledger && c.windowVolume,
            ),
      })),
    },
    snapshots: [],
    modelParameters: [],
    missingDeclarations: current
      ? catalog.declarationKeys
          .map((d) => d.key)
          .filter((key) => declared(facility.id, key, to) == null)
      : [],
  }
}

/** Differs between days, and is lower at weekends. */
function dailyFactor(day) {
  const ms = Date.parse(day)
  const weekend = [0, 6].includes(new Date(ms).getUTCDay())
  return (weekend ? 0.94 : 1) + 0.03 * Math.sin(ms / DAY_MS)
}

export function kpiDailyRecords(facility, req) {
  return daysOf(range(req))
    .filter((day) => hasRecord(facility.id, day))
    .map((day) => ({
      day,
      state: dayState(day),
      inputDigest: '',
      computedAt: new Date(Date.parse(day) + DAY_MS + 7200000).toISOString(),
      components: Object.fromEntries(
        Object.entries(COMPONENTS).map(([id, average]) => {
          const quality = qualityOf(facility.id, id, day)
          const value = quality === 'MISSING' ? null : average * dailyFactor(day)
          const bounded = quality === 'MEASURED'
          return [
            id,
            {
              value,
              quality,
              lower: bounded ? value * 0.99 : null,
              upper: bounded ? value * 1.01 : null,
              completeness: quality === 'MISSING' ? 0 : 0.998,
              methodId: 1,
              ...(id === 'EIT' && { basis: { lowest: 2, shares: [0, 0, 0.12, 0.88] } }),
            },
          ]
        }),
      ),
    }))
}

/** Handler of a facility's KPI document. */
export function kpiHandler(read) {
  return (req, res) => {
    const facility = kpiFacility(req, res)
    return facility ? read(facility, req) : {}
  }
}

/** Handler of a change: `change(facility, body, req)` returns `[status, document]`. */
function changeHandler(change) {
  return async (req, res) => {
    const body = await readBody(req)
    const facility = kpiFacility(req, res)
    if (!facility) return {}
    snapshotsOf(facility)
    const [status, document] = change(facility, body ?? {}, req)
    if (status >= 400) return fail(res, status, document)
    res.statusCode = status
    if (status === 204) res.end()
    return document
  }
}

const slotOf = (req) => decodeURIComponent(req.url.split('?')[0].split('/').at(-1))

export const kpiProfileHandler = kpiHandler((facility) => setupOf(facility.id).profile)
export const kpiDeclarationsHandler = kpiHandler((facility) => setupOf(facility.id).declarations)

export const kpiProfilePutHandler = changeHandler((facility, body, req) => {
  const slot = catalog.slots.find((s) => s.tag === slotOf(req) && s.tier === 'FIRST_CLASS')
  if (!slot) return [400, 'Slot is not configurable (unknown, deferred or retired slot)']
  if (body.state === 'METERED' && !(body.expectedBindings >= 1)) {
    return [400, 'Metered slot requires expected number of bindings']
  }
  const setup = setupOf(facility.id)
  const record = {
    slot: slot.tag,
    state: body.state,
    expectedBindings: body.expectedBindings ?? 0,
    summingLevel: body.summingLevel ?? null,
    comments: body.comments ?? '',
  }
  setup.profile = [...setup.profile.filter((r) => r.slot !== slot.tag), record]
  return [200, record]
})

export const kpiProfileDeleteHandler = changeHandler((facility, body, req) => {
  const setup = setupOf(facility.id)
  const rest = setup.profile.filter((r) => r.slot !== slotOf(req))
  if (rest.length === setup.profile.length) return [404, 'There is no record for the slot']
  setup.profile = rest
  return [204]
})

const VALUE_PATTERNS = {
  NUTS3: /^[A-Z]{2}[A-Z0-9]{3}$/,
  ENTRY_INTO_OPERATION: /^(\d{4}-\d{2}(-\d{2})?|DESIGN:\d{4})$/,
  CERTIFICATION: /^(NONE|(SELF|THIRD_PARTY):.+)$/,
  EMISSION_FACTOR: /^\d{1,4}(\.\d{1,6})?$/,
}

export const kpiDeclareHandler = changeHandler((facility, { key, value, effectiveFrom }) => {
  const definition = catalog.declarationKeys.find((d) => d.key === key)
  if (!definition) return [400, 'Unknown declaration key']
  const pattern = VALUE_PATTERNS[definition.format]
  if (!value || (pattern && !pattern.test(value))) {
    return [400, 'Invalid value for this declaration key']
  }
  const setup = setupOf(facility.id)
  const day = effectiveFrom ?? isoDay(Date.now())
  const sameDay = (d) => d.key === key && d.effectiveFrom === day
  if (setup.declarations.find(sameDay)?.frozen) {
    return [409, 'Declaration is in effect in a frozen reporting year']
  }
  const record = {
    key,
    effectiveFrom: day,
    value,
    createdAt: new Date().toISOString(),
    createdBy: 1,
    frozen: false,
  }
  setup.declarations = [...setup.declarations.filter((d) => !sameDay(d)), record]
  return [204]
})

/** The only provider of the catalog has no model parameters. */
export const kpiModelParameterSetsHandler = kpiHandler(() => [])

export const kpiProxiesHandler = kpiHandler((facility) => setupOf(facility.id).proxies)

/** Stores a proxy, superseding `current`; answers as the server's validation does. */
function storeProxy(facility, proxy, current = null) {
  const setup = setupOf(facility.id)
  if (!catalog.slots.some((s) => s.tag === proxy.slot && s.component)) {
    return [400, 'Slot does not feed an energy component']
  }
  if (!(proxy.dailyQuantity >= 0)) return [400, 'Daily quantity must be a non-negative number']
  if (!proxy.validFrom) return [400, 'Invalid first day']
  if (proxy.validTo && proxy.validTo < proxy.validFrom) {
    return [400, 'Invalid last day (must not be before the first day)']
  }
  if (!proxy.justification?.trim()) return [400, 'Justification is mandatory']
  const id = Math.max(0, ...setup.proxies.map((p) => p.id)) + 1
  if (current) current.supersededBy = id
  setup.proxies.push({
    id,
    slot: proxy.slot,
    kind: proxy.kind,
    dailyQuantity: proxy.dailyQuantity,
    validFrom: proxy.validFrom,
    validTo: proxy.validTo ?? null,
    justification: proxy.justification.trim(),
    createdBy: 1,
    createdAt: new Date().toISOString(),
    supersededBy: null,
  })
  return [201, { id }]
}

function refusedDeduction(facility, { slot, kind }) {
  const state = setupOf(facility.id).profile.find((r) => r.slot === slot)?.state
  return kind === 'DEDUCT' && state !== 'METERED'
    ? [400, 'Deduction is allowed only for slot that is metered in metering profile']
    : null
}

/** `change(facility, body, current)` with the current proxy named in the path. */
function currentProxyHandler(change) {
  return changeHandler((facility, body, req) => {
    const id = Number(req.url.split('?')[0].split('/').at(-2))
    const current = setupOf(facility.id).proxies.find((p) => p.id === id)
    if (!current) return [400, 'Facility has no proxy declaration with given ID']
    if (current.supersededBy) return [400, 'Proxy declaration is already superseded']
    return change(facility, body, current)
  })
}

export const kpiProxyAddHandler = changeHandler(
  (facility, body) => refusedDeduction(facility, body) ?? storeProxy(facility, body),
)
export const kpiProxySupersedeHandler = currentProxyHandler(
  (facility, body, current) =>
    refusedDeduction(facility, current) ??
    storeProxy(facility, { ...body, slot: current.slot, kind: current.kind }, current),
)
export const kpiProxyEndHandler = currentProxyHandler((facility, { lastDay }, current) =>
  lastDay
    ? storeProxy(facility, { ...current, validTo: lastDay }, current)
    : [400, 'Last day is mandatory'],
)

export const kpiLedgerHandler = kpiHandler((facility) => setupOf(facility.id).ledger)

export const kpiLedgerQualificationHandler = kpiHandler((facility, req) => {
  const year = Number(new URL(req.url, 'http://mock').searchParams.get('year'))
  const dayFrom = `${year}-01-01`
  const dayTo = `${year}-12-31`
  const contributions = ledgerContributions(facility.id, dayFrom, dayTo)
  const volumes = {}
  for (const id of ['ERES_PPA', 'ERES_GOO', 'ERES_OS', 'ENUC_PPA', 'ENUC_GOO', 'ENUC_OS']) {
    if (id.endsWith('_OS')) {
      volumes[`${id}_ADJ`] = volumeOf(contributions, (c) => c.quantity === id)
    } else {
      volumes[id] = volumeOf(contributions, (c) => c.quantity === id)
      volumes[`${id}_NC`] = volumeOf(contributions, (c) => c.quantity === id && c.nc)
    }
  }
  return {
    facilityId: facility.id,
    year,
    dayFrom,
    dayTo,
    setId: 'EED-2026',
    setVersion: '2',
    contributions,
    volumes,
  }
})

/** Why the server refuses the entry, or null. */
function ledgerRefusal(e) {
  if (!['PPA', 'GOO', 'OS_ADJ'].includes(e.kind)) return 'Invalid entry kind'
  if (typeof e.quantity !== 'number') return 'Quantity is missing or is not a number'
  if (e.quantity < 0 && (e.kind !== 'OS_ADJ' || e.energyType === 'NUCLEAR')) {
    return 'Quantity can be negative only for on-site adjustment'
  }
  if (!e.periodFrom || !e.periodTo || e.periodTo < e.periodFrom) {
    return 'Invalid covered period (last day must not be before the first day)'
  }
  if (e.assetCommissioned && e.kind === 'OS_ADJ') {
    return 'Commissioning day of production asset is not valid or is given for on-site adjustment'
  }
  if ((e.productionFrom || e.productionTo || e.sameZone) && e.kind !== 'GOO') {
    return 'Production period is allowed only for guarantees of origin'
  }
  return e.justification?.trim() ? null : 'Justification is mandatory'
}

function storeLedgerEntry(facility, body, current = null) {
  const refusal = ledgerRefusal(body)
  if (refusal) return [400, refusal]
  const { ledger } = setupOf(facility.id)
  const id = Math.max(0, ...ledger.map((e) => e.id)) + 1
  if (current) current.supersededBy = id
  ledger.push({
    ...body,
    id,
    externalRef: body.externalRef || null,
    createdBy: 1,
    createdAt: new Date().toISOString(),
    supersededBy: null,
  })
  return [201, { id }]
}

export const kpiLedgerAddHandler = changeHandler((facility, body) =>
  storeLedgerEntry(facility, body),
)

export const kpiLedgerSupersedeHandler = changeHandler((facility, body, req) => {
  const id = Number(req.url.split('?')[0].split('/').at(-2))
  const current = setupOf(facility.id).ledger.find((e) => e.id === id)
  if (!current) return [400, 'Facility has no ledger entry with given ID']
  if (current.supersededBy) return [400, 'Ledger entry is already superseded']
  return storeLedgerEntry(facility, body, current)
})

const TASK_SECONDS = 5
const tasks = new Map()

const BUSY = 'Computation of daily KPI records is running for the facility'
const isBusy = () => [...tasks.values()].some((task) => taskState(task) === 'running')

/** Runs `finish` at once or, for a long period, at the end of a background task. */
function compute(facility, { from, to }, action, finish) {
  if (!from || !to || from > to) return [400, 'Invalid window']
  if (isBusy()) return [409, BUSY]
  if (daysOf({ from, to }).length <= 31) return [200, { taskId: null, ...finish() }]
  const taskId = tasks.size + 1
  tasks.set(taskId, {
    started: Date.now(),
    finish,
    description: `${action} KPI days of facility ${facility.name}`,
  })
  return [202, { taskId }]
}

export const kpiRecomputeHandler = changeHandler((facility, { from, to, reason }) => {
  if (!reason?.trim()) return [400, 'Reason is mandatory']
  const setup = setupOf(facility.id)
  const expected = setup.profile.find((r) => r.slot === 'eed.win_fre')?.expectedBindings
  return compute(facility, { from, to }, 'Recompute', () => {
    setup.computed.push({ from, to })
    if (expected === 1) setup.recomputed.push({ from, to, at: new Date().toISOString() })
  })
})

export const kpiComputeHandler = changeHandler((facility, { from, to }) =>
  compute(facility, { from, to }, 'Compute missing', () => {
    const computedDays = daysOf({ from, to }).filter((day) => !hasRecord(facility.id, day)).length
    setupOf(facility.id).computed.push({ from, to })
    return { computedDays }
  }),
)

export const kpiResyncHandler = changeHandler(() => (isBusy() ? [409, BUSY] : [204]))

function taskState(task) {
  return Date.now() - task.started < TASK_SECONDS * 1000 ? 'running' : 'completed'
}

export function backgroundTaskHandler(req, res) {
  const id = Number(slotOf(req))
  const task = tasks.get(id)
  if (!task) return fail(res, 404)
  const state = taskState(task)
  if (state === 'completed') {
    task.finish?.()
    task.finish = null
  }
  return {
    id,
    description: task.description,
    state,
    progress: state === 'completed' ? 100 : 0,
    completionTime: null,
    failureReason: null,
  }
}
