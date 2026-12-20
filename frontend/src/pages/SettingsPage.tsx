import { useState, type FormEvent } from 'react'
import { useQueryClient } from '@tanstack/react-query'
import { put, type User } from '../api'
import { Avatar } from '../Avatar'
import { cities, isCity } from '../city'
import { deleteAvatar, prepareAvatar, uploadAvatar } from '../photos'
import { PhotoInput } from '../PhotoStrip'
import { useAuth } from '../useAuth'

const formOf = (u: User | null) => ({ firstName: u?.firstName ?? '', lastName: u?.lastName ?? '', city: u?.city ?? '', phone: u?.phone ?? '' })

/** Postavke računa: profilna slika i osobni podaci klijenta ili majstora. */
export default function SettingsPage() {
  const { user, updateUser } = useAuth()
  const qc = useQueryClient()
  const [form, setForm] = useState(() => formOf(user))
  const [msg, setMsg] = useState<{ ok: boolean; text: string } | null>(null)
  const [busy, setBusy] = useState(false)
  if (!user) return null
  const set = (k: keyof typeof form) => (e: React.ChangeEvent<HTMLInputElement | HTMLSelectElement>) => setForm({ ...form, [k]: e.target.value })

  async function run(action: () => Promise<User>, text: string) {
    setBusy(true); setMsg(null)
    try {
      const saved = await action()
      updateUser(saved)
      void qc.invalidateQueries() // ime i slika stoje i na popisima, uz ponude i u razgovorima
      setMsg({ ok: true, text })
      return saved
    } catch (err) {
      setMsg({ ok: false, text: (err as Error).message })
    } finally {
      setBusy(false)
    }
  }

  async function submit(e: FormEvent) {
    e.preventDefault()
    const { city, ...rest } = form
    // klijent grad bira u gornjoj traci
    const saved = await run(() => put<User>('/auth/me', { ...rest, phone: form.phone.trim(), ...(user?.role === 'Contractor' && { city }) }), 'Podaci su spremljeni.')
    if (saved) setForm(formOf(saved))
  }

  return (
    <div style={{ maxWidth: 640 }}>
      <div className="page-head"><h1>Postavke</h1></div>
      {msg && <div className={msg.ok ? 'success' : 'error'} role={msg.ok ? 'status' : 'alert'} style={{ marginBottom: 16 }}>{msg.text}</div>}
      <section className="card profile-photo">
        <Avatar name={`${user.firstName} ${user.lastName}`} photoId={user.photoId} large />
        <div>
          <h2>Profilna slika</h2>
          <p className="meta">{user.role === 'Contractor' ? 'Vide je klijenti na vašem profilu, uz ponude i u razgovorima.' : 'Vide je majstori u razgovorima.'}</p>
          <div className="chips">
            <PhotoInput single label={user.photoId ? 'Promijeni sliku' : 'Dodaj sliku'} disabled={busy}
              onPick={([file]) => { void run(async () => uploadAvatar(await prepareAvatar(file)), 'Slika je spremljena.') }} />
            {user.photoId && <button type="button" className="btn small" disabled={busy} onClick={() => { void run(deleteAvatar, 'Slika je uklonjena.') }}>Ukloni sliku</button>}
          </div>
        </div>
      </section>
      <form className="form card" onSubmit={submit} style={{ padding: 24 }}>
        <h2 style={{ fontSize: 18 }}>Osobni podaci</h2>
        <div className="seg">
          <label className="field">Ime<input required maxLength={100} autoComplete="given-name" value={form.firstName} onChange={set('firstName')} /></label>
          <label className="field">Prezime<input required maxLength={100} autoComplete="family-name" value={form.lastName} onChange={set('lastName')} /></label>
        </div>
        {user.role === 'Contractor' && (
          <label className="field">Grad
            <select value={form.city} onChange={set('city')}>
              {!isCity(form.city) && <option>{form.city}</option>}
              {cities.map(c => <option key={c}>{c}</option>)}
            </select>
          </label>
        )}
        <label className="field">Broj telefona
          <input type="tel" autoComplete="tel" maxLength={50} value={form.phone} onChange={set('phone')} placeholder="npr. 091 234 5678" />
          <span className="hint">Nije obavezno. Drugi korisnici ga ne vide.</span>
        </label>
        <div className="row"><span className="meta">E-mail</span><span>{user.email}</span></div>
        <button className="btn primary" disabled={busy}>{busy ? 'Spremanje…' : 'Spremi'}</button>
      </form>
    </div>
  )
}
