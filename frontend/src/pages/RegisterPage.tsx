import { useState, type ChangeEvent, type FormEvent } from 'react'
import { Link, Navigate } from 'react-router-dom'
import { useAuth } from '../useAuth'
import { BrandMark } from '../App'
import { AuthFrame } from '../AuthFrame'
import { Scene } from '../House'
import { Icon } from '../icons'
import { PasswordField } from '../PasswordField'
import { sceneColor } from '../services'
import { Steps } from '../Steps'
import { useSteps } from '../useSteps'
import type { Role } from '../api'
import { cities } from '../city'

const MIN_PASSWORD = 8
const roles: { value: Role; title: string; text: string; scene: 'tap' | 'wall' }[] = [
  { value: 'Client', title: 'Trebam majstora', text: 'Objavite što treba popraviti i usporedite ponude.', scene: 'tap' },
  { value: 'Contractor', title: 'Ja sam majstor', text: 'Pronađite poslove u blizini i šaljite ponude.', scene: 'wall' },
]

/** Novi račun u tri koraka: uloga, ime (majstoru i grad), e-mail i lozinka. */
export default function RegisterPage() {
  const { user, register } = useAuth()
  const { step, go } = useSteps()
  const [role, setRole] = useState<Role>('Client')
  const [form, setForm] = useState({ firstName: '', lastName: '', email: '', city: '', password: '' })
  const [error, setError] = useState('')
  const [busy, setBusy] = useState(false)

  if (user) return <Navigate to={user.emailConfirmed ? '/' : '/potvrda'} replace />
  const isContractor = role === 'Contractor'
  const set = (k: keyof typeof form) => (e: ChangeEvent<HTMLInputElement>) => setForm({ ...form, [k]: e.target.value })
  const move = (to: number) => { setError(''); go(to) }

  async function submit(e: FormEvent) {
    e.preventDefault()
    if (step === 1) {
      if (!form.firstName.trim() || !form.lastName.trim()) { setError('Upišite ime i prezime.'); return }
      if (isContractor && !form.city) { setError('Odaberite grad.'); return }
      move(2)
      return
    }
    if (form.password.length < MIN_PASSWORD) { setError(`Lozinka mora imati najmanje ${MIN_PASSWORD} znakova.`); return }
    setBusy(true); setError('')
    try {
      await register({ ...form, city: isContractor ? form.city : null, role }) // klijent grad bira nakon registracije
    } catch (err) {
      setError((err as Error).message)
    } finally {
      setBusy(false)
    }
  }

  if (step === 0) return (
    <main className="choose-role">
      <div className="brand"><BrandMark />E Meštar</div>
      <div className="choose-role-body">
        <Steps step={1} of={3} />
        <h1 className="step-title">Kako ćete koristiti E&nbsp;Meštar?</h1>
        <div className="role-cards">
          {roles.map(r => (
            <button key={r.value} type="button" className="role-card" onClick={() => { setRole(r.value); move(1) }}>
              <span className="role-pic" style={{ background: sceneColor(r.scene) }}><Scene name={r.scene} /></span>
              <span className="role-text"><span><b>{r.title}</b>{r.text}</span><Icon name="next" width={2.4} /></span>
            </button>
          ))}
        </div>
        <p>Već imate račun? <Link className="auth-link" to="/prijava">Prijavite se</Link></p>
      </div>
    </main>
  )

  const long = form.password.length >= MIN_PASSWORD
  return (
    <AuthFrame scene={isContractor ? 'wall' : 'tap'}>
      <form key={step} className="auth-form" onSubmit={submit}>
        <Steps step={step + 1} of={3} disabled={busy} onBack={() => move(step - 1)} />
        <h1>{step === 2 ? 'Podaci za prijavu' : isContractor ? 'Predstavite se klijentima' : 'Kako se zovete?'}</h1>
        {step === 1 ? (
          <>
            <label className="field">Ime<input required autoFocus maxLength={100} autoComplete="given-name" value={form.firstName} onChange={set('firstName')} /></label>
            <label className="field">Prezime<input required maxLength={100} autoComplete="family-name" value={form.lastName} onChange={set('lastName')} /></label>
            {isContractor && (
              <div className="field" role="group" aria-label="Grad u kojem radite">Grad u kojem radite
                <div className="chips">
                  {cities.map(c => <button type="button" key={c} className={`chip ${form.city === c ? 'on' : ''}`} aria-pressed={form.city === c} onClick={() => setForm({ ...form, city: c })}>{c}</button>)}
                </div>
              </div>
            )}
          </>
        ) : (
          <>
            <label className="field">E-mail
              <input type="email" required autoFocus maxLength={200} autoComplete="email" value={form.email} onChange={set('email')} placeholder="ime@primjer.hr" />
              <span className="hint">Na ovu adresu šaljemo kod za potvrdu.</span>
            </label>
            <PasswordField label="Lozinka" required autoComplete="new-password" value={form.password} onChange={set('password')} />
            <div className={`rule ${long ? 'ok' : ''}`}><Icon name="check" size={18} />Najmanje {MIN_PASSWORD} znakova</div>
          </>
        )}
        {error && <div className="error" role="alert">{error}</div>}
        <button className="btn primary" disabled={busy}>{step === 1 ? 'Dalje' : busy ? 'Spremanje…' : 'Otvori račun'}</button>
      </form>
    </AuthFrame>
  )
}
