import { useState } from 'react'
import { put } from './api'

/** Klijentova adresa na zahtjevu; mijenja se dok je zahtjev otvoren ili u izvršenju. */
export function AddressBox({ jobId, address, city, open, editable, act }: {
  jobId: number; address: string | null; city: string; open: boolean; editable: boolean; act: (fn: () => Promise<unknown>, msg: string) => Promise<unknown>
}) {
  const [value, setValue] = useState<string | null>(null)
  if (value !== null) return (
    <form className="form" onSubmit={e => { e.preventDefault(); void act(() => put(`/jobs/${jobId}/address`, { address: value }), 'Adresa je spremljena.').then(() => setValue(null)) }}>
      <label className="field">Ulica i kućni broj
        <input required autoFocus maxLength={200} value={value} onChange={e => setValue(e.target.value)} />
      </label>
      <div className="chips">
        <button className="btn small primary" disabled={!value.trim()}>Spremi</button>
        <button type="button" className="btn small" onClick={() => setValue(null)}>Odustani</button>
      </div>
    </form>
  )
  return (
    <div className="visit">
      <div className="visit-when"><span className="meta">Adresa</span><b>{address ? `${address}, ${city}` : 'Nije upisana'}</b></div>
      {open && <span className="meta">Vidi je samo majstor čiju ponudu prihvatite.</span>}
      {editable && <button className="link-btn" style={{ alignSelf: 'flex-start' }} onClick={() => setValue(address ?? '')}>{address ? 'Promijeni adresu' : 'Upiši adresu'}</button>}
    </div>
  )
}
