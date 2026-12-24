import type { BirthData, ChartData, DashaPeriod, DashaResult, ComputedChart } from './types'
import { VIMSHOTTARI, ASHTOTTARI, VIMSHOTTARI_TOTAL, ASHTOTTARI_TOTAL, PLANET_ORDER, NAKSHATRAS, SIGNS, type PlanetKey } from './constants'
import { birthToUTC, normalize360 } from './astronomy'

const DAYS_PER_YEAR = 365.25

function addYears(date: Date, years: number): Date {
  return new Date(date.getTime() + years * DAYS_PER_YEAR * 86400000)
}

function fmt(d: Date): string {
  return d.toISOString().slice(0, 10)
}

interface DashaSystemDef {
  system: 'Vimshottari' | 'Ashtottari' | 'Yogini'
  sequence: { planet: PlanetKey; years: number }[]
  total: number
  // for Yogini the cycle length is 8 (different mapping handled separately)
}

// ---- Jaimini Chara Dasha (simplified, clearly labeled in UI) ----
// Order runs zodiacally from the Lagna sign. Durations: movable signs count
// forward to their lord; fixed signs count backward (lord → sign); dual signs
// count forward (simplified). Lord in own sign gives 12 years.
// Scorpio/Aquarius use Mars/Saturn (Ketu/Rahu co-lordship not applied).
function buildChara(birth: BirthData, chart: ComputedChart): DashaResult {
  const birthUTC = birthToUTC(birth)
  const lagna = chart.ascendant.sign
  const order = Array.from({ length: 12 }, (_, i) => (lagna + i) % 12)

  const durFor = (s: number): { lord: PlanetKey; years: number } => {
    const lord = SIGNS[s].ruler
    const lordSign = chart.byKey[lord].sign
    if (lordSign === s) return { lord, years: 12 }
    const nature = s % 3 // 0 movable, 1 fixed, 2 dual
    const years =
      nature === 1
        ? ((s - lordSign + 12) % 12) + 1 // fixed: count from lord to sign
        : ((lordSign - s + 12) % 12) + 1 // movable & dual: count from sign to lord
    return { lord, years }
  }

  const mahadashas: DashaPeriod[] = []
  let cursor = new Date(birthUTC)
  for (const s of order) {
    const { lord, years } = durFor(s)
    const end = addYears(cursor, years)
    mahadashas.push({
      planet: lord, sign: s, signName: SIGNS[s].name,
      startDate: fmt(cursor), endDate: fmt(end), level: 'maha', durationYears: years,
    })
    cursor = new Date(end)
  }

  const now = new Date()
  const currentMaha = mahadashas.find((m) => now >= new Date(m.startDate) && now < new Date(m.endDate)) ?? mahadashas[0]

  // Antars: 12 signs from the maha sign, equal division
  const sub = (fromSign: number, start: Date, totalYears: number, level: 'antar' | 'pratyantar'): DashaPeriod[] => {
    const out: DashaPeriod[] = []
    let c = new Date(start)
    for (let i = 0; i < 12; i++) {
      const s = (fromSign + i) % 12
      const dur = totalYears / 12
      const end = addYears(c, dur)
      out.push({
        planet: SIGNS[s].ruler, sign: s, signName: SIGNS[s].name,
        startDate: fmt(c), endDate: fmt(end), level, durationYears: dur,
      })
      c = new Date(end)
    }
    return out
  }

  const antars = sub(currentMaha.sign!, new Date(currentMaha.startDate), currentMaha.durationYears, 'antar')
  const currentAntar = antars.find((a) => now >= new Date(a.startDate) && now < new Date(a.endDate)) ?? antars[0]
  let currentPratyantar: DashaPeriod | null = null
  if (currentAntar?.sign !== undefined) {
    const prats = sub(currentAntar.sign, new Date(currentAntar.startDate), currentAntar.durationYears, 'pratyantar')
    currentPratyantar = prats.find((p) => now >= new Date(p.startDate) && now < new Date(p.endDate)) ?? prats[0]
  }

  return { system: 'Chara', mahadashas, current: { maha: currentMaha, antar: currentAntar ?? null, pratyantar: currentPratyantar } }
}

function rotateTo(sequence: { planet: PlanetKey; years: number }[], startPlanet: PlanetKey) {
  const idx = sequence.findIndex((s) => s.planet === startPlanet)
  return [...sequence.slice(idx), ...sequence.slice(0, idx)]
}

