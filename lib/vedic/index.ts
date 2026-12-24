import type { BirthData, ChartData, DashaResult, PanchangData, YogaResult, ShadbalaResult, VargaChart, MatchResult, ComputedChart } from './types'
import { computeChart } from './astronomy'
import { computeVarga, computeAllVargas, VARGAS, vargaSign } from './chart'
import { buildDasha } from './dasha'
import { computePanchang } from './panchang'
import { detectYogas } from './yogas'
import { computeShadbala } from './shadbala'
import { computeMatch } from './matching'
import { computeJaimini } from './jaimini'
import { computeKP } from './kp'
import { computeAspects, aspectsByHouse, rashiDrishti } from './aspects'
import type { GrahaDrishti, HouseAspects } from './aspects'
import { computeAshtakavarga, ASHTAKAVARGA_PLANETS } from './ashtakavarga'
import type { AshtakavargaResult } from './ashtakavarga'

export * from './types'
export * from './constants'
export { computeChart, birthToUTC, julianDay, lahiriAyanamsa, resolveAyanamsa, normalize360 } from './astronomy'
export { computeVarga, computeAllVargas, VARGAS, vargaSign } from './chart'
export { buildDasha } from './dasha'
export { computePanchang, computeMonthPanchang, sunriseSunset } from './panchang'
export type { DayPanchang } from './panchang'
export { computeFestivals } from './festivals'
export type { Festival } from './festivals'
export { detectYogas } from './yogas'
export { computeShadbala } from './shadbala'
export { computeMatch } from './matching'
export { computeJaimini } from './jaimini'
export { computeKP } from './kp'
export { computeAspects, aspectsByHouse, rashiDrishti } from './aspects'
export type { GrahaDrishti, HouseAspects } from './aspects'
export { computeAshtakavarga, ASHTAKAVARGA_PLANETS } from './ashtakavarga'
export type { AshtakavargaResult } from './ashtakavarga'
export { MUHURTA_EVENTS, findMuhurta, checkMuhurta } from './muhurta'
export type { MuhurtaEvent, MuhurtaDay, MuhurtaOptions, LagnaWindow } from './muhurta'
export { computeVarshaphala, solarReturnMoment, sunTropicalLongitude } from './varshaphala'
export type { VarshaphalaResult, MuddaDasha } from './varshaphala'

export interface Kundali {
  chart: ComputedChart
  vargas: VargaChart[]
  dashas: {
    Vimshottari: DashaResult
    Ashtottari: DashaResult
    Yogini: DashaResult
    Chara: DashaResult
  }
  panchang: PanchangData
  yogas: YogaResult[]
  shadbala: ShadbalaResult[]
  jaimini: ReturnType<typeof computeJaimini>
  kp: ReturnType<typeof computeKP>
  aspects: GrahaDrishti[]
  aspectsByHouse: HouseAspects[]
  ashtakavarga: AshtakavargaResult
}

export function generateKundali(birth: BirthData): Kundali {
  const chart = computeChart(birth)
  return {
    chart,
    vargas: computeAllVargas(chart),
    dashas: {
      Vimshottari: buildDasha(birth, chart, 'Vimshottari'),
      Ashtottari: buildDasha(birth, chart, 'Ashtottari'),
      Yogini: buildDasha(birth, chart, 'Yogini'),
      Chara: buildDasha(birth, chart, 'Chara'),
    },
    panchang: computePanchang(birth),
    yogas: detectYogas(chart),
    shadbala: computeShadbala(chart),
    jaimini: computeJaimini(chart),
    kp: computeKP(chart),
    aspects: computeAspects(chart),
    aspectsByHouse: aspectsByHouse(chart),
    ashtakavarga: computeAshtakavarga(chart),
  }
}
