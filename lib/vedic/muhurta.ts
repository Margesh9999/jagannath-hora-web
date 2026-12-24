import type { BirthData } from './types'
import { NAKSHATRAS, SIGNS, PLANETS, type PlanetKey } from './constants'
import { computeChart } from './astronomy'
import { computePanchang } from './panchang'

export type MuhurtaEvent =
  | 'marriage' | 'grihapravesh' | 'vehicle' | 'business' | 'travel' | 'education' | 'general'

export const MUHURTA_EVENTS: { key: MuhurtaEvent; label: string; description: string }[] = [
  { key: 'marriage', label: 'Marriage', description: 'Vivaha — wedding ceremony' },
  { key: 'grihapravesh', label: 'House Warming', description: 'Griha Pravesh — entering a new home' },
  { key: 'vehicle', label: 'Vehicle Purchase', description: 'Buying a new vehicle' },
  { key: 'business', label: 'New Business', description: 'Starting a venture or signing deals' },
  { key: 'travel', label: 'Travel', description: 'Beginning an important journey' },
  { key: 'education', label: 'Education', description: 'Starting a course or Vidyarambha' },
  { key: 'general', label: 'General Auspicious', description: 'Any important undertaking' },
]

// Favorable nakshatra indexes (0-based) per event
const GOOD_NAKSHATRA: Record<MuhurtaEvent, number[]> = {
  marriage: [3, 4, 8, 11, 12, 14, 16, 17, 20, 21, 25, 26],
  grihapravesh: [3, 4, 6, 11, 12, 13, 16, 20, 21, 22, 23, 25, 26],
  vehicle: [0, 12, 13, 14, 20, 26],
  business: [0, 6, 12, 14, 20, 26],
  travel: [4, 12, 16, 21, 26],
  education: [0, 3, 6, 12, 13, 20, 21, 26],
  general: [0, 3, 4, 6, 11, 12, 13, 14, 16, 20, 21, 25, 26],
}

// Malefic yogas (avoid)
const BAD_YOGA = [0, 5, 8, 10, 12, 16, 18, 26] // Vishkambha, Atiganda, Shoola, Ganda, Vyaghata, Vyatipata, Parigha, Vaidhriti
// Rikta tithis (4th, 9th, 14th of each paksha) -> indexes 3, 8, 13, 18, 23, 28
const RIKTA = [3, 8, 13, 18, 23, 28]
// Vishti karana index in KARANA cycle — approximated by tithi arc half-index 7/30
const BENEFIC_VAARA = [0, 1, 3, 4] // Sun, Moon, Mercury, Jupiter generally favorable

export interface LagnaWindow {
  time: string // HH:MM local
  lagna: string
  score: number
  notes: string[]
}

export interface MuhurtaDay {
  date: string // YYYY-MM-DD
  score: number // 0..100
  tithi: string
  nakshatra: string
  vaara: string
  yoga: string
  reasons: string[]
  bestLagnas: LagnaWindow[]
}

export interface MuhurtaOptions {
  event: MuhurtaEvent
  startDate: string // YYYY-MM-DD
  days: number // how many days to scan (max 90)
  latitude: number
  longitude: number
  timezoneOffset: number
  place?: string
  // optional: person's Moon nakshatra index for Tara matching
  personNakshatra?: number
}

function pad(n: number) {
  return n.toString().padStart(2, '0')
}

function dignityOf(planet: PlanetKey, sign: number): 'own' | 'exalted' | 'friendly' | 'neutral' | 'enemy' | 'debilitated' {
  const info = PLANETS.find((p) => p.key === planet)!
  if (sign === info.exaltation.sign) return 'exalted'
  if (sign === info.debilitation.sign) return 'debilitated'
  if (info.ownSigns.includes(sign)) return 'own'
  const lord = SIGNS[sign].ruler
  const friends: Record<string, string[]> = {
    Sun: ['Moon', 'Mars', 'Jupiter'], Moon: ['Sun', 'Mercury'], Mars: ['Sun', 'Moon', 'Jupiter'],
    Mercury: ['Sun', 'Venus'], Jupiter: ['Sun', 'Moon', 'Mars'], Venus: ['Mercury', 'Saturn'],
    Saturn: ['Mercury', 'Venus'],
  }
  if ((friends[planet] ?? []).includes(lord)) return 'friendly'
  return 'neutral'
}

