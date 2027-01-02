import { Fragment, useCallback, useEffect, useState, type ReactNode } from 'react'
import { useQueryClient } from '@tanstack/react-query'
import { api, ApiError, post, put, refreshSession, session, type AuthResponse, type User } from './api'
import { forgetLists, keepLists, rememberUser } from './cache'
import { isCity } from './city'
import { EmptyPage } from './components'
import { AuthContext, type AuthState } from './useAuth'

const RETRY_MS = 3000

/** lastUser je korisnik zapamćen od prošlog otvaranja: njegovi se popisi vide odmah, dok se prijava provjerava. */
export function AuthProvider({ lastUser, children }: { lastUser: User | null; children: ReactNode }) {
  const qc = useQueryClient()
  const [user, setUser] = useState(lastUser)
  const [loading, setLoading] = useState(!lastUser)
  const [offline, setOffline] = useState(false)
  const [switches, setSwitches] = useState(0)

  // Pri učitavanju stranice sesija se obnavlja iz HttpOnly kolačića, ako postoji.
  // Kad poslužitelj ne odgovara, ne zna se je li korisnik prijavljen, pa se ne šalje na prijavu.
  const restore = useCallback(() => refreshSession()
    .then(r => {
      if (!r) { forgetLists(); qc.clear() }
      setUser(r?.user ?? null); setOffline(false); setLoading(false)
    }, err => {
      // 409: kolačić pripada drugom računu, pa je onSwitched već postavio njegova korisnika
      const switched = err instanceof ApiError && err.status === 409
      setOffline(!switched)
      if (switched) setLoading(false)
    }), [qc])
  useEffect(() => {
    if (lastUser) session.expect(lastUser.id)
    void restore()
    const offExpired = session.onExpired(() => { forgetLists(); setUser(null); qc.clear() })
    const offSwitched = session.onSwitched(u => { qc.clear(); setUser(u); setSwitches(n => n + 1) })
    return () => { offExpired(); offSwitched() }
  }, [qc, restore, lastUser])
  const userId = user?.id
  useEffect(() => { if (user) rememberUser(user) }, [user])
  useEffect(() => userId ? keepLists(qc, userId) : undefined, [qc, userId])
  useEffect(() => {
    if (!offline) return
    const timer = setInterval(() => { void restore() }, RETRY_MS)
    return () => clearInterval(timer)
  }, [offline, restore])

  const handle = (r: AuthResponse) => {
    session.set(r)
    setUser(r.user)
    return r.user
  }
  // Podaci i fotografije prethodnog korisnika ne smiju ostati u memoriji za sljedećeg.
  const forget = () => { session.set(null); forgetLists(); setUser(null); qc.clear() }

  const value: AuthState = {
    user,
    loading,
    city: isCity(user?.city) ? user.city : null,
    chooseCity: async city => setUser(await put<User>('/auth/me/city', { city })),
    login: async (email, password) => handle(await post<AuthResponse>('/auth/login', { email, password })),
    register: async (data) => handle(await post<AuthResponse>('/auth/register', data)),
    resetPassword: async (data) => handle(await post<AuthResponse>('/auth/password/reset', data)),
    updateUser: setUser,
    forget,
    logout: async () => {
      forgetLists() // odmah, da osvježavanje stranice usred odjave ne vrati korisnika
      try { await api('/auth/logout', { method: 'POST', keepalive: true }) } finally { forget() }
    },
  }
  if (offline) return (
    <main className="page" role="alert">
      <EmptyPage scene="door" title="Nema veze s poslužiteljem" text="Stranica će se sama otvoriti čim se veza vrati.">
        <button className="btn primary" onClick={() => { void restore() }}>Pokušaj ponovno</button>
      </EmptyPage>
    </main>
  )
  // Novi ključ zatvara sve što je prijašnji korisnik imao otvoreno.
  return <AuthContext.Provider value={value}><Fragment key={switches}>{children}</Fragment></AuthContext.Provider>
}
