import { createContext, useContext, useEffect, useState, type ReactNode } from 'react'
import { useQueryClient } from '@tanstack/react-query'
import { post, refreshSession, session, type AuthResponse, type User } from './api'
import { cityStore, type City } from './city'

interface AuthState {
  user: User | null
  loading: boolean
  /** Grad koji je klijent odabrao nakon prijave; null dok nije odabran. */
  city: City | null
  chooseCity: (city: City) => void
  login: (email: string, password: string) => Promise<User>
  /** Nakon promjene postavki. */
  updateUser: (user: User) => void
  logout: () => Promise<void>
}

const AuthContext = createContext<AuthState | null>(null)

export function AuthProvider({ children }: { children: ReactNode }) {
  const qc = useQueryClient()
  const [user, setUser] = useState<User | null>(null)
  const [city, setCity] = useState<City | null>(null)
  const [loading, setLoading] = useState(true)

  // Pri pokretanju se sesija obnavlja spremljenim refresh tokenom.
  useEffect(() => {
    refreshSession().then(async r => {
      const saved = r ? await cityStore.load(r.user.id) : null
      setCity(saved); setUser(r?.user ?? null)
    }).finally(() => setLoading(false))
    return session.onExpired(() => { setUser(null); qc.clear() })
  }, [qc])

  const value: AuthState = {
    user,
    loading,
    city,
    chooseCity: c => { if (user) void cityStore.save(user.id, c); setCity(c) },
    login: async (email, password) => {
      const r = await post<AuthResponse>('/auth/login', { email: email.trim(), password })
      await session.set(r)
      await cityStore.clear() // pri svakoj prijavi klijent ponovno bira grad
      setCity(null); setUser(r.user)
      return r.user
    },
    updateUser: setUser,
    logout: async () => {
      const refreshToken = await session.storedRefreshToken()
      try { await post('/auth/logout', { refreshToken }) } catch { /* odjava i bez veze s poslužiteljem */ }
      await session.set(null)
      await cityStore.clear()
      setCity(null); setUser(null)
      qc.clear() // podaci prethodnog korisnika ne ostaju u memoriji
    },
  }
  return <AuthContext.Provider value={value}>{children}</AuthContext.Provider>
}

export function useAuth() {
  const ctx = useContext(AuthContext)
  if (!ctx) throw new Error('useAuth mora biti unutar AuthProvidera')
  return ctx
}
