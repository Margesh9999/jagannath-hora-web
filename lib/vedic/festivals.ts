import type { BirthData } from './types'
import { computeChart } from './astronomy'

export interface Festival {
  name: string
  date: string // YYYY-MM-DD
  description: string
}

interface DayInfo {
  date: string
  tithiIndex: number
  sunSign: number
}

// tithi indexes: 0 Pratipada(S)..14 Purnima, 15 Pratipada(K)..28 Chaturdashi(K), 29 Amavasya
const RULES: { name: string; tithi: number; sunSigns: number[]; description: string }[] = [
  { name: 'Vasant Panchami', tithi: 4, sunSigns: [9], description: 'Saraswati Puja — goddess of learning' },
  { name: 'Maha Shivaratri', tithi: 28, sunSigns: [9, 10], description: 'Great night of Lord Shiva' },
  { name: 'Holi', tithi: 14, sunSigns: [10, 11], description: 'Festival of colors (Phalguna Purnima)' },
  { name: 'Ram Navami', tithi: 8, sunSigns: [11, 0], description: 'Birth of Lord Rama' },
  { name: 'Raksha Bandhan', tithi: 14, sunSigns: [3], description: 'Bond of siblings (Shravana Purnima)' },
  { name: 'Krishna Janmashtami', tithi: 22, sunSigns: [4], description: 'Birth of Lord Krishna' },
  { name: 'Ganesh Chaturthi', tithi: 3, sunSigns: [4, 5], description: 'Birth of Lord Ganesha' },
  { name: 'Navratri Begins', tithi: 0, sunSigns: [5], description: 'Nine nights of Goddess Durga' },
  { name: 'Dussehra (Vijaya Dashami)', tithi: 9, sunSigns: [5, 6], description: 'Victory of good over evil' },
  { name: 'Diwali (Lakshmi Puja)', tithi: 29, sunSigns: [6], description: 'Festival of lights (Kartika Amavasya)' },
]

export function computeFestivals(
  year: number,
  latitude: number, longitude: number, timezoneOffset: number, place?: string
): Festival[] {
  // scan every day at local noon
  const days: DayInfo[] = []
  const p = (n: number) => n.toString().padStart(2, '0')
  const start = Date.UTC(year, 0, 1)
  const end = Date.UTC(year + 1, 0, 1)
  for (let t = start; t < end; t += 86400000) {
    const dt = new Date(t)
    const date = `${dt.getUTCFullYear()}-${p(dt.getUTCMonth() + 1)}-${p(dt.getUTCDate())}`
    const birth: BirthData = { date, time: '12:00', latitude, longitude, timezoneOffset, place }
    const chart = computeChart(birth)
    const sun = chart.byKey.Sun.longitude
    const moon = chart.byKey.Moon.longitude
    days.push({ date, tithiIndex: Math.floor(((moon - sun + 360) % 360) / 12), sunSign: Math.floor(sun / 30) % 12 })
  }

  const out: Festival[] = []
  // Makar Sankranti: first day Sun enters Capricorn (sign 9)
  for (let i = 1; i < days.length; i++) {
    if (days[i - 1].sunSign === 8 && days[i].sunSign === 9) {
      out.push({ name: 'Makar Sankranti', date: days[i].date, description: 'Sun enters Capricorn — harvest festival' })
      break
    }
  }
  for (const rule of RULES) {
    const hit = days.find((d) => d.tithiIndex === rule.tithi && rule.sunSigns.includes(d.sunSign))
    if (hit) out.push({ name: rule.name, date: hit.date, description: rule.description })
  }
  return out.sort((a, b) => (a.date < b.date ? -1 : 1))
}
