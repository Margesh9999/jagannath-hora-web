import type { BirthData, PanchangData, ComputedChart } from './types'
import { NAKSHATRAS } from './constants'
import { birthToUTC, computeChart } from './astronomy'
import * as Astronomy from 'astronomy-engine'

const TITHI_NAMES = [
  'Pratipada', 'Dwitiya', 'Tritiya', 'Chaturthi', 'Panchami', 'Shashthi',
  'Saptami', 'Ashtami', 'Navami', 'Dashami', 'Ekadashi', 'Dwadashi',
  'Trayodashi', 'Chaturdashi', 'Purnima', 'Pratipada', 'Dwitiya', 'Tritiya',
  'Chaturthi', 'Panchami', 'Shashthi', 'Saptami', 'Ashtami', 'Navami',
  'Dashami', 'Ekadashi', 'Dwadashi', 'Trayodashi', 'Chaturdashi', 'Amavasya',
]

const YOGA_NAMES = [
  'Vishkambha', 'Priti', 'Ayushman', 'Saubhagya', 'Shobhana', 'Atiganda',
  'Sukarma', 'Dhriti', 'Shoola', 'Ganda', 'Vriddhi', 'Dhruva', 'Vyaghata',
  'Harshana', 'Vajra', 'Siddhi', 'Vyatipata', 'Variyan', 'Parigha', 'Shiva',
  'Siddha', 'Sadhya', 'Shubha', 'Shukla', 'Brahma', 'Indra', 'Vaidhriti',
]

const KARANA_NAMES = [
  'Bava', 'Balava', 'Kaulava', 'Taitila', 'Gara', 'Vanija', 'Vishti',
  'Shakuni', 'Chatushpada', 'Naga', 'Kimstughna',
]

const VAARA_NAMES = ['Sunday', 'Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday']

function fmtTime(d: Date): string {
  return d.toTimeString().slice(0, 5)
}

// Sunrise/sunset via the NOAA solar algorithm (accurate to ~1 min).
// Returns local "HH:MM" strings. dateStr YYYY-MM-DD is the LOCAL date.
export function sunriseSunset(
  dateStr: string, latitude: number, longitude: number, timezoneOffset: number
): { sunrise: string; sunset: string } {
  const [y, m, d] = dateStr.split('-').map(Number)
  const N = Math.floor((Date.UTC(y, m - 1, d) - Date.UTC(y, 0, 0)) / 86400000) // day of year
  const lngHour = longitude / 15
  const calc = (isRise: boolean) => {
    const t = N + ((isRise ? 6 : 18) - lngHour) / 24
    const M = 0.9856 * t - 3.289
    const RAD = Math.PI / 180
    let L = M + 1.916 * Math.sin(M * RAD) + 0.02 * Math.sin(2 * M * RAD) + 282.634
    L = ((L % 360) + 360) % 360
    let RA = Math.atan(0.91764 * Math.tan(L * RAD)) / RAD
    RA = ((RA % 360) + 360) % 360
    RA += Math.floor(L / 90) * 90 - Math.floor(RA / 90) * 90
    RA /= 15
    const sinDec = 0.39782 * Math.sin(L * RAD)
    const cosDec = Math.cos(Math.asin(sinDec))
    const cosH = (Math.cos(90.833 * RAD) - sinDec * Math.sin(latitude * RAD)) / (cosDec * Math.cos(latitude * RAD))
    const clamped = Math.max(-1, Math.min(1, cosH))
    const H = isRise ? 360 - (Math.acos(clamped) / RAD) : Math.acos(clamped) / RAD
    const Hh = H / 15
    const T = Hh + RA - 0.06571 * t - 6.622
    let UT = T - lngHour
    UT = ((UT % 24) + 24) % 24
    const localH = UT + timezoneOffset
    const norm = ((localH % 24) + 24) % 24
    const hh = Math.floor(norm)
    const mm = Math.floor((norm - hh) * 60)
    return `${hh.toString().padStart(2, '0')}:${mm.toString().padStart(2, '0')}`
  }
  return { sunrise: calc(true), sunset: calc(false) }
}

export function computePanchang(birth: BirthData): PanchangData {
  const chart = computeChart(birth)
  const utc = birthToUTC(birth)
  const sunLong = chart.byKey.Sun.longitude
  const moonLong = chart.byKey.Moon.longitude

  // Tithi
  const tithiArc = (moonLong - sunLong + 360) % 360
  const tithiIndex = Math.floor(tithiArc / 12)
  const paksha: 'Shukla' | 'Krishna' = tithiIndex < 15 ? 'Shukla' : 'Krishna'
  const tithiName = TITHI_NAMES[tithiIndex]

  // Nakshatra
  const nakIdx = chart.byKey.Moon.nakshatra

  // Yoga
  const yogaIdx = Math.floor((((sunLong + moonLong) % 360) / (360 / 27))) % 27

  // Karana
  const karanaIdx = Math.floor(tithiArc / 6) % 11

  // Vaara (weekday of the local date)
  const localDate = new Date(utc.getTime() + birth.timezoneOffset * 3600 * 1000)
  const vaaraIdx = localDate.getUTCDay()

  // Sunrise / sunset (NOAA solar algorithm, local time)
  const { sunrise, sunset } = sunriseSunset(birth.date, birth.latitude, birth.longitude, birth.timezoneOffset)

  return {
    date: birth.date,
    place: birth.place ?? '',
    sunrise,
    sunset,
    tithi: { index: tithiIndex, name: tithiName, paksha },
    nakshatra: { index: nakIdx, name: NAKSHATRAS[nakIdx].name, ruler: NAKSHATRAS[nakIdx].ruler },
    yoga: { index: yogaIdx, name: YOGA_NAMES[yogaIdx] },
    karana: { index: karanaIdx, name: KARANA_NAMES[karanaIdx] },
    vaara: { index: vaaraIdx, name: VAARA_NAMES[vaaraIdx] },
    sunRashi: chart.byKey.Sun.signName,
    moonRashi: chart.byKey.Moon.signName,
  }
}

export interface DayPanchang {
  date: string // YYYY-MM-DD
  tithi: string
  tithiIndex: number
  nakshatra: string
  vaara: string
  paksha: 'Shukla' | 'Krishna'
}

// Panchang for every day of a month (computed at local noon)
export function computeMonthPanchang(
  year: number, month: number, // month 1..12
  latitude: number, longitude: number, timezoneOffset: number, place?: string
): DayPanchang[] {
  const out: DayPanchang[] = []
  const daysInMonth = new Date(Date.UTC(year, month, 0)).getUTCDate()
  const p = (n: number) => n.toString().padStart(2, '0')
  for (let d = 1; d <= daysInMonth; d++) {
    const date = `${year}-${p(month)}-${p(d)}`
    const birth: BirthData = { date, time: '12:00', latitude, longitude, timezoneOffset, place }
    const pg = computePanchang(birth)
    out.push({
      date,
      tithi: pg.tithi.name,
      tithiIndex: pg.tithi.index,
      nakshatra: pg.nakshatra.name,
      vaara: pg.vaara.name,
      paksha: pg.tithi.paksha,
    })
  }
  return out
}
