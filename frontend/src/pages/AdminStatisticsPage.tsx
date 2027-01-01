import { useState } from 'react'
import { keepPreviousData, useQuery } from '@tanstack/react-query'
import { api, dateHr, eur, type Statistics } from '../api'
import { Skeleton } from '../components'

const periods = [7, 14, 30]
const dayMonth = (iso: string) => `${Number(iso.slice(8, 10))}. ${Number(iso.slice(5, 7))}.`
const percent = (part: number, whole: number) => (whole ? `${Math.round((part / whole) * 100)} %` : 'nema podataka')

function duration(minutes: number | null) {
  if (minutes === null) return 'nema podataka'
  if (minutes < 60) return `${Math.round(minutes)} min`
  const hours = minutes / 60
  const [value, unit] = hours < 48 ? [hours, 'h'] : [hours / 24, 'dana']
  return `${value.toLocaleString('hr-HR', { maximumFractionDigits: 1 })} ${unit}`
}

/** Stupčasti graf broja zahtjeva po danima; točne vrijednosti su i u tablici ispod. */
function DailyChart({ daily }: { daily: Statistics['daily'] }) {
  const peak = Math.max(...daily.map(d => d.jobs))
  const step = [1, 2, 5, 10, 20, 50, 100, 200, 500, 1000].find(s => s * 4 >= peak) ?? Math.ceil(peak / 4)
  const top = Math.max(step, Math.ceil(peak / step) * step)
  const ticks = Array.from({ length: top / step + 1 }, (_, i) => i * step)
  const every = daily.length > 14 ? 5 : daily.length > 7 ? 2 : 1
  return (
    <div className="chart" role="img" aria-label={`Broj zahtjeva po danima, najviše ${peak} u jednom danu`}>
      <div className="chart-y">{ticks.map(t => <span key={t}>{t}</span>)}</div>
      <div className="chart-plot">
        {ticks.slice(1).map(t => <div key={t} className="chart-grid" style={{ bottom: `${(t / top) * 100}%` }} />)}
        {daily.map((d, i) => (
          <div key={d.date} className={`chart-band ${i < 3 ? 'start' : i >= daily.length - 3 ? 'end' : ''}`}>
            {d.jobs > 0 && <i style={{ height: `${(d.jobs / top) * 100}%` }} />}
            <span className="chart-tip">{dateHr(d.date)} · zahtjevi: {d.jobs}</span>
          </div>
        ))}
      </div>
      {/* oznake se broje od kraja, da današnji dan uvijek ima datum */}
      <div className="chart-x">{daily.map((d, i) => <span key={d.date}>{(daily.length - 1 - i) % every === 0 ? dayMonth(d.date) : ''}</span>)}</div>
    </div>
  )
}

export default function AdminStatisticsPage() {
  const [days, setDays] = useState(30)
  const stats = useQuery({
    queryKey: ['admin', 'statistics', days],
    queryFn: () => api<Statistics>(`/admin/statistics?days=${days}`),
    placeholderData: keepPreviousData,
  })
  const s = stats.data

  return (
    <>
      <div className="page-head">
        <div>
          <div className="eyebrow">Administracija</div>
          <h1>Statistika</h1>
        </div>
        <div className="chips" role="group" aria-label="Razdoblje">
          {periods.map(p => (
            <button key={p} className={`chip ${days === p ? 'on' : ''}`} aria-pressed={days === p} onClick={() => setDays(p)}>{p} dana</button>
          ))}
        </div>
      </div>
      {stats.error && <div className="error" role="alert">{(stats.error as Error).message}</div>}
      {stats.isLoading && <Skeleton kind="visits" />}
      {s && (
        <>
          <p className="eyebrow" style={{ marginBottom: 14 }}>
            Zahtjevi objavljeni od {dateHr(s.from)} do {dateHr(s.to)} i ponude poslane na njih. Povučene ponude se ne broje.
          </p>
          <div className="stats four">
            <div className="stat"><span>Objavljeni zahtjevi</span><b>{s.jobs}</b><span>završeno: {s.completedJobs}</span></div>
            <div className="stat"><span>Poslane ponude</span><b>{s.offers}</b>
              <span>{s.jobs ? `${(s.offers / s.jobs).toLocaleString('hr-HR', { maximumFractionDigits: 1 })} po zahtjevu` : 'nema zahtjeva'}</span></div>
            <div className="stat"><span>Zahtjevi s ponudom</span><b>{percent(s.jobsWithOffer, s.jobs)}</b><span>{s.jobsWithOffer} od {s.jobs}</span></div>
            <div className="stat"><span>Vrijeme do prve ponude</span><b>{duration(s.averageMinutesToFirstOffer)}</b><span>prosjek za zahtjeve s ponudom</span></div>
          </div>

          <section className="card panel" style={{ marginBottom: 16, gap: 18 }}>
            <h2 style={{ fontSize: 18 }}>Novi zahtjevi po danima</h2>
            {s.jobs === 0 ? <div className="empty">U ovom razdoblju nema zahtjeva.</div> : <DailyChart daily={s.daily} />}
            {s.jobs > 0 && (
              <details className="details">
                <summary>Prikaži kao tablicu</summary>
                <table className="table">
                  <thead><tr><th>Dan</th><th className="num">Zahtjevi</th></tr></thead>
                  <tbody>{s.daily.filter(d => d.jobs > 0).map(d => <tr key={d.date}><td>{dateHr(d.date)}</td><td className="num">{d.jobs}</td></tr>)}</tbody>
                </table>
                <p className="hint">Dani bez zahtjeva nisu navedeni.</p>
              </details>
            )}
          </section>

          <section className="card panel">
            <h2 style={{ fontSize: 18 }}>Po vrsti usluge</h2>
            <div className="table-wrap">
              <table className="table">
                <thead><tr><th>Usluga</th><th className="num">Zahtjevi</th><th className="num">S ponudom</th><th className="num">Ponude</th><th className="num">Medijan cijene</th></tr></thead>
                <tbody>
                  {s.categories.map(c => (
                    <tr key={c.categoryId}>
                      <td>{c.category}</td><td className="num">{c.jobs}</td><td className="num">{c.jobsWithOffer}</td><td className="num">{c.offers}</td>
                      <td className="num">{c.medianPrice === null ? '–' : eur(c.medianPrice)}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
            <span className="hint">Medijan se prikazuje kad za uslugu postoje barem tri ponude.</span>
          </section>
        </>
      )}
    </>
  )
}
