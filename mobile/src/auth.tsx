import { createContext, useContext, useEffect, useState, type ReactNode } from 'react'
import { useQueryClient } from '@tanstack/react-query'
import { post, refreshSession, session, type AuthResponse, type User } from './api'

interface AuthState {
  user: User | null
  loading: boolean
  login: (email: string, password: string) => Promise<User>
  logout: () => Promise<void>
}

const AuthContext = createContext<AuthState | null>(null)

export function AuthProvider({ children }: { children: ReactNode }) {
  const qc = useQueryClient()
  const [user, setUser] = useState<User | null>(null)
  const [loading, setLoading] = useState(true)

  // Pri pokretanju se sesija obnavlja spremljenim refresh tokenom.
  useEffect(() => {
    refreshSession().then(r => setUser(r?.user ?? null)).finally(() => setLoading(false))
    return session.onExpired(() => { setUser(null); qc.clear() })
  }, [qc])

  const value: AuthState = {
    user,
    loading,
    login: async (email, password) => {
      const r = await post<AuthResponse>('/auth/login', { email: email.trim(), password })
      await session.set(r)
      setUser(r.user)
      return r.user
    },
    logout: async () => {
      const refreshToken = await session.storedRefreshToken()
      try { await post('/auth/logout', { refreshToken }) } catch { /* odjava i bez veze s poslužiteljem */ }
      await session.set(null)
      setUser(null)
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
