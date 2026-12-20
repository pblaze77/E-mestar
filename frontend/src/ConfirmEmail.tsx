import { useEffect, useState, type FormEvent } from 'react'
import { api, post, put, type User } from './api'
import { useAuth } from './useAuth'

/** Upis koda za potvrdu e-maila, pri registraciji i nakon promjene adrese. */
export function ConfirmEmail() {
  const { user, updateUser } = useAuth()
  const [code, setCode] = useState('')
  const [newEmail, setNewEmail] = useState<string | null>(null)
  const [msg, setMsg] = useState<{ ok: boolean; text: string } | null>(null)
  const [busy, setBusy] = useState(false)

  // Adresa je možda već potvrđena na drugom uređaju.
  useEffect(() => { api<User>('/auth/me').then(updateUser).catch(() => {}) }, [updateUser])
  if (!user) return null
  const { firstName, lastName, phone } = user

  async function run(action: () => Promise<User>, done?: (u: User) => void) {
    setBusy(true); setMsg(null)
    try {
      const saved = await action()
      done?.(saved)
      updateUser(saved)
    } catch (err) {
      setMsg({ ok: false, text: (err as Error).message })
    } finally {
      setBusy(false)
    }
  }
  const sent = (u: User) => { setCode(''); setMsg({ ok: true, text: `Novi kod je poslan na ${u.pendingEmail ?? u.email}.` }) }

  function confirm(e: FormEvent) {
    e.preventDefault()
    void run(() => post<User>('/auth/me/email/confirm', { code }))
  }
  function changeAddress(e: FormEvent) {
    e.preventDefault()
    void run(() => put<User>('/auth/me', { firstName, lastName, phone, email: newEmail }), u => { setNewEmail(null); sent(u) })
  }

  return (
    <div className="confirm-email">
      <p>Poslali smo kod od šest znamenki na <b>{user.pendingEmail ?? user.email}</b>. Ako ga ne vidite, provjerite i neželjenu poštu.</p>
      {msg && <div className={msg.ok ? 'success' : 'error'} role={msg.ok ? 'status' : 'alert'}>{msg.text}</div>}
      {newEmail === null ? (
        <>
          <form onSubmit={confirm}>
            <label className="field">Kod iz poruke
              <input className="code-input" inputMode="numeric" autoComplete="one-time-code" maxLength={6} value={code} onChange={e => setCode(e.target.value.replace(/\D/g, ''))} />
            </label>
            <button className="btn primary" disabled={busy || code.length !== 6}>Potvrdi</button>
          </form>
          <div className="chips">
            <button type="button" className="btn small" disabled={busy} onClick={() => { void run(() => post<User>('/auth/me/email/code'), sent) }}>Pošalji novi kod</button>
            {user.emailConfirmed
              ? <button type="button" className="btn small" disabled={busy} onClick={() => { void run(() => api<User>('/auth/me/email', { method: 'DELETE' })) }}>Odustani od promjene</button>
              : <button type="button" className="btn small" disabled={busy} onClick={() => { setMsg(null); setNewEmail('') }}>Pogrešna adresa?</button>}
          </div>
        </>
      ) : (
        <form onSubmit={changeAddress}>
          <label className="field">Ispravan e-mail<input type="email" required maxLength={200} autoComplete="email" value={newEmail} onChange={e => setNewEmail(e.target.value)} /></label>
          <div className="chips">
            <button className="btn primary" disabled={busy || !newEmail.trim()}>Pošalji kod</button>
            <button type="button" className="btn" disabled={busy} onClick={() => setNewEmail(null)}>Natrag</button>
          </div>
        </form>
      )}
    </div>
  )
}
