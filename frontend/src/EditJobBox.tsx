import { useState } from 'react'
import { put, urgencyLabel, type Job, type Urgency } from './api'

/** Uređivanje otvorenog zahtjeva. Obrazac se zatvara tek kad je spremljeno, pa se upisano ne gubi zbog pogreške. */
export function EditJobBox({ job, hasOffers, act, onClose }: {
  job: Job; hasOffers: boolean; act: (fn: () => Promise<unknown>, msg: string) => Promise<unknown>; onClose: () => void
}) {
  const [title, setTitle] = useState(job.title)
  const [description, setDescription] = useState(job.description)
  const [urgency, setUrgency] = useState<Urgency>(job.urgency)
  const [busy, setBusy] = useState(false)
  const changed = title.trim() !== job.title || description.trim() !== job.description || urgency !== job.urgency

  async function save() {
    setBusy(true)
    await act(async () => { await put(`/jobs/${job.id}`, { title, description, urgency }); onClose() }, 'Zahtjev je spremljen.')
    setBusy(false)
  }

  return (
    <form className="form" onSubmit={e => { e.preventDefault(); void save() }}>
      <label className="field">Naslov
        <input required autoFocus maxLength={150} value={title} onChange={e => setTitle(e.target.value)} />
      </label>
      <label className="field">Opis problema
        <textarea required maxLength={2000} value={description} onChange={e => setDescription(e.target.value)} />
      </label>
      <div className="field">Kada vam odgovara
        <div className="chips">
          {(Object.keys(urgencyLabel) as Urgency[]).map(u => (
            <button type="button" key={u} className={`chip ${urgency === u ? 'on' : ''}`} aria-pressed={urgency === u} onClick={() => setUrgency(u)}>{urgencyLabel[u]}</button>
          ))}
        </div>
      </div>
      <span className="hint">Vrsta usluge i grad ne mogu se mijenjati.{hasOffers && ' Majstori koji su poslali ponudu dobit će obavijest o promjeni.'}</span>
      <div className="chips">
        <button className="btn small primary" disabled={busy || !changed || !title.trim() || !description.trim()}>Spremi</button>
        <button type="button" className="btn small" onClick={onClose}>Odustani</button>
      </div>
    </form>
  )
}
