import { useState, type FormEvent } from 'react'
import { Link, Navigate, useLocation } from 'react-router-dom'
import { post } from '../api'
import { BrandMark } from '../App'
import { PasswordField } from '../PasswordField'
import { useAuth } from '../useAuth'

/** Zaboravljena lozinka: kod iz e-maila i nova lozinka, nakon čega je korisnik prijavljen. */
export default function ForgotPasswordPage() {
  const { user, resetPassword } = useAuth()
  const { state } = useLocation() as { state: { email?: string } | null }
  const [email, setEmail] = useState(state?.email ?? '')
  const [sent, setSent] = useState(false)
  const [code, setCode] = useState('')
  const [newPassword, setNewPassword] = useState('')
  const [msg, setMsg] = useState<{ ok: boolean; text: string } | null>(null)
  const [busy, setBusy] = useState(false)

  if (user) return <Navigate to="/" replace />

  async function run(action: () => Promise<unknown>) {
    setBusy(true); setMsg(null)
    try {
      await action()
    } catch (err) {
      setMsg({ ok: false, text: (err as Error).message })
    } finally {
      setBusy(false)
    }
  }
  const send = (again: boolean) => run(async () => {
    await post('/auth/password/forgot', { email })
    setSent(true); setCode('')
    if (again) setMsg({ ok: true, text: 'Ako je od zadnje poruke prošlo 30 sekundi, poslali smo novi kod.' })
  })

  function submit(e: FormEvent) {
    e.preventDefault()
    if (!sent) { void send(false); return }
    if (newPassword.length < 8) { setMsg({ ok: false, text: 'Nova lozinka mora imati najmanje 8 znakova.' }); return }
    void run(() => resetPassword({ email, code, newPassword }))
  }

  return (
    <div className="auth-wrap">
      <form className="auth-card" onSubmit={submit}>
        <div className="brand"><BrandMark />E Meštar</div>
        <h1>{sent ? 'Nova lozinka' : 'Zaboravljena lozinka'}</h1>
        {sent
          ? <p>Ako postoji račun s adresom <b style={{ overflowWrap: 'anywhere' }}>{email}</b>, poslali smo kod od osam znamenki. Provjerite i neželjenu poštu.</p>
          : <p>Upišite e-mail svojeg računa i poslat ćemo vam kod za novu lozinku.</p>}
        {msg && <div className={msg.ok ? 'success' : 'error'} role={msg.ok ? 'status' : 'alert'}>{msg.text}</div>}
        {sent ? (
          <>
            <label className="field">Kod iz poruke
              <input className="code-input" inputMode="numeric" autoComplete="one-time-code" maxLength={8} value={code} onChange={e => setCode(e.target.value.replace(/\D/g, ''))} />
            </label>
            <PasswordField label="Nova lozinka (najmanje 8 znakova)" required autoComplete="new-password" value={newPassword} onChange={e => setNewPassword(e.target.value)} />
            <button className="btn primary" disabled={busy || code.length !== 8 || !newPassword}>Spremi i prijavi me</button>
            <div className="chips">
              <button type="button" className="btn small" disabled={busy} onClick={() => { void send(true) }}>Pošalji novi kod</button>
              <button type="button" className="btn small" disabled={busy} onClick={() => { setSent(false); setMsg(null) }}>Druga adresa</button>
            </div>
          </>
        ) : (
          <>
            <label className="field">E-mail<input type="email" required maxLength={200} autoComplete="email" value={email} onChange={e => setEmail(e.target.value)} placeholder="ime@primjer.hr" /></label>
            <button className="btn primary" disabled={busy}>{busy ? 'Slanje…' : 'Pošalji kod'}</button>
          </>
        )}
        <p style={{ textAlign: 'center' }}><Link to="/prijava">Natrag na prijavu</Link></p>
      </form>
    </div>
  )
}
