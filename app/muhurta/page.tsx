'use client'

import { useMemo, useState } from 'react'
import { useApp } from '@/lib/providers'
import BirthChartForm from '@/components/BirthChartForm'
import { CITIES } from '@/lib/cities'
import { MUHURTA_EVENTS, findMuhurta, checkMuhurta, type MuhurtaEvent, type MuhurtaDay } from '@/lib/vedic/muhurta'

function ScoreBar({ score }: { score: number }) {
  const color = score >= 70 ? 'bg-mint-500' : score >= 50 ? 'bg-turmeric-400' : 'bg-red-400'
  return (
    <div className="flex items-center gap-2">
      <div className="flex-1 h-3 bg-saffron-50 rounded-full overflow-hidden">
        <div className={`h-full ${color}`} style={{ width: `${score}%` }} />
      </div>
      <span className="w-10 text-right text-sm font-bold text-vedic-dark">{score}</span>
    </div>
  )
}

function DayCard({ day, rank }: { day: MuhurtaDay; rank: number }) {
  const [open, setOpen] = useState(rank === 0)
  return (
    <div className={`vedic-card p-4 ${rank === 0 ? 'ring-2 ring-mint-400' : ''}`}>
      <button onClick={() => setOpen((o) => !o)} className="w-full text-left">
        <div className="flex items-center justify-between gap-3">
          <div>
            <span className="font-bold text-vedic-dark">{rank === 0 ? '🏆 ' : ''}{day.date}</span>
            <span className="text-sm text-vedic-gray ml-2">{day.vaara} · {day.tithi} · {day.nakshatra} · {day.yoga}</span>
          </div>
          <span className="text-vedic-gray text-sm">{open ? '▲' : '▼'}</span>
        </div>
        <div className="mt-2"><ScoreBar score={day.score} /></div>
      </button>
      {open && (
        <div className="mt-3 space-y-2 text-sm">
          <ul className="list-disc ml-5 text-vedic-gray">
            {day.reasons.map((r, i) => <li key={i}>{r}</li>)}
          </ul>
          {day.bestLagnas.length > 0 && (
            <div>
              <p className="font-semibold text-vedic-dark mb-1">Best lagna windows (local time):</p>
              <div className="grid grid-cols-2 md:grid-cols-4 gap-2">
                {day.bestLagnas.map((w) => (
                  <div key={w.time} className="p-2 rounded-lg bg-saffron-50 border border-saffron-100" title={w.notes.join('; ')}>
                    <div className="font-bold">{w.time}</div>
                    <div className="text-vedic-gray">{w.lagna} · {w.score}</div>
                  </div>
                ))}
              </div>
            </div>
          )}
        </div>
      )}
    </div>
  )
}

