import { useState } from 'react'
import { Navigate, useLocation, useNavigate } from 'react-router-dom'
import { BrandMark } from '../App'
import { cities, inCity, type City } from '../city'
import { useAuth } from '../useAuth'

/** Crteži: zagrebačka katedrala i zvonik svetog Duje. */
const landmark: Record<City, string> = {
  Zagreb: 'M4 44V22l6-15 6 15v22M28 44V22l6-15 6 15v22M16 44V29l6-6 6 6v15M10 7V3M34 7V3M19 44v-6a3 3 0 0 1 6 0v6M10 26v5M34 26v5M1 44h42',
  Split: 'M15 44V15h14v29M13 15h18M17 15V9h10v6M17 9l5-6 5 6M15 25h14M15 35h14M20 25v-4a2 2 0 0 1 4 0v4M20 35v-4a2 2 0 0 1 4 0v4M20 44v-4a2 2 0 0 1 4 0v4M1 44q2.5-3 5 0t5 0M33 44q2.5-3 5 0t5 0',
}

/** Klijent nakon registracije bira grad, koji se pamti uz račun; prema njemu vidi majstore i objavljuje zahtjeve. */
export default function CityPage() {
  const { user, loading, chooseCity } = useAuth()
  const navigate = useNavigate()
  const [error, setError] = useState('')
  const [busy, setBusy] = useState(false)
  const from = (useLocation().state as { from?: string } | null)?.from
  if (loading) return null
  if (!user) return <Navigate to="/prijava" replace />
  if (user.role !== 'Client') return <Navigate to="/" replace />

  async function choose(c: City) {
    setBusy(true); setError('')
    try {
      await chooseCity(c)
      navigate(from ?? '/', { replace: true })
    } catch (err) {
      setError((err as Error).message); setBusy(false)
    }
  }

  return (
    <div className="auth-wrap">
      <div className="auth-card" style={{ maxWidth: 520 }}>
        <div className="brand"><BrandMark />E Meštar</div>
        <div style={{ display: 'flex', flexDirection: 'column', gap: 8 }}>
          <h1>U kojem ste gradu, {user.firstName}?</h1>
          <p>Prikazat ćemo vam majstore iz tog grada. Grad možete promijeniti u bilo kojem trenutku.</p>
        </div>
        {error && <div className="error" role="alert">{error}</div>}
        <div className="seg">
          {cities.map(c => (
            <button key={c} type="button" className="city-card" aria-label={c} disabled={busy} onClick={() => { void choose(c) }}>
              <svg width="84" height="88" viewBox="0 0 44 46" fill="none" stroke="currentColor" strokeWidth="1.6" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true"><path d={landmark[c]} /></svg>
              <b>{c}</b>
              <span>Majstori {inCity[c]}</span>
            </button>
          ))}
        </div>
      </div>
    </div>
  )
}
