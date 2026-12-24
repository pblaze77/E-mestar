import { useRef, useState } from 'react'
import { api } from './api'
import { useAuth } from './useAuth'

/** Trajno brisanje računa, uz potvrdu. Nakon brisanja u ovom pregledniku ne ostaje ništa od starog računa. */
export function DeleteAccount() {
  const { user, forget } = useAuth()
  const dialog = useRef<HTMLDialogElement>(null)
  const [busy, setBusy] = useState(false)
  const [done, setDone] = useState(false)
  const [error, setError] = useState('')
  if (!user) return null

  async function remove() {
    setBusy(true); setError('')
    try {
      await api('/auth/me', { method: 'DELETE' })
      setDone(true)
    } catch (e) {
      setError((e as Error).message)
    } finally {
      setBusy(false)
    }
  }

  return (
    <section className="card" style={{ padding: 24, marginTop: 16, gap: 12 }}>
      <h2 style={{ fontSize: 18 }}>Brisanje računa</h2>
      <p className="meta" style={{ margin: 0 }}>Trajno briše vaš profil i sve podatke. Kasnije se možete ponovno registrirati, ali ispočetka.</p>
      <div><button type="button" className="btn small danger" onClick={() => { setError(''); dialog.current?.showModal() }}>Izbriši račun</button></div>
      <dialog ref={dialog} className="confirm-dialog" aria-labelledby="delete-title" onCancel={e => { if (busy) e.preventDefault() }} onClose={() => { if (done) forget() }}>
        <h2 id="delete-title">{done ? 'Račun je izbrisan' : 'Jeste li sigurni?'}</h2>
        {done ? <p>Potvrdu šaljemo na {user.email}.</p> : (
          <p>Trajno se brišu vaš profil, {user.role === 'Contractor' ? 'ponude, recenzije' : 'zahtjevi'} i svi razgovori. To se ne može poništiti.{user.role === 'Client' && ' Recenzije koje ste napisali ostaju majstorima, potpisane kao „Anonimni korisnik”.'}</p>
        )}
        {error && <div className="error" role="alert">{error}</div>}
        <div className="chips" style={{ justifyContent: 'flex-end' }}>
          {done ? <button type="button" className="btn primary" onClick={() => dialog.current?.close()}>U redu</button> : (
            <>
              <button type="button" className="btn" autoFocus disabled={busy} onClick={() => dialog.current?.close()}>Odustani</button>
              <button type="button" className="btn danger" disabled={busy} onClick={() => { void remove() }}>{busy ? 'Brisanje…' : 'Da, izbriši'}</button>
            </>
          )}
        </div>
      </dialog>
    </section>
  )
}
