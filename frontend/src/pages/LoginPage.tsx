import { useState, type FormEvent } from 'react'
import { Link, Navigate, useNavigate } from 'react-router-dom'
import { useAuth } from '../useAuth'
import { AuthFrame } from '../AuthFrame'
import { PasswordField } from '../PasswordField'

export default function LoginPage() {
  const { user, login } = useAuth()
  const navigate = useNavigate()
  const [email, setEmail] = useState('')
  const [password, setPassword] = useState('')
  const [error, setError] = useState('')
  const [busy, setBusy] = useState(false)

  if (user) return <Navigate to="/" replace />

  async function submit(e: FormEvent) {
    e.preventDefault()
    setBusy(true); setError('')
    try {
      await login(email, password)
      navigate('/')
    } catch (err) {
      setError((err as Error).message)
    } finally {
      setBusy(false)
    }
  }

  return (
    <AuthFrame>
      <form className="auth-form" onSubmit={submit}>
        <h1>Prijavite se</h1>
        {error && <div className="error" role="alert">{error}</div>}
        <label className="field">E-mail
          <input type="email" required autoComplete="email" value={email} onChange={e => setEmail(e.target.value)} placeholder="ime@primjer.hr" />
        </label>
        <PasswordField label="Lozinka" required autoComplete="current-password" value={password} onChange={e => setPassword(e.target.value)} />
        <Link className="auth-link forgot" to="/zaboravljena-lozinka" state={{ email }}>Zaboravili ste lozinku?</Link>
        <button className="btn primary" disabled={busy}>{busy ? 'Prijava…' : 'Prijavi se'}</button>
        <p style={{ textAlign: 'center' }}>Nemate račun? <Link className="auth-link" to="/registracija">Registrirajte se</Link></p>
      </form>
    </AuthFrame>
  )
}
