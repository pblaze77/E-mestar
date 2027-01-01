import type { ReactNode } from 'react'
import { Icon } from './icons'
import { serviceStyle } from './services'
import { dateHr, eur, todayIso, type ContractorProfile, type PriceRange } from './api'

export function ServiceIcon({ name, size = 46 }: { name: string; size?: number }) {
  const [icon, background, color] = serviceStyle(name)
  return <span className="service-icon" style={{ background, color, width: size, height: size, borderRadius: size * 0.28 }}><Icon name={icon} size={Math.round(size * 0.55)} /></span>
}

/** Početak kartice posla ili ponude: ikona usluge, naslov i red ispod njega, a desno oznake. */
export function JobHead({ service, title, when, children }: { service: string; title: string; when: string; children?: ReactNode }) {
  return (
    <div className="job-head">
      <ServiceIcon name={service} />
      <div><h3>{title}</h3><span className="meta">{service}, {when}</span></div>
      {children && <div className="job-marks">{children}</div>}
    </div>
  )
}

/** Prosječna ocjena kao pet zvjezdica, s brojem i brojem recenzija. */
export function Rating({ value, count }: { value: number; count: number }) {
  return (
    <span className="rating" aria-label={`Ocjena ${value.toFixed(1)} od 5, broj recenzija: ${count}`}>
      <span className="stars" aria-hidden="true" style={{ backgroundImage: `linear-gradient(90deg, #f0a300 ${value * 20}%, #d5d9e0 ${value * 20}%)` }}>★★★★★</span>
      <b>{value.toFixed(1)}</b> ({count})
    </span>
  )
}

/** Uobičajeni raspon cijena iz dosadašnjih ponuda na platformi. */
export function PriceRangeBox({ range }: { range: PriceRange | null | undefined }) {
  if (range === undefined) return null
  if (range === null) return <p className="meta">Za ovu vrstu posla još nema dovoljno ponuda za usporedbu cijena.</p>
  const where = range.cityOnly ? `u mjestu ${range.city}` : 'na cijeloj platformi'
  return (
    <div className="range">
      <div className="range-head">
        <span>Uobičajena cijena</span>
        <b>{eur(range.low)} – {eur(range.high)}</b>
      </div>
      <div className="range-bar" aria-hidden="true">
        <span style={{ left: `${pct(range.low, range)}%`, width: `${pct(range.high, range) - pct(range.low, range)}%` }} />
        <i style={{ left: `${pct(range.median, range)}%` }} />
      </div>
      <div className="range-foot"><span>{eur(range.min)}</span><span>medijan {eur(range.median)}</span><span>{eur(range.max)}</span></div>
      <p className="meta">Izračunato iz {range.sampleSize} ponuda za posao „{range.category}” {where}. Polovica ponuda je unutar istaknutog raspona.</p>
    </div>
  )
}

function pct(v: number, r: PriceRange) {
  return r.max === r.min ? 50 : ((v - r.min) / (r.max - r.min)) * 100
}

/** Kratki opis dostupnosti majstora, npr. "Dostupan danas" ili "Dostupan od 22.12.". */
export function AvailabilityTag({ p }: { p: ContractorProfile }) {
  if (p.isAvailableToday) return <span className="tag ok">Dostupan danas</span>
  if (p.nextAvailableDay) {
    const tomorrow = new Date(`${todayIso()}T12:00:00`)
    tomorrow.setDate(tomorrow.getDate() + 1)
    const isTomorrow = p.nextAvailableDay === tomorrow.toISOString().slice(0, 10)
    return <span className="tag grey">{isTomorrow ? 'Dostupan sutra' : `Dostupan od ${dateHr(p.nextAvailableDay)}`}</span>
  }
  if (p.unavailableUntil) return <span className="tag grey">Nedostupan do {dateHr(p.unavailableUntil)}</span>
  return <span className="tag grey">Dostupnost nije navedena</span>
}
