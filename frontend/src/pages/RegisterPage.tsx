import { useState, type FormEvent } from 'react'
import { Link, Navigate } from 'react-router-dom'
import { useAuth } from '../useAuth'
import { BrandMark } from '../App'
import { PasswordField } from '../PasswordField'
import type { Role } from '../api'
import { cities } from '../city'

const roles: { value: Role; title: string; text: string; icon: string }[] = [
  { value: 'Client', title: 'Trebam majstora', text: 'Objavite što treba popraviti i usporedite ponude.', icon: 'M3.5 11L12 3.5l8.5 7.5M5.5 9.5V20h13V9.5M10 20v-5.5h4V20' },
  { value: 'Contractor', title: 'Ja sam majstor', text: 'Pronađite poslove u blizini i šaljite ponude.', icon: 'M14.7 6.3a4 4 0 0 0-5.4 5.4L3 18l3 3 6.3-6.3a4 4 0 0 0 5.4-5.4l-2.5 2.5-2.4-.6-.6-2.4z' },
]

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
        <div className="roles" role="group" aria-label="Vrsta računa">
          {roles.map(r => (
            <button key={r.value} type="button" className={`role-card ${role === r.value ? 'on' : ''}`} aria-pressed={role === r.value} onClick={() => setRole(r.value)}>
              <svg width="30" height="30" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.9" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true"><path d={r.icon} /></svg>
              <span><b>{r.title}</b>{r.text}</span>
            </button>
          ))}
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
