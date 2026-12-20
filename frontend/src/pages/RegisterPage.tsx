import { useState, type FormEvent } from 'react'
import { Link, Navigate } from 'react-router-dom'
import { useAuth } from '../useAuth'
import { BrandMark } from '../App'
import { PasswordField } from '../PasswordField'
import type { Role } from '../api'
import { cities } from '../city'

export default function RegisterPage() {
  const { user, register } = useAuth()
  const [role, setRole] = useState<Role>('Client')
  const [form, setForm] = useState({ firstName: '', lastName: '', email: '', city: '', password: '' })
  const [error, setError] = useState('')
  const [busy, setBusy] = useState(false)

  if (user) return <Navigate to={user.emailConfirmed ? '/' : '/potvrda'} replace />
  const set = (k: keyof typeof form) => (e: React.ChangeEvent<HTMLInputElement | HTMLSelectElement>) => setForm({ ...form, [k]: e.target.value })

  async function submit(e: FormEvent) {
    e.preventDefault()
    if (form.password.length < 8) { setError('Lozinka mora imati najmanje 8 znakova.'); return }
    setBusy(true); setError('')
    try {
      await register({ ...form, city: role === 'Contractor' ? form.city : null, role })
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
        <h1>Novi račun</h1>
        {error && <div className="error" role="alert">{error}</div>}
        <div className="field">Registriram se kao
          <div className="seg">
            <button type="button" className={`chip ${role === 'Client' ? 'on' : ''}`} onClick={() => setRole('Client')}>Klijent</button>
            <button type="button" className={`chip ${role === 'Contractor' ? 'on' : ''}`} onClick={() => setRole('Contractor')}>Majstor</button>
          </div>
        </div>
        <div className="seg">
          <label className="field">Ime<input required value={form.firstName} onChange={set('firstName')} /></label>
          <label className="field">Prezime<input required value={form.lastName} onChange={set('lastName')} /></label>
        </div>
        <label className="field">E-mail<input type="email" required value={form.email} onChange={set('email')} /></label>
        {role === 'Contractor' && ( // klijent bira grad na zasebnoj stranici nakon registracije
          <label className="field">Grad
            <select required value={form.city} onChange={set('city')}>
              <option value="" disabled>Odaberite grad</option>
              {cities.map(c => <option key={c}>{c}</option>)}
            </select>
          </label>
        )}
        <PasswordField label="Lozinka (najmanje 8 znakova)" required autoComplete="new-password" value={form.password} onChange={set('password')} />
        <button className="btn primary" disabled={busy}>{busy ? 'Spremanje…' : 'Registracija'}</button>
        <p style={{ textAlign: 'center' }}>Već imate račun? <Link to="/prijava">Prijavite se</Link></p>
      </form>
    </div>
  )
}
