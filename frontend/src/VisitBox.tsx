import { useState, type ReactNode } from 'react'
import { useQueryClient } from '@tanstack/react-query'
import { post, todayIso } from './api'
import { visitText, visitTime } from './visit'

/** Dan i sat dolaska; vrijednost je u obliku koji koristi preglednik (GGGG-MM-DDTSS:MM). */
export function VisitInput({ label, value, onChange }: { label: string; value: string; onChange: (value: string) => void }) {
  return (
    <label className="field">{label}
      <input type="datetime-local" required value={value} min={`${todayIso()}T${visitTime(new Date().toISOString())}`} onChange={e => onChange(e.target.value)} />
    </label>
  )
}

interface Visit { visitAt: string | null; proposedVisitAt: string | null; visitProposedByClient: boolean }

/** Dogovor termina za posao u izvršenju; novi termin vrijedi tek kad ga druga strana prihvati.
 *  U rasporedu dan i sat već pišu uz posao, pa se umjesto njih uz dogovor prikazuju predani gumbi. */
export function VisitBox({ jobId, visit, isClient, actions }: { jobId: number; visit: Visit; isClient: boolean; actions?: ReactNode }) {
  const qc = useQueryClient()
  const [picking, setPicking] = useState(false)
  const [value, setValue] = useState('')
  const [error, setError] = useState('')
  const [busy, setBusy] = useState(false)
  const proposed = visit.proposedVisitAt
  const mine = visit.visitProposedByClient === isClient

  async function act(path: string, body?: unknown) {
    setError(''); setBusy(true)
    try {
      await post(`/jobs/${jobId}/visit${path}`, body)
      setPicking(false); setValue('')
    } catch (e) {
      setError((e as Error).message)
    } finally {
      await Promise.all([['job', String(jobId)], ['jobs'], ['my-offers']].map(queryKey => qc.invalidateQueries({ queryKey })))
      setBusy(false)
    }
  }

  return (
    <div className="visit">
      {!actions && <div className="visit-when"><span className="meta">Dolazak majstora</span><b>{visit.visitAt ? visitText(visit.visitAt) : 'Termin još nije dogovoren'}</b></div>}
      {proposed && (
        <div className="visit-offer">
          <span>{mine ? 'Predložili ste' : isClient ? 'Majstor predlaže' : 'Klijent predlaže'} <b>{visitText(proposed)}</b>{mine && '. Čeka se odgovor.'}</span>
          <div className="chips">
            {!mine && <button className="btn small primary" disabled={busy} onClick={() => act('/confirm', { at: proposed })}>Prihvati termin</button>}
            <button className="btn small" disabled={busy} onClick={() => act('/decline')}>{mine ? 'Povuci prijedlog' : 'Odbij'}</button>
          </div>
        </div>
      )}
      {error && <div className="error" role="alert">{error}</div>}
      {picking ? (
        <div className="form">
          <VisitInput label="Novi termin" value={value} onChange={setValue} />
          <div className="chips">
            <button className="btn small primary" disabled={!value || busy} onClick={() => act('', { at: new Date(value).toISOString() })}>Pošalji prijedlog</button>
            <button className="btn small" onClick={() => setPicking(false)}>Odustani</button>
          </div>
        </div>
      ) : (
        <div className="visit-actions">
          <button className="link-btn" onClick={() => setPicking(true)}>{visit.visitAt || proposed ? 'Predloži drugi termin' : 'Predloži termin'}</button>
          {actions}
        </div>
      )}
    </div>
  )
}
