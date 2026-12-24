import type { ComputedChart } from './types'
import type { PlanetKey } from './constants'

export interface AshtakavargaResult {
  // BAV: planet -> bindus per sign 0..11 (includes Lagna row, unreduced)
  bav: Record<PlanetKey, number[]>
  // per-planet fixed totals (Sun 48, Moon 49, Mars 39, Mercury 54, Jupiter 56, Venus 52, Saturn 39)
  bavTotals: Record<PlanetKey, number>
  // SAV: sum over the 7 planets per sign (Rahu/Ketu excluded). Grand total is always 337.
  sav: number[]
  savTotal: number
}

type RefKey = PlanetKey | 'Lagna'

// Bhinnashtakavarga bindu tables per BPHS (houses counted 1..12 from the reference point).
// Keys are the 7 classical planets + Lagna (Rahu/Ketu excluded classically).
const TABLES: Record<string, Record<string, number[]>> = {
  Sun: {
    Sun: [1, 2, 4, 7, 8, 9, 10, 11],
    Moon: [3, 6, 10, 11],
    Mars: [1, 2, 4, 7, 8, 9, 10, 11],
    Mercury: [3, 5, 6, 9, 10, 11, 12],
    Jupiter: [5, 6, 9, 11],
    Venus: [6, 7, 12],
    Saturn: [1, 2, 4, 7, 8, 9, 10, 11],
    Lagna: [3, 4, 6, 10, 11, 12],
  },
  Moon: {
    Sun: [3, 6, 7, 8, 10, 11],
    Moon: [1, 3, 6, 7, 10, 11],
    Mars: [2, 3, 5, 6, 9, 10, 11],
    Mercury: [1, 3, 4, 5, 7, 8, 10, 11],
    Jupiter: [1, 4, 7, 8, 10, 11, 12],
    Venus: [3, 4, 5, 7, 9, 10, 11],
    Saturn: [3, 5, 6, 11],
    Lagna: [3, 6, 10, 11],
  },
  Mars: {
    Sun: [3, 5, 6, 10, 11],
    Moon: [3, 6, 11],
    Mars: [1, 2, 4, 7, 8, 10, 11],
    Mercury: [3, 5, 6, 11],
    Jupiter: [6, 10, 11, 12],
    Venus: [6, 8, 11, 12],
    Saturn: [1, 4, 7, 8, 9, 10, 11],
    Lagna: [1, 3, 6, 10, 11],
  },
  Mercury: {
    Sun: [5, 6, 9, 11, 12],
    Moon: [2, 4, 6, 8, 10, 11],
    Mars: [1, 2, 4, 7, 8, 9, 10, 11],
    Mercury: [1, 3, 5, 6, 9, 10, 11, 12],
    Jupiter: [6, 8, 11, 12],
    Venus: [1, 2, 3, 4, 5, 8, 9, 11],
    Saturn: [1, 2, 4, 7, 8, 9, 10, 11],
    Lagna: [1, 2, 4, 6, 8, 10, 11],
  },
  Jupiter: {
    Sun: [1, 2, 3, 4, 7, 8, 9, 10, 11],
    Moon: [2, 5, 7, 9, 11],
    Mars: [1, 2, 4, 7, 8, 10, 11],
    Mercury: [1, 2, 4, 5, 6, 9, 10, 11],
    Jupiter: [1, 2, 3, 4, 7, 8, 10, 11],
    Venus: [2, 5, 6, 9, 10, 11],
    Saturn: [3, 5, 6, 12],
    Lagna: [1, 2, 4, 5, 6, 7, 9, 10, 11],
  },
  Venus: {
    Sun: [8, 11, 12],
    Moon: [1, 2, 3, 4, 5, 8, 9, 11, 12],
    Mars: [3, 4, 6, 8, 9, 11, 12],
    Mercury: [3, 5, 6, 9, 11],
    Jupiter: [5, 8, 9, 10, 11],
    Venus: [1, 2, 3, 4, 5, 8, 9, 10, 11],
    Saturn: [3, 4, 5, 8, 9, 10, 11],
    Lagna: [1, 2, 3, 4, 5, 8, 9],
  },
  Saturn: {
    Sun: [1, 2, 4, 7, 8, 10, 11],
    Moon: [3, 6, 11],
    Mars: [3, 5, 6, 10, 11, 12],
    Mercury: [6, 8, 9, 10, 11, 12],
    Jupiter: [5, 6, 11, 12],
    Venus: [6, 11, 12],
    Saturn: [3, 5, 6, 11],
    Lagna: [1, 3, 4, 6, 10, 11],
  },
}

export const ASHTAKAVARGA_PLANETS: PlanetKey[] = ['Sun', 'Moon', 'Mars', 'Mercury', 'Jupiter', 'Venus', 'Saturn']

export function computeAshtakavarga(chart: ComputedChart): AshtakavargaResult {
  const refSign = (ref: RefKey): number =>
    ref === 'Lagna' ? chart.ascendant.sign : chart.byKey[ref as PlanetKey].sign

  const bav = {} as Record<PlanetKey, number[]>
  const bavTotals = {} as Record<PlanetKey, number>

  for (const planet of ASHTAKAVARGA_PLANETS) {
    const table = TABLES[planet]
    const perSign: number[] = Array(12).fill(0)
    for (let s = 0; s < 12; s++) {
      let bindus = 0
      const refs: RefKey[] = [...ASHTAKAVARGA_PLANETS, 'Lagna']
      for (const ref of refs) {
        const house = ((s - refSign(ref) + 12) % 12) + 1
        if (table[ref].includes(house)) bindus++
      }
      perSign[s] = bindus
    }
    bav[planet] = perSign
    bavTotals[planet] = perSign.reduce((a, b) => a + b, 0)
  }

  const sav = Array.from({ length: 12 }, (_, s) =>
    ASHTAKAVARGA_PLANETS.reduce((sum, p) => sum + bav[p][s], 0)
  )
  return { bav, bavTotals, sav, savTotal: sav.reduce((a, b) => a + b, 0) }
}
