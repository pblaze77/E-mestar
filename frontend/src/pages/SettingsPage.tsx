import { useState, type FormEvent } from 'react'
import { put, type User } from '../api'
import { useAuth } from '../useAuth'

/** Postavke računa: broj telefona klijenta ili majstora. */
export default function SettingsPage() {
  const { user, updateUser } = useAuth()
  const [phone, setPhone] = useState(user?.phone ?? '')
  const [msg, setMsg] = useState<{ ok: boolean; text: string } | null>(null)
  const [busy, setBusy] = useState(false)
  if (!user) return null

  async function submit(e: FormEvent) {
    e.preventDefault()
    setBusy(true); setMsg(null)
    try {
      const saved = await put<User>('/auth/me', { phone: phone.trim() })
      updateUser(saved)
      setPhone(saved.phone ?? '')
      setMsg({ ok: true, text: saved.phone ? 'Broj telefona je spremljen.' : 'Broj telefona je uklonjen.' })
    } catch (err) {
      setMsg({ ok: false, text: (err as Error).message })
    } finally {
      setBusy(false)
    }
  }

  return (
    <div style={{ maxWidth: 640 }}>
      <div className="page-head"><h1>Postavke</h1></div>
      <form className="form card" onSubmit={submit} style={{ padding: 24 }}>
        {msg && <div className={msg.ok ? 'success' : 'error'} role={msg.ok ? 'status' : 'alert'}>{msg.text}</div>}
        <div className="row"><span className="meta">Ime i prezime</span><span>{user.firstName} {user.lastName}</span></div>
        <div className="row"><span className="meta">E-mail</span><span>{user.email}</span></div>
        <label className="field">Broj telefona
          <input type="tel" autoComplete="tel" maxLength={50} value={phone} onChange={e => setPhone(e.target.value)} placeholder="npr. 091 234 5678" />
          <span className="hint">Nije obavezno. Drugi korisnici ga ne vide.</span>
        </label>
        <button className="btn primary" disabled={busy}>{busy ? 'Spremanje…' : 'Spremi'}</button>
      </form>
    </div>
  )
}
