import { Link, Navigate } from 'react-router-dom'
import { AuthFrame } from '../AuthFrame'
import { ConfirmEmail } from '../ConfirmEmail'
import { useAuth } from '../useAuth'

/** Potvrda e-maila nakon registracije. Majstor bez nje ne može dalje, a klijent može razgledati i potvrditi kasnije. */
export default function ConfirmEmailPage() {
  const { user, loading, logout } = useAuth()
  if (loading) return null
  if (!user) return <Navigate to="/prijava" replace />
  if (user.emailConfirmed) return <Navigate to={user.role === 'Contractor' ? '/moj-profil' : '/'} replace />
  return (
    <AuthFrame>
      <div className="auth-form">
        <h1>Potvrdite e-mail</h1>
        <ConfirmEmail />
        <div className="chips" style={{ justifyContent: 'center', gap: 20 }}>
          {user.role === 'Client' && <Link to="/">Potvrdit ću kasnije</Link>}
          <button type="button" className="link" onClick={() => { void logout() }}>Odjava</button>
        </div>
      </div>
    </AuthFrame>
  )
}