export type DashaSystem = 'Vimshottari' | 'Ashtottari' | 'Yogini' | 'Chara'

export function buildDasha(
  birth: BirthData,
  chart: ComputedChart,
  system: DashaSystem = 'Vimshottari'
): DashaResult {
  if (system === 'Chara') return buildChara(birth, chart)
  const birthUTC = birthToUTC(birth)
  const moonLong = chart.byKey.Moon.longitude
  const total = 360 / 27
  const nakIdx = Math.floor(normalize360(moonLong) / total) % 27
  const withinNak = normalize360(moonLong) - nakIdx * total
  const fraction = withinNak / total // 0..1 elapsed in the nakshatra

  let sequence: { planet: PlanetKey; years: number }[]
  let totalYears: number
  let startPlanet: PlanetKey

  if (system === 'Vimshottari') {
    sequence = VIMSHOTTARI
    totalYears = VIMSHOTTARI_TOTAL
    startPlanet = NAKSHATRAS[nakIdx].ruler
  } else if (system === 'Ashtottari') {
    sequence = ASHTOTTARI
    totalYears = ASHTOTTARI_TOTAL
    // Ashtottari starts from the nakshatra lord but only 8 planets (no Ketu in sequence? actually Ashtottari uses Sun,Moon,Mars,Mercury,Jupiter,Venus,Saturn,Rahu)
    startPlanet = NAKSHATRAS[nakIdx].ruler
    if (startPlanet === 'Ketu') startPlanet = 'Sun'
  } else {
    // Yogini
    const YOGINI = [
      { planet: 'Moon' as PlanetKey, years: 1 },
      { planet: 'Sun' as PlanetKey, years: 2 },
      { planet: 'Jupiter' as PlanetKey, years: 3 },
      { planet: 'Mars' as PlanetKey, years: 4 },
      { planet: 'Mercury' as PlanetKey, years: 5 },
      { planet: 'Saturn' as PlanetKey, years: 6 },
      { planet: 'Venus' as PlanetKey, years: 7 },
      { planet: 'Rahu' as PlanetKey, years: 8 },
    ]
    sequence = YOGINI
    totalYears = 36
    startPlanet = YOGINI[nakIdx % 8].planet
  }

  const rotated = rotateTo(sequence, startPlanet)
  const firstYears = rotated[0].years
  const elapsedFirst = fraction * firstYears
  const firstStart = addYears(birthUTC, -elapsedFirst)

  // Mahadashas
  const mahadashas: DashaPeriod[] = []
  let cursor = new Date(firstStart)
  for (const s of rotated) {
    const end = addYears(cursor, s.years)
    mahadashas.push({
      planet: s.planet,
      startDate: fmt(cursor),
      endDate: fmt(end),
      level: 'maha',
      durationYears: s.years,
    })
    cursor = new Date(end)
  }

  // Current period at now
  const now = new Date()
  const currentMaha = mahadashas.find((m) => now >= new Date(m.startDate) && now < new Date(m.endDate)) ?? mahadashas[0]

  // Antardashas within currentMaha
  function subPeriods(mahaPlanet: PlanetKey, mahaStart: Date, mahaYears: number, level: 'antar' | 'pratyantar'): DashaPeriod[] {
    const subSeq = rotateTo(sequence, mahaPlanet)
    const out: DashaPeriod[] = []
    let c = new Date(mahaStart)
    for (const s of subSeq) {
      const dur = (s.years * mahaYears) / totalYears
      const end = addYears(c, dur)
      out.push({ planet: s.planet, startDate: fmt(c), endDate: fmt(end), level, durationYears: dur })
      c = new Date(end)
    }
    return out
  }

  const antarPeriods = subPeriods(currentMaha.planet, new Date(currentMaha.startDate), currentMaha.durationYears, 'antar')
  const currentAntar = antarPeriods.find((a) => now >= new Date(a.startDate) && now < new Date(a.endDate)) ?? antarPeriods[0]

  let currentPratyantar: DashaPeriod | null = null
  if (currentAntar) {
    const pratPeriods = subPeriods(currentAntar.planet, new Date(currentAntar.startDate), currentAntar.durationYears, 'pratyantar')
    currentPratyantar = pratPeriods.find((p) => now >= new Date(p.startDate) && now < new Date(p.endDate)) ?? pratPeriods[0]
  }

  return {
    system,
    mahadashas,
    current: {
      maha: currentMaha,
      antar: currentAntar ?? null,
      pratyantar: currentPratyantar,
    },
  }
}
