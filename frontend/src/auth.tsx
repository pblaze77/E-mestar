import { useEffect, useState, type ReactNode } from 'react'
import { useQueryClient } from '@tanstack/react-query'
import { post, refreshSession, session, type AuthResponse, type User } from './api'
import { cityStore, isCity, type City } from './city'
import { AuthContext, type AuthState } from './useAuth'

export function AuthProvider({ children }: { children: ReactNode }) {
  const qc = useQueryClient()
  const [user, setUser] = useState<User | null>(null)
  const [city, setCity] = useState<City | null>(null)
  const [loading, setLoading] = useState(true)

  // Pri učitavanju stranice sesija se obnavlja iz HttpOnly kolačića, ako postoji.
  useEffect(() => {
    refreshSession().then(r => { setUser(r?.user ?? null); setCity(r ? cityStore.load(r.user.id) : null) }).finally(() => setLoading(false))
    return session.onExpired(() => { setUser(null); qc.clear() })
  }, [qc])

  // Pri svakoj prijavi klijent ponovno bira grad, a pri registraciji ga je već odabrao.
  const handle = (r: AuthResponse, chosen: City | null = null) => {
    session.set(r)
    if (chosen) cityStore.save(r.user.id, chosen)
    else cityStore.clear()
    setCity(chosen); setUser(r.user)
    return r.user
  }
  // Podaci i fotografije prethodnog korisnika ne smiju ostati u memoriji za sljedećeg.
  const forget = () => { session.set(null); cityStore.clear(); setCity(null); setUser(null); qc.clear() }

  const value: AuthState = {
    user,
    loading,
    city,
    chooseCity: c => { if (user) cityStore.save(user.id, c); setCity(c) },
    login: async (email, password) => handle(await post<AuthResponse>('/auth/login', { email, password })),
    register: async (data) => handle(await post<AuthResponse>('/auth/register', data), isCity(data.city) ? data.city : null),
    resetPassword: async (data) => handle(await post<AuthResponse>('/auth/password/reset', data)),
    updateUser: setUser,
    logout: async () => {
      try { await post('/auth/logout') } finally { forget() }
    },
  }
  return <AuthContext.Provider value={value}>{children}</AuthContext.Provider>
}