export default function MuhurtaPage() {
  const { kundali, birth } = useApp()
  const today = useMemo(() => new Date().toISOString().slice(0, 10), [])
  const [event, setEvent] = useState<MuhurtaEvent>('marriage')
  const [startDate, setStartDate] = useState(today)
  const [days, setDays] = useState(30)
  const [city, setCity] = useState(birth?.place ?? 'New Delhi')
  const [useTara, setUseTara] = useState(true)
  const [results, setResults] = useState<MuhurtaDay[] | null>(null)
  const [searching, setSearching] = useState(false)
  const [checkDate, setCheckDate] = useState(today)
  const [checkTime, setCheckTime] = useState('10:00')
  const [checked, setChecked] = useState<MuhurtaDay | null>(null)

  const place = CITIES.find((c) => c.name === city) ?? CITIES[0]

  const search = () => {
    setSearching(true)
    setTimeout(() => {
      try {
        const res = findMuhurta({
          event, startDate, days,
          latitude: place.latitude, longitude: place.longitude,
          timezoneOffset: place.tz, place: place.name,
          personNakshatra: useTara && kundali ? kundali.chart.byKey.Moon.nakshatra : undefined,
        })
        setResults(res)
      } finally {
        setSearching(false)
      }
    }, 20)
  }

  const check = () => {
    const r = checkMuhurta(checkDate, checkTime, {
      latitude: place.latitude, longitude: place.longitude,
      timezoneOffset: place.tz, place: place.name,
      personNakshatra: useTara && kundali ? kundali.chart.byKey.Moon.nakshatra : undefined,
    })
    setChecked(r)
  }

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-3xl font-bold text-vedic-dark">⏰ Muhurta (Electional Astrology)</h1>
        <p className="text-vedic-gray">Find auspicious days and lagna windows for important events.</p>
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
        <div className="space-y-6">
          <BirthChartForm />
          <div className="vedic-card p-5 space-y-4">
            <h2 className="text-xl font-bold text-vedic-dark">🔍 Search Muhurta</h2>
            <div>
              <label className="form-label">Event</label>
              <select className="form-input" value={event} onChange={(e) => setEvent(e.target.value as MuhurtaEvent)}>
                {MUHURTA_EVENTS.map((ev) => <option key={ev.key} value={ev.key}>{ev.label} — {ev.description}</option>)}
              </select>
            </div>
            <div className="grid grid-cols-2 gap-3">
              <div>
                <label className="form-label">From date</label>
                <input type="date" className="form-input" value={startDate} onChange={(e) => setStartDate(e.target.value)} />
              </div>
              <div>
                <label className="form-label">Days to scan</label>
                <input type="number" min={1} max={90} className="form-input" value={days} onChange={(e) => setDays(parseInt(e.target.value) || 30)} />
              </div>
            </div>
            <div>
              <label className="form-label">Place</label>
              <select className="form-input" value={city} onChange={(e) => setCity(e.target.value)}>
                {CITIES.map((c) => <option key={c.name} value={c.name}>{c.name}, {c.country}</option>)}
              </select>
            </div>
            <label className="flex items-center gap-2 text-sm text-vedic-dark">
              <input type="checkbox" checked={useTara} onChange={(e) => setUseTara(e.target.checked)} />
              Tara matching from my Moon nakshatra {kundali ? `(${kundali.chart.byKey.Moon.nakshatraName})` : '(enter birth details first)'}
            </label>
            <button onClick={search} disabled={searching} className="vedic-btn vedic-btn-primary w-full disabled:opacity-60">
              {searching ? '⏳ Scanning…' : '🔍 Find Auspicious Days'}
            </button>

            <div className="pt-4 border-t border-saffron-100 space-y-3">
              <h3 className="font-bold text-vedic-dark">Check a specific time</h3>
              <div className="grid grid-cols-2 gap-3">
                <input type="date" className="form-input" value={checkDate} onChange={(e) => setCheckDate(e.target.value)} />
                <input type="time" className="form-input" value={checkTime} onChange={(e) => setCheckTime(e.target.value)} />
              </div>
              <button onClick={check} className="vedic-btn w-full border border-saffron-300">✓ Check This Muhurta</button>
            </div>
          </div>
        </div>

        <div className="lg:col-span-2 space-y-4">
          {checked && (
            <div>
              <h2 className="text-xl font-bold text-vedic-dark mb-2">Checked: {checked.date}</h2>
              <DayCard day={checked} rank={-1} />
            </div>
          )}
          {!results && !checked && (
            <div className="vedic-card p-12 text-center text-vedic-gray">
              Choose an event and scan — auspicious days ranked 0–100 with lagna windows will appear here.
            </div>
          )}
          {results && (
            <div>
              <h2 className="text-xl font-bold text-vedic-dark mb-2">Top auspicious days for {MUHURTA_EVENTS.find((e) => e.key === event)?.label}</h2>
              <div className="space-y-3">
                {results.map((d, i) => <DayCard key={d.date} day={d} rank={i} />)}
              </div>
            </div>
          )}
        </div>
      </div>
    </div>
  )
}
