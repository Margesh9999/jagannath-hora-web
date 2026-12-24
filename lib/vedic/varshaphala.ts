import * as Astronomy from 'astronomy-engine'
import type { BirthData, ComputedChart, DashaPeriod } from './types'
import { SIGNS, VIMSHOTTARI, NAKSHATRAS, type PlanetKey } from './constants'
import { computeChart, normalize360 } from './astronomy'

export interface MuddaDasha {
  mahadashas: DashaPeriod[]
  current: { maha: DashaPeriod; antar: DashaPeriod | null }
  yearLengthDays: number
}

export interface VarshaphalaResult {
  year: number
  age: number
  returnUTC: string // ISO
  returnLocal: string // YYYY-MM-DD HH:MM local
  chart: ComputedChart
  munthaSign: number
  munthaSignName: string
  munthaHouse: number
  munthaLord: PlanetKey
  varshesh: PlanetKey
  lagnaLord: PlanetKey
  mudda: MuddaDasha
}

// Tropical longitude of the Sun at a UTC instant (light helper for return search)
export function sunTropicalLongitude(date: Date): number {
  const t = Astronomy.MakeTime(date)
  const vec = Astronomy.GeoVector(Astronomy.Body.Sun, t, true)
  return normalize360(Astronomy.Ecliptic(vec).elon)
}

// Find the UTC moment in `year` when the tropical Sun returns to natalSunTropical.
export function solarReturnMoment(natalSunTropical: number, year: number, birth: BirthData): Date {
  const [, bm, bd] = birth.date.split('-').map(Number)
  const [bhh, bmm] = birth.time.split(':').map(Number)
  const bdayUTC = new Date(Date.UTC(year, bm - 1, bd, bhh, bmm) - birth.timezoneOffset * 3600 * 1000)
  const diff = (d: Date) => normalize360(sunTropicalLongitude(d) - natalSunTropical)

  let prev = new Date(bdayUTC.getTime() - 2 * 86400000)
  let prevD = diff(prev)
  for (let i = 0; i < 6 * 24; i++) {
    const cur = new Date(prev.getTime() + 3600000)
    const curD = diff(cur)
    if (prevD > 270 && curD < 90) {
      // crossing between prev and cur — bisect (before: diff>180, after: diff<180)
      let lo = prev.getTime()
      let hi = cur.getTime()
      for (let k = 0; k < 42; k++) {
        const mid = new Date((lo + hi) / 2)
        if (diff(mid) > 180) lo = mid.getTime()
        else hi = mid.getTime()
      }
      return new Date((lo + hi) / 2)
    }
    prev = cur
    prevD = curD
  }
  return bdayUTC // fallback (should not happen)
}

const WEEKDAY_LORDS: PlanetKey[] = ['Sun', 'Moon', 'Mars', 'Mercury', 'Jupiter', 'Venus', 'Saturn']

function fmtLocal(utc: Date, tz: number): { date: string; time: string; label: string } {
  const local = new Date(utc.getTime() + tz * 3600 * 1000)
  const p = (n: number) => n.toString().padStart(2, '0')
  const date = `${local.getUTCFullYear()}-${p(local.getUTCMonth() + 1)}-${p(local.getUTCDate())}`
  const time = `${p(local.getUTCHours())}:${p(local.getUTCMinutes())}`
  return { date, time, label: `${date} ${time}` }
}

export function computeVarshaphala(birth: BirthData, year: number): VarshaphalaResult {
  const natal = computeChart(birth)
  const ret = solarReturnMoment(natal.byKey.Sun.tropicalLongitude, year, birth)
  const next = solarReturnMoment(natal.byKey.Sun.tropicalLongitude, year + 1, birth)
  const yearLenDays = (next.getTime() - ret.getTime()) / 86400000
  const local = fmtLocal(ret, birth.timezoneOffset)

  const varshaBirth: BirthData = {
    date: local.date, time: local.time,
    latitude: birth.latitude, longitude: birth.longitude,
    timezoneOffset: birth.timezoneOffset, place: birth.place, gender: birth.gender,
  }
  const chart = computeChart(varshaBirth)

  const birthYear = parseInt(birth.date.split('-')[0], 10)
  const age = year - birthYear
  const munthaSign = (natal.ascendant.sign + age) % 12
  // house of muntha sign counted from varsha lagna:
  const munthaHouse2 = ((munthaSign - chart.ascendant.sign + 12) % 12) + 1
  const munthaLord = SIGNS[munthaSign].ruler
  const localWeekday = new Date(ret.getTime() + birth.timezoneOffset * 3600 * 1000).getUTCDay()
  const varshesh = WEEKDAY_LORDS[localWeekday]
  const lagnaLord = SIGNS[chart.ascendant.sign].ruler

  // Mudda dasha: Vimshottari order from the natal Moon-nakshatra lord, scaled to the solar year
  const moonNak = natal.byKey.Moon.nakshatra
  const startLord = NAKSHATRAS[moonNak].ruler
  const total = VIMSHOTTARI.reduce((s, d) => s + d.years, 0)
  const startIdx = VIMSHOTTARI.findIndex((d) => d.planet === startLord)
  const seq = [...VIMSHOTTARI.slice(startIdx), ...VIMSHOTTARI.slice(0, startIdx)]
  const mahadashas: DashaPeriod[] = []
  let cursor = new Date(ret)
  for (const s of seq) {
    const durDays = (s.years / total) * yearLenDays
    const end = new Date(cursor.getTime() + durDays * 86400000)
    mahadashas.push({
      planet: s.planet,
      startDate: cursor.toISOString().slice(0, 10),
      endDate: end.toISOString().slice(0, 10),
      level: 'maha',
      durationYears: durDays / 365.25,
    })
    cursor = end
  }
  const now = new Date()
  const curMaha = mahadashas.find((m) => now >= new Date(m.startDate) && now < new Date(m.endDate)) ?? mahadashas[0]
  // antars within current maha
  const mahaDays = (new Date(curMaha.endDate).getTime() - new Date(curMaha.startDate).getTime()) / 86400000
  const subSeq = [...seq.slice(seq.findIndex((s) => s.planet === curMaha.planet)), ...seq.slice(0, seq.findIndex((s) => s.planet === curMaha.planet))]
  let c = new Date(curMaha.startDate)
  let curAntar: DashaPeriod | null = null
  for (const s of subSeq) {
    const d = (s.years / total) * mahaDays
    const end = new Date(c.getTime() + d * 86400000)
    const p: DashaPeriod = { planet: s.planet, startDate: c.toISOString().slice(0, 10), endDate: end.toISOString().slice(0, 10), level: 'antar', durationYears: d / 365.25 }
    if (!curAntar && now >= c && now < end) curAntar = p
    c = end
  }

  return {
    year, age,
    returnUTC: ret.toISOString(),
    returnLocal: local.label,
    chart,
    munthaSign,
    munthaSignName: SIGNS[munthaSign].name,
    munthaHouse: munthaHouse2,
    munthaLord,
    varshesh,
    lagnaLord,
    mudda: { mahadashas, current: { maha: curMaha, antar: curAntar }, yearLengthDays: yearLenDays },
  }
}
