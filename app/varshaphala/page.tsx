'use client'

import { useMemo, useState } from 'react'
import { useApp } from '@/lib/providers'
import BirthChartForm from '@/components/BirthChartForm'
import ChartRenderer from '@/components/ChartRenderer'
import { computeVarshaphala, detectYogas, SIGNS, PLANETS } from '@/lib/vedic'

const GLYPH: Record<string, string> = { Sun: '☉', Moon: '☽', Mars: '♂', Mercury: '☿', Jupiter: '♃', Venus: '♀', Saturn: '♄', Rahu: '☊', Ketu: '☋' }

function dignity(planet: string, sign: number): string {
  const info = PLANETS.find((p) => p.key === planet)!
  if (sign === info.exaltation.sign) return 'Exalted'
  if (sign === info.debilitation.sign) return 'Debilitated'
  if (info.ownSigns.includes(sign)) return 'Own'
  return '—'
}

export default function VarshaphalaPage() {
  const { birth } = useApp()
  const thisYear = new Date().getFullYear()
  const [year, setYear] = useState(thisYear)
  const [go, setGo] = useState(0)

  const result = useMemo(() => {
    if (!birth || go === 0) return null
    try {
      return computeVarshaphala(birth, year)
    } catch {
      return null
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [birth, year, go])

  const yogas = useMemo(() => (result ? detectYogas(result.chart) : []), [result])

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-3xl font-bold text-vedic-dark">🎂 Varshaphala (Annual Chart)</h1>
        <p className="text-vedic-gray">Tajika solar-return chart for the selected year — Muntha, Varshesh and Mudda dasha.</p>
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
        <div className="space-y-6">
          <BirthChartForm />
          <div className="vedic-card p-5 space-y-4">
            <h2 className="text-xl font-bold text-vedic-dark">Select Year</h2>
            <input type="number" className="form-input" value={year}
              min={1900} max={2100} onChange={(e) => setYear(parseInt(e.target.value) || thisYear)} />
            <button onClick={() => setGo((g) => g + 1)} disabled={!birth} className="vedic-btn vedic-btn-primary w-full disabled:opacity-60">
              🎂 Cast Annual Chart
            </button>
          </div>
        </div>

        <div className="lg:col-span-2 space-y-6">
          {!result && (
            <div className="vedic-card p-12 text-center text-vedic-gray">
              Enter birth details and choose a year to cast the Varshaphala (solar return) chart.
            </div>
          )}
          {result && (
            <>
              <div className="grid grid-cols-2 md:grid-cols-4 gap-3">
                {[
                  { l: 'Solar Return', v: result.returnLocal },
                  { l: 'Age Turning', v: String(result.age) },
                  { l: 'Muntha', v: `${result.munthaSignName} (H${result.munthaHouse})` },
                  { l: 'Varshesh (Year Lord)', v: result.varshesh },
                  { l: 'Muntha Lord', v: result.munthaLord },
                  { l: 'Varsha Lagna', v: `${result.chart.ascendant.signName} ${result.chart.ascendant.degreeInSign.toFixed(1)}°` },
                  { l: 'Varsha Lagna Lord', v: result.lagnaLord },
                  { l: 'Year Length', v: `${result.mudda.yearLengthDays.toFixed(1)} days` },
                ].map((x) => (
                  <div key={x.l} className="vedic-card p-3 text-center">
                    <div className="text-xs text-vedic-gray">{x.l}</div>
                    <div className="font-bold text-vedic-dark text-sm mt-1">{x.v}</div>
                  </div>
                ))}
              </div>

              <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
                <div className="vedic-card p-4">
                  <h3 className="font-bold text-vedic-dark mb-2">Varsha Lagna Chart</h3>
                  <ChartRenderer chart={result.chart} />
                </div>
                <div className="vedic-card p-4">
                  <h3 className="font-bold text-vedic-dark mb-2">Mudda Dasha (annual)</h3>
                  <p className="text-sm text-vedic-gray mb-2">
                    Now: <b>{result.mudda.current.maha.planet}</b>
                    {result.mudda.current.antar ? <> / {result.mudda.current.antar.planet}</> : null}
                  </p>
                  <ul className="space-y-1 text-sm max-h-80 overflow-y-auto">
                    {result.mudda.mahadashas.map((m) => (
                      <li key={m.planet + m.startDate}
                        className={`flex justify-between border-b border-saffron-50 py-1 ${m.planet === result.mudda.current.maha.planet ? 'font-bold text-saffron-700' : ''}`}>
                        <span>{GLYPH[m.planet]} {m.planet}</span>
                        <span className="text-vedic-gray">{m.startDate} → {m.endDate}</span>
                      </li>
                    ))}
                  </ul>
                </div>
              </div>

              <div className="vedic-card p-4">
                <h3 className="font-bold text-vedic-dark mb-2">Planetary Dignities in Annual Chart</h3>
                <div className="overflow-x-auto">
                  <table className="w-full text-sm">
                    <thead><tr className="text-vedic-gray border-b border-saffron-100"><th className="text-left py-1">Planet</th><th className="text-left">Sign</th><th className="text-left">House</th><th className="text-left">Dignity</th></tr></thead>
                    <tbody>
                      {result.chart.planets.filter((p) => !p.isNode).map((p) => (
                        <tr key={p.key} className="border-b border-saffron-50">
                          <td className="py-1 font-semibold">{GLYPH[p.key]} {p.name}</td>
                          <td>{p.signName}</td>
                          <td>{p.house}</td>
                          <td>{dignity(p.key, p.sign)}</td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              </div>

              <div className="vedic-card p-4">
                <h3 className="font-bold text-vedic-dark mb-3">Yogas in Annual Chart</h3>
                <div className="grid grid-cols-1 md:grid-cols-2 gap-2">
                  {yogas.filter((y) => y.present).map((y) => (
                    <div key={y.name} className="p-2 rounded-lg bg-mint-50 border border-mint-200 text-sm">
                      <span className="font-semibold">✓ {y.name}</span>
                      <p className="text-xs text-vedic-gray">{y.description}</p>
                    </div>
                  ))}
                  {yogas.filter((y) => y.present).length === 0 && (
                    <p className="text-sm text-vedic-gray">No major yogas active in this annual chart.</p>
                  )}
                </div>
              </div>
            </>
          )}
        </div>
      </div>
    </div>
  )
}
