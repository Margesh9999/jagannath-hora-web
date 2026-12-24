'use client'

import { useState } from 'react'
import { useApp } from '@/lib/providers'
import BirthChartForm from '@/components/BirthChartForm'
import PanchangWidget from '@/components/PanchangWidget'
import { CITIES } from '@/lib/cities'
import { computeMonthPanchang, computeFestivals, type DayPanchang, type Festival } from '@/lib/vedic'

const MONTHS = ['January', 'February', 'March', 'April', 'May', 'June', 'July', 'August', 'September', 'October', 'November', 'December']

export default function PanchangPage() {
  const { kundali, birth } = useApp()
  const now = new Date()
  const [tab, setTab] = useState<'daily' | 'monthly' | 'festivals'>('daily')
  const [year, setYear] = useState(now.getFullYear())
  const [month, setMonth] = useState(now.getMonth() + 1)
  const [city, setCity] = useState(birth?.place ?? 'New Delhi')
  const [days, setDays] = useState<DayPanchang[] | null>(null)
  const [festivals, setFestivals] = useState<Festival[] | null>(null)
  const [loading, setLoading] = useState(false)

  const place = CITIES.find((c) => c.name === city) ?? CITIES[0]

  const loadMonth = () => {
    setLoading(true)
    setTimeout(() => {
      try {
        setDays(computeMonthPanchang(year, month, place.latitude, place.longitude, place.tz, place.name))
      } finally {
        setLoading(false)
      }
    }, 20)
  }

  const loadFestivals = () => {
    setLoading(true)
    setTimeout(() => {
      try {
        setFestivals(computeFestivals(year, place.latitude, place.longitude, place.tz, place.name))
      } finally {
        setLoading(false)
      }
    }, 20)
  }

  // calendar grid: leading blanks for weekday of the 1st
  const blanks = days ? new Date(Date.UTC(year, month - 1, 1)).getUTCDay() : 0

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-3xl font-bold text-vedic-dark">📅 Panchang</h1>
        <p className="text-vedic-gray">Daily panchang, monthly calendar and Hindu festival dates.</p>
      </div>

      <div className="flex gap-2">
        {([['daily', '📿 Daily'], ['monthly', '🗓️ Monthly'], ['festivals', '🪔 Festivals']] as const).map(([k, label]) => (
          <button key={k} onClick={() => setTab(k)}
            className={`px-4 py-2 rounded-lg text-sm font-medium ${tab === k ? 'bg-saffron-600 text-white' : 'bg-saffron-50 text-vedic-dark hover:bg-saffron-100'}`}>
            {label}
          </button>
        ))}
      </div>

      {tab === 'daily' && (
        <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
          <div className="lg:col-span-1"><BirthChartForm /></div>
          <div className="lg:col-span-2">
            {kundali ? <PanchangWidget kundali={kundali} /> : (
              <div className="vedic-card p-12 text-center text-vedic-gray">
                Enter birth details to view the panchang for that moment.
              </div>
            )}
          </div>
        </div>
      )}

      {tab === 'monthly' && (
        <div className="space-y-4">
          <div className="vedic-card p-4 flex flex-wrap items-end gap-3">
            <div>
              <label className="form-label">Year</label>
              <input type="number" className="form-input w-28" value={year} onChange={(e) => setYear(parseInt(e.target.value) || now.getFullYear())} />
            </div>
            <div>
              <label className="form-label">Month</label>
              <select className="form-input" value={month} onChange={(e) => setMonth(parseInt(e.target.value))}>
                {MONTHS.map((m, i) => <option key={m} value={i + 1}>{m}</option>)}
              </select>
            </div>
            <div>
              <label className="form-label">Place</label>
              <select className="form-input" value={city} onChange={(e) => setCity(e.target.value)}>
                {CITIES.map((c) => <option key={c.name} value={c.name}>{c.name}</option>)}
              </select>
            </div>
            <button onClick={loadMonth} disabled={loading} className="vedic-btn vedic-btn-primary disabled:opacity-60">
              {loading ? '⏳ Loading…' : '📅 Show Calendar'}
            </button>
          </div>
          {days && (
            <div className="vedic-card p-4">
              <h3 className="font-bold text-vedic-dark mb-3">{MONTHS[month - 1]} {year} — {place.name}</h3>
              <div className="grid grid-cols-7 gap-1 text-center text-xs font-semibold text-vedic-gray mb-1">
                {['Su', 'Mo', 'Tu', 'We', 'Th', 'Fr', 'Sa'].map((d) => <div key={d}>{d}</div>)}
              </div>
              <div className="grid grid-cols-7 gap-1">
                {Array.from({ length: blanks }).map((_, i) => <div key={`b${i}`} />)}
                {days.map((d) => (
                  <div key={d.date} title={`${d.tithi} (${d.paksha}) · ${d.nakshatra} · ${d.vaara}`}
                    className={`p-1.5 rounded-lg border text-center ${d.tithi === 'Purnima' || d.tithi === 'Amavasya' ? 'bg-turmeric-50 border-turmeric-300' : 'bg-white border-saffron-100'}`}>
                    <div className="font-bold text-sm text-vedic-dark">{parseInt(d.date.slice(8, 10), 10)}</div>
                    <div className="text-[10px] text-vedic-gray leading-tight truncate">{d.tithi}</div>
                    <div className="text-[10px] text-lotus-500 leading-tight truncate">{d.nakshatra}</div>
                  </div>
                ))}
              </div>
            </div>
          )}
        </div>
      )}

      {tab === 'festivals' && (
        <div className="space-y-4">
          <div className="vedic-card p-4 flex flex-wrap items-end gap-3">
            <div>
              <label className="form-label">Year</label>
              <input type="number" className="form-input w-28" value={year} onChange={(e) => setYear(parseInt(e.target.value) || now.getFullYear())} />
            </div>
            <div>
              <label className="form-label">Place</label>
              <select className="form-input" value={city} onChange={(e) => setCity(e.target.value)}>
                {CITIES.map((c) => <option key={c.name} value={c.name}>{c.name}</option>)}
              </select>
            </div>
            <button onClick={loadFestivals} disabled={loading} className="vedic-btn vedic-btn-primary disabled:opacity-60">
              {loading ? '⏳ Calculating…' : '🪔 Festival Dates'}
            </button>
          </div>
          {festivals && (
            <div className="vedic-card p-4">
              <h3 className="font-bold text-vedic-dark mb-3">Hindu Festivals {year}</h3>
              <ul className="divide-y divide-saffron-50">
                {festivals.map((f) => (
                  <li key={f.name} className="py-2 flex items-start justify-between gap-3">
                    <div>
                      <span className="font-semibold text-vedic-dark">🪔 {f.name}</span>
                      <p className="text-xs text-vedic-gray">{f.description}</p>
                    </div>
                    <span className="text-sm font-medium text-saffron-700 whitespace-nowrap">{f.date}</span>
                  </li>
                ))}
              </ul>
            </div>
          )}
        </div>
      )}
    </div>
  )
}
