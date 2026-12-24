// 🪐 Smoke test — validates the Vedic engine against known-good values.
// Run: npm test   (tsx scripts/smoke.ts)
import {
  computeChart, generateKundali, lahiriAyanamsa, julianDay, birthToUTC,
  resolveAyanamsa, sunriseSunset, computeFestivals, findMuhurta,
  computeVarshaphala, computeAshtakavarga, type BirthData,
} from '../lib/vedic'

let failures = 0
function check(name: string, cond: boolean, detail = '') {
  if (cond) console.log(`  ✓ ${name}`)
  else {
    failures++
    console.error(`  ✗ ${name} ${detail}`)
  }
}

const DELHI: BirthData = {
  date: '1990-07-15', time: '14:30',
  latitude: 28.6139, longitude: 77.209, timezoneOffset: 5.5, place: 'New Delhi',
}

console.log('🪐 Jagannath Hora Web — engine smoke test')

// Ayanamsa
const jd = julianDay(birthToUTC(DELHI))
const ayan = lahiriAyanamsa(jd)
check('Lahiri ayanamsa ≈ 23.7179', Math.abs(ayan - 23.7179) < 0.02, `got ${ayan}`)
check('KP ayanamsa = Lahiri − 6′',
  Math.abs(resolveAyanamsa(jd, { ...DELHI, ayanamsaMode: 'kp' }) - (ayan - 0.1)) < 1e-9)

// Birth chart
const chart = computeChart(DELHI)
check('Sun in Gemini', chart.byKey.Sun.signName === 'Gemini', chart.byKey.Sun.signName)
check('Moon in Pisces', chart.byKey.Moon.signName === 'Pisces', chart.byKey.Moon.signName)
check('Ascendant Leo', chart.ascendant.signName === 'Leo', chart.ascendant.signName)

// Kundali aggregates
const k = generateKundali(DELHI)
check('16 vargas', k.vargas.length === 16, `${k.vargas.length}`)
check('9 Vimshottari mahadashas', k.dashas.Vimshottari.mahadashas.length === 9)
check('12 Chara mahadashas', k.dashas.Chara.mahadashas.length === 12)
check('9 yogas evaluated', k.yogas.length === 9)
check('9 graha-drishti rows', k.aspects.length === 9)
check('9 shadbala rows', k.shadbala.length === 9)
check('8 jaimini karakas', k.jaimini.karakas.length === 8)

// Ashtakavarga invariants (BPHS fixed totals)
const av = computeAshtakavarga(chart)
check('SAV total = 337', av.savTotal === 337, `${av.savTotal}`)
const expected: Record<string, number> = { Sun: 48, Moon: 49, Mars: 39, Mercury: 54, Jupiter: 56, Venus: 52, Saturn: 39 }
for (const [p, total] of Object.entries(expected))
  check(`BAV ${p} = ${total}`, av.bavTotals[p as keyof typeof av.bavTotals] === total)

// Sunrise / festivals / muhurta / varshaphala
const { sunrise, sunset } = sunriseSunset('1990-07-15', 28.6139, 77.209, 5.5)
check('sunrise HH:MM before sunset', /^\d{2}:\d{2}$/.test(sunrise) && sunrise < sunset, `${sunrise}/${sunset}`)
const fest = computeFestivals(2026, 28.6139, 77.209, 5.5)
check('Diwali 2026 found', fest.some((f) => f.name.includes('Diwali')), JSON.stringify(fest.map((f) => f.name)))
const muh = findMuhurta({ event: 'marriage', startDate: '2026-10-01', days: 7, latitude: 28.6139, longitude: 77.209, timezoneOffset: 5.5 })
check('muhurta 7 days sorted', muh.length === 7 && muh.every((d, i, a) => i === 0 || a[i - 1].score >= d.score))
const v = computeVarshaphala(DELHI, 2026)
const retDay = parseInt(v.returnLocal.slice(8, 10), 10)
check('solar return near birthday', Math.abs(retDay - 15) <= 3, v.returnLocal)

if (failures > 0) {
  console.error(`\n❌ ${failures} check(s) failed`)
  process.exit(1)
}
console.log('\n✅ All engine checks passed')