function scoreDay(pg: ReturnType<typeof computePanchang>, opts: MuhurtaOptions): { score: number; reasons: string[] } {
  const reasons: string[] = []
  let score = 50

  // Tithi
  if (RIKTA.includes(pg.tithi.index)) {
    score -= 20
    reasons.push(`Rikta tithi (${pg.tithi.name}) — avoid`)
  } else if (pg.tithi.name === 'Amavasya') {
    score -= opts.event === 'general' ? 5 : 15
    reasons.push('Amavasya — generally avoided')
  } else if (pg.tithi.name === 'Purnima') {
    score += 5
    reasons.push('Purnima — full Moon, auspicious')
  } else {
    score += 5
  }

  // Nakshatra
  if (GOOD_NAKSHATRA[opts.event].includes(pg.nakshatra.index)) {
    score += 15
    reasons.push(`${pg.nakshatra.name} favorable for ${opts.event}`)
  } else {
    score -= 8
    reasons.push(`${pg.nakshatra.name} not ideal for ${opts.event}`)
  }

  // Vaara
  if (BENEFIC_VAARA.includes(pg.vaara.index)) {
    score += 5
    reasons.push(`${pg.vaara.name} — benefic weekday`)
  } else if ((opts.event === 'marriage' || opts.event === 'grihapravesh') && (pg.vaara.index === 2 || pg.vaara.index === 6)) {
    score -= 10
    reasons.push(`${pg.vaara.name} — avoid for ${opts.event}`)
  }

  // Yoga
  if (BAD_YOGA.includes(pg.yoga.index)) {
    score -= 10
    reasons.push(`${pg.yoga.name} yoga — inauspicious`)
  } else {
    score += 5
  }

  // Tara (if person's Moon nakshatra known): tara 3/5/7 bad, 1 neutral-bad, else good
  if (opts.personNakshatra !== undefined) {
    const tara = (((pg.nakshatra.index - opts.personNakshatra) % 27) + 27) % 27 + 1
    if ([3, 5, 7].includes(tara)) {
      score -= 15
      reasons.push(`Tara ${tara} (Vipata/Pratyak/Vadha) from Janma nakshatra`)
    } else if (tara === 1) {
      score -= 5
      reasons.push('Janma tara — average')
    } else {
      score += 5
      reasons.push(`Tara ${tara} — supportive`)
    }
  }

  return { score: Math.max(0, Math.min(100, score)), reasons }
}

