import { useState, type FormEvent } from 'react'
import { put, session, type AuthResponse } from './api'
import { PasswordField } from './PasswordField'

/** Promjena lozinke u postavkama. Ostali uređaji se odjavljuju, a ovaj dobiva novu sesiju. */
export function ChangePassword() {
  const [open, setOpen] = useState(false)
  const [currentPassword, setCurrent] = useState('')
  const [newPassword, setNext] = useState('')
  const [msg, setMsg] = useState<{ ok: boolean; text: string } | null>(null)
  const [busy, setBusy] = useState(false)

  function close() { setOpen(false); setCurrent(''); setNext('') }

  async function submit(e: FormEvent) {
    e.preventDefault()
    if (newPassword.length < 8) { setMsg({ ok: false, text: 'Nova lozinka mora imati najmanje 8 znakova.' }); return }
    setBusy(true); setMsg(null)
    try {
      session.set(await put<AuthResponse>('/auth/me/password', { currentPassword, newPassword }))
      close()
      setMsg({ ok: true, text: 'Lozinka je promijenjena. Na ostalim uređajima trebate se ponovno prijaviti.' })
    } catch (err) {
      setMsg({ ok: false, text: (err as Error).message })
    } finally {
      setBusy(false)
    }
  }

  return (
    <section className="card" style={{ padding: 24, marginTop: 16, gap: 16 }}>
      <h2 style={{ fontSize: 18 }}>Lozinka</h2>
      {msg && <div className={msg.ok ? 'success' : 'error'} role={msg.ok ? 'status' : 'alert'}>{msg.text}</div>}
      {open ? (
        <form className="form" onSubmit={submit}>
          <PasswordField label="Trenutačna lozinka" required autoComplete="current-password" value={currentPassword} onChange={e => setCurrent(e.target.value)} />
          <PasswordField label="Nova lozinka (najmanje 8 znakova)" required autoComplete="new-password" value={newPassword} onChange={e => setNext(e.target.value)} />
          <div className="chips">
            <button className="btn primary" disabled={busy || !currentPassword || !newPassword}>{busy ? 'Promjena…' : 'Promijeni'}</button>
            <button type="button" className="btn" disabled={busy} onClick={() => { close(); setMsg(null) }}>Odustani</button>
          </div>
        </form>
      ) : (
        <div><button type="button" className="btn small" onClick={() => { setMsg(null); setOpen(true) }}>Promijeni lozinku</button></div>
      )}
    </section>
  )
}
