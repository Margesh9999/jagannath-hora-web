import type { ComputedChart } from './types'
import type { PlanetKey } from './constants'

export interface GrahaDrishti {
  planet: PlanetKey
  fromHouse: number
  // houses aspected, with whether it is a special (extra) aspect
  aspects: { house: number; special: boolean }[]
}

export interface HouseAspects {
  house: number
  aspecting: { planet: PlanetKey; special: boolean }[]
}

// Classical Parashari aspects: every planet aspects the 7th fully.
// Special aspects — Mars: 4th & 8th; Jupiter: 5th & 9th; Saturn: 3rd & 10th;
// Rahu/Ketu: 5th & 9th (Jupiter-like, widely followed).
const SPECIAL: Record<string, number[]> = {
  Mars: [4, 8],
  Jupiter: [5, 9],
  Saturn: [3, 10],
  Rahu: [5, 9],
  Ketu: [5, 9],
}

export function computeAspects(chart: ComputedChart): GrahaDrishti[] {
  return chart.planets.map((p) => {
    const aspects: { house: number; special: boolean }[] = []
    const push = (offset: number, special: boolean) => {
      // offset 7 => 7th from planet: (house-1+6)%12+1
      const house = ((p.house - 1 + (offset - 1)) % 12) + 1
      if (!aspects.some((a) => a.house === house)) aspects.push({ house, special })
    }
    push(7, false)
    for (const off of SPECIAL[p.key] ?? []) push(off, true)
    aspects.sort((a, b) => a.house - b.house)
    return { planet: p.key, fromHouse: p.house, aspects }
  })
}

export function aspectsByHouse(chart: ComputedChart): HouseAspects[] {
  const per = computeAspects(chart)
  const out: HouseAspects[] = Array.from({ length: 12 }, (_, i) => ({ house: i + 1, aspecting: [] }))
  for (const g of per)
    for (const a of g.aspects) out[a.house - 1].aspecting.push({ planet: g.planet, special: a.special })
  return out
}

// ---- Jaimini Rashi Drishti (sign aspects) ----
// Movable signs aspect fixed signs (except the adjacent one);
// fixed signs aspect movable signs (except the adjacent one);
// dual signs aspect the other dual signs.
const NATURE = [0, 1, 2, 0, 1, 2, 0, 1, 2, 0, 1, 2] // 0 movable, 1 fixed, 2 dual

export function rashiDrishti(sign: number): number[] {
  const n = NATURE[sign]
  const out: number[] = []
  if (n === 0) {
    // movable -> fixed, skip adjacent fixed sign
    for (let s = 0; s < 12; s++) {
      if (NATURE[s] !== 1) continue
      const d = Math.min((s - sign + 12) % 12, (sign - s + 12) % 12)
      if (d === 1) continue
      out.push(s)
    }
  } else if (n === 1) {
    // fixed -> movable, skip adjacent movable sign
    for (let s = 0; s < 12; s++) {
      if (NATURE[s] !== 0) continue
      const d = Math.min((s - sign + 12) % 12, (sign - s + 12) % 12)
      if (d === 1) continue
      out.push(s)
    }
  } else {
    // dual -> other dual signs
    for (let s = 0; s < 12; s++) if (s !== sign && NATURE[s] === 2) out.push(s)
  }
  return out.sort((a, b) => a - b)
}