function lagnaWindows(date: string, opts: MuhurtaOptions): LagnaWindow[] {
  // sample every 30 min through the day, score lagna quality
  const out: LagnaWindow[] = []
  for (let h = 0; h < 24; h++) {
    for (const m of [0, 30]) {
      const birth: BirthData = {
        date, time: `${pad(h)}:${pad(m)}`,
        latitude: opts.latitude, longitude: opts.longitude,
        timezoneOffset: opts.timezoneOffset, place: opts.place,
      }
      const chart = computeChart(birth)
      const lagnaSign = chart.ascendant.sign
      const lord = SIGNS[lagnaSign].ruler
      const notes: string[] = []
      let score = 50
      const dig = dignityOf(lord, chart.byKey[lord].sign)
      if (dig === 'own' || dig === 'exalted') { score += 15; notes.push(`Lagna lord ${lord} ${dig}`) }
      else if (dig === 'debilitated') { score -= 15; notes.push(`Lagna lord ${lord} debilitated`) }
      else if (dig === 'friendly') { score += 5; notes.push(`Lagna lord ${lord} well placed`) }
      // Moon in 6/8/12 from lagna
      const moonHouse = chart.byKey.Moon.house
      if ([6, 8, 12].includes(moonHouse)) { score -= 15; notes.push(`Moon in ${moonHouse}th from lagna`) }
      // Malefics in kendra from lagna
      const kendraMalefics = chart.planets.filter(
        (p) => !['Jupiter', 'Venus', 'Mercury', 'Moon'].includes(p.key) && [1, 4, 7, 10].includes(p.house)
      )
      if (kendraMalefics.length > 0) {
        score -= 5 * kendraMalefics.length
        notes.push(`Malefic(s) in kendra: ${kendraMalefics.map((p) => p.key).join(', ')}`)
      } else {
        score += 5
        notes.push('No malefics in kendra')
      }
      out.push({ time: `${pad(h)}:${pad(m)}`, lagna: SIGNS[lagnaSign].name, score: Math.max(0, Math.min(100, score)), notes })
    }
  }
  return out.sort((a, b) => b.score - a.score).slice(0, 4)
}

export function findMuhurta(opts: MuhurtaOptions): MuhurtaDay[] {
  const n = Math.max(1, Math.min(90, Math.floor(opts.days)))
  const [y, m, d] = opts.startDate.split('-').map(Number)
  const days: MuhurtaDay[] = []
  for (let i = 0; i < n; i++) {
    const dt = new Date(Date.UTC(y, m - 1, d) + i * 86400000)
    const date = dt.toISOString().slice(0, 10)
    const birth: BirthData = {
      date, time: '06:00',
      latitude: opts.latitude, longitude: opts.longitude,
      timezoneOffset: opts.timezoneOffset, place: opts.place,
    }
    const pg = computePanchang(birth)
    const { score, reasons } = scoreDay(pg, opts)
    days.push({
      date, score,
      tithi: `${pg.tithi.name} (${pg.tithi.paksha})`,
      nakshatra: pg.nakshatra.name,
      vaara: pg.vaara.name,
      yoga: pg.yoga.name,
      reasons,
      bestLagnas: [],
    })
  }
  days.sort((a, b) => b.score - a.score)
  // compute lagna windows only for the top 5 days (expensive)
  for (const day of days.slice(0, 5)) day.bestLagnas = lagnaWindows(day.date, opts)
  return days
}

export function checkMuhurta(date: string, time: string, opts: Omit<MuhurtaOptions, 'startDate' | 'days' | 'event'> & { event?: MuhurtaEvent }): MuhurtaDay {
  const birth: BirthData = {
    date, time,
    latitude: opts.latitude, longitude: opts.longitude,
    timezoneOffset: opts.timezoneOffset, place: opts.place,
  }
  const pg = computePanchang(birth)
  const chart = computeChart(birth)
  const { score, reasons } = scoreDay(pg, { ...opts, event: opts.event ?? 'general', startDate: date, days: 1 })
  const lagnaSign = chart.ascendant.sign
  const lord = SIGNS[lagnaSign].ruler
  reasons.push(`Lagna ${SIGNS[lagnaSign].name}, lord ${lord} (${dignityOf(lord, chart.byKey[lord].sign)})`)
  const moonHouse = chart.byKey.Moon.house
  if ([6, 8, 12].includes(moonHouse)) reasons.push(`Moon in ${moonHouse}th from lagna — avoid`)
  return {
    date: `${date} ${time}`, score,
    tithi: `${pg.tithi.name} (${pg.tithi.paksha})`,
    nakshatra: pg.nakshatra.name, vaara: pg.vaara.name, yoga: pg.yoga.name,
    reasons,
    bestLagnas: lagnaWindows(date, { ...opts, event: opts.event ?? 'general', startDate: date, days: 1 }),
  }
}
