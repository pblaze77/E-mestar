import { useState, type FormEvent } from 'react'
import { Link, useLocation } from 'react-router-dom'
import { useQueryClient } from '@tanstack/react-query'
import { put, type User } from '../api'
import { Avatar } from '../Avatar'
import { ChangePassword } from '../ChangePassword'
import { cities, isCity } from '../city'
import { DeleteAccount } from '../DeleteAccount'
import { ConfirmEmail } from '../ConfirmEmail'
import { deleteAvatar, prepareAvatar, uploadAvatar } from '../photos'
import { Icon } from '../icons'
import { PhotoInput } from '../PhotoStrip'
import { useAuth } from '../useAuth'

/** Postavke računa: profilna slika i osobni podaci klijenta ili majstora. */
export default function SettingsPage() {
  const { user, updateUser } = useAuth()
  const { state } = useLocation() as { state: unknown } // majstoru strelica na profilu i dalje vodi na stranicu s koje je došao
  const qc = useQueryClient()
  const [edits, setEdits] = useState<Partial<Record<'firstName' | 'lastName' | 'email' | 'city' | 'phone', string>>>({})
  const [jobEmails, setJobEmails] = useState<boolean | null>(null) // null dok nije promijenjeno
  const [msg, setMsg] = useState<{ ok: boolean; text: string } | null>(null)
  const [busy, setBusy] = useState(false)
  if (!user) return null
  const base = { firstName: user.firstName, lastName: user.lastName, email: user.email, city: user.city, phone: user.phone ?? '' }
  const form = { ...base, ...edits }
  const changed = (Object.keys(base) as (keyof typeof base)[]).some(k => form[k].trim() !== base[k])
    || (jobEmails !== null && jobEmails !== user.jobEmails)
  const set = (k: keyof typeof form) => (e: React.ChangeEvent<HTMLInputElement | HTMLSelectElement>) => { setEdits({ ...edits, [k]: e.target.value }); setMsg(null) }

  async function run(action: () => Promise<User>, text: (saved: User) => string) {
    setBusy(true); setMsg(null)
    try {
      const saved = await action()
      updateUser(saved)
      void qc.invalidateQueries() // ime i slika stoje i na popisima, uz ponude i u razgovorima
      setMsg({ ok: true, text: text(saved) })
      return saved
    } catch (err) {
      setMsg({ ok: false, text: (err as Error).message })
    } finally {
      setBusy(false)
    }
  }

  async function submit(e: FormEvent) {
    e.preventDefault()
    const pendingBefore = user?.pendingEmail
    const saved = await run(() => put<User>('/auth/me', { ...form, phone: form.phone.trim(), jobEmails: jobEmails ?? user?.jobEmails }), u =>
      u.pendingEmail && u.pendingEmail !== pendingBefore ? 'Podaci su spremljeni. Novi e-mail vrijedi kad ga potvrdite kodom.' : 'Podaci su spremljeni.')
    if (!saved) return
    setEdits({}); setJobEmails(null)
  }

  return (
    <div style={{ maxWidth: 640, margin: '0 auto' }}>
      <div className="page-head profile-head">
        {user.role === 'Contractor' && <Link to="/moj-profil" state={state} className="back narrow" aria-label="Natrag na profil"><Icon name="back" width={2.4} /></Link>}
        <h1>Postavke</h1>
      </div>
      {msg && <div className={msg.ok ? 'success' : 'error'} role={msg.ok ? 'status' : 'alert'} style={{ marginBottom: 16 }}>{msg.text}</div>}
      {(!user.emailConfirmed || user.pendingEmail) && (
        <section className="card" style={{ padding: 24, marginBottom: 16, gap: 12 }}>
          <h2 style={{ fontSize: 18 }}>{user.emailConfirmed ? 'Potvrdite novi e-mail' : 'Potvrdite e-mail'}</h2>
          <ConfirmEmail key={user.pendingEmail ?? user.email} />
        </section>
      )}
      <section className="card profile-photo">
        <Avatar name={`${user.firstName} ${user.lastName}`} photoId={user.photoId} large />
        <div>
          <h2>Profilna slika</h2>
          <p className="meta">{user.role === 'Contractor' ? 'Vide je klijenti na vašem profilu, uz ponude i u razgovorima.' : 'Vide je majstori u razgovorima.'}</p>
          <div className="chips">
            <PhotoInput single label={user.photoId ? 'Promijeni sliku' : 'Dodaj sliku'} disabled={busy}
              onPick={([file]) => { void run(async () => uploadAvatar(await prepareAvatar(file)), () => 'Slika je spremljena.') }} />
            {user.photoId && <button type="button" className="btn small" disabled={busy} onClick={() => { void run(deleteAvatar, () => 'Slika je uklonjena.') }}>Ukloni sliku</button>}
          </div>
        </div>
      </section>
      <form className="form card" onSubmit={submit} style={{ padding: 24 }}>
        <h2 style={{ fontSize: 18 }}>Osobni podaci</h2>
        <div className="seg">
          <label className="field">Ime<input required maxLength={100} autoComplete="given-name" value={form.firstName} onChange={set('firstName')} /></label>
          <label className="field">Prezime<input required maxLength={100} autoComplete="family-name" value={form.lastName} onChange={set('lastName')} /></label>
        </div>
        <label className="field">E-mail
          <input type="email" required maxLength={200} autoComplete="email" value={form.email} onChange={set('email')} />
          <span className="hint">Novu adresu trebate potvrditi kodom. Do tada vrijedi stara.</span>
        </label>
        <label className="field">Grad
          <select value={form.city} onChange={set('city')}>
            {!isCity(form.city) && <option>{form.city}</option>}
            {cities.map(c => <option key={c}>{c}</option>)}
          </select>
        </label>
        <label className="field">Broj telefona
          <input type="tel" autoComplete="tel" maxLength={50} value={form.phone} onChange={set('phone')} placeholder="npr. 091 234 5678" />
          <span className="hint">Nije obavezno. Drugi korisnici ga ne vide.</span>
        </label>
        {user.role !== 'Admin' && (
          <label className="check"><input type="checkbox" checked={jobEmails ?? user.jobEmails} onChange={e => { setJobEmails(e.target.checked); setMsg(null) }} />Šalji mi e-mail o novim {user.role === 'Client' ? 'ponudama' : 'poslovima'}</label>
        )}
        <button className="btn primary" disabled={busy || !changed}>{busy ? 'Spremanje…' : 'Spremi'}</button>
      </form>
      <ChangePassword />
      {user.role !== 'Admin' && <DeleteAccount />}
    </div>
  )
}
