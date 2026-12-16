import { createContext, useContext, useEffect, useState, type ReactNode } from 'react'
import { useQueryClient } from '@tanstack/react-query'
import { post, refreshSession, session, type AuthResponse, type User } from './api'

interface AuthState {
  user: User | null
  loading: boolean
  login: (email: string, password: string) => Promise<User>
  register: (data: Record<string, unknown>) => Promise<User>
  logout: () => Promise<void>
}

const AuthContext = createContext<AuthState | null>(null)

export function AuthProvider({ children }: { children: ReactNode }) {
  const qc = useQueryClient()
  const [user, setUser] = useState<User | null>(null)
  const [loading, setLoading] = useState(true)

  // Pri učitavanju stranice sesija se obnavlja iz HttpOnly kolačića, ako postoji.
  useEffect(() => {
    refreshSession().then(r => setUser(r?.user ?? null)).finally(() => setLoading(false))
    return session.onExpired(() => { setUser(null); qc.clear() })
  }, [qc])

  const handle = (r: AuthResponse) => { session.set(r); setUser(r.user); return r.user }
  // Podaci i fotografije prethodnog korisnika ne smiju ostati u memoriji za sljedećeg.
  const forget = () => { session.set(null); setUser(null); qc.clear() }

  const value: AuthState = {
    user,
    loading,
    login: async (email, password) => handle(await post<AuthResponse>('/auth/login', { email, password })),
    register: async (data) => handle(await post<AuthResponse>('/auth/register', data)),
    logout: async () => {
      try { await post('/auth/logout') } finally { forget() }
    },
  }
  return <AuthContext.Provider value={value}>{children}</AuthContext.Provider>
}

export function useAuth() {
  const ctx = useContext(AuthContext)
  if (!ctx) throw new Error('useAuth mora biti unutar AuthProvidera')
  return ctx
}
