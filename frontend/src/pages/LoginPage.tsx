import { useState, type FormEvent } from 'react'
import { Link, Navigate, useNavigate } from 'react-router-dom'
import { useAuth } from '../useAuth'
import { BrandMark } from '../App'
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
    <div className="auth-wrap">
      <form className="auth-card" onSubmit={submit}>
        <div className="brand"><BrandMark />E Meštar</div>
        <div style={{ display: 'flex', flexDirection: 'column', gap: 8 }}>
          <h1>Majstor za sitne popravke, bez traženja po oglasima</h1>
          <p>Objavite što treba popraviti i usporedite ponude majstora iz svog kraja.</p>
        </div>
        {error && <div className="error" role="alert">{error}</div>}
        <label className="field">E-mail
          <input type="email" required autoComplete="email" value={email} onChange={e => setEmail(e.target.value)} placeholder="ime@primjer.hr" />
        </label>
        <PasswordField label="Lozinka" required autoComplete="current-password" value={password} onChange={e => setPassword(e.target.value)} />
        <button className="btn primary" disabled={busy}>{busy ? 'Prijava…' : 'Prijava'}</button>
        <p style={{ textAlign: 'center' }}><Link to="/zaboravljena-lozinka" state={{ email }}>Zaboravili ste lozinku?</Link></p>
        <p style={{ textAlign: 'center' }}>Nemate račun? <Link to="/registracija">Registrirajte se</Link></p>
      </form>
    </div>
  )
}
