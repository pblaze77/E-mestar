import { createContext, useCallback, useContext, useEffect, useState, type ReactNode } from 'react'
import { useQueryClient } from '@tanstack/react-query'
import { api, post, put, refreshSession, session, type AuthResponse, type Role, type User } from './api'
import { forgetLists, keepLists, rememberUser } from './cache'
import { isCity, type City } from './city'
import { clearPhotoFiles } from './photos'

interface RegisterData {
  firstName: string
  lastName: string
  email: string
  password: string
  /** Samo majstor; klijent grad bira nakon registracije. */
  city: City | null
  role: Role
}

interface AuthState {
  user: User | null
  loading: boolean
  /** Pri otvaranju poslužitelj nije odgovorio, pa se još ne zna vrijedi li sesija. */
  offline: boolean
  retry: () => Promise<void>
  /** Grad zapamćen uz račun; null dok ga klijent ne odabere nakon registracije. */
  city: City | null
  chooseCity: (city: City) => Promise<void>
  login: (email: string, password: string) => Promise<User>
  register: (data: RegisterData) => Promise<User>
  /** Nova lozinka kodom iz poruke; uspjeh ujedno prijavljuje. */
  resetPassword: (data: { email: string; code: string; newPassword: string }) => Promise<User>
  /** Odmah nakon registracije traži se kod iz poruke; klijent to može odgoditi. */
  askCode: boolean
  confirmLater: () => void
  /** Nakon promjene postavki. */
  updateUser: (user: User) => void
  logout: () => Promise<void>
  /** Trajno briše račun na poslužitelju i sve njegove podatke s ovog uređaja. */
  deleteAccount: () => Promise<void>
}

const AuthContext = createContext<AuthState | null>(null)

/** lastUser je korisnik zapamćen od prošlog otvaranja: njegovi se popisi vide odmah, dok se prijava provjerava. */
export function AuthProvider({ lastUser, children }: { lastUser: User | null; children: ReactNode }) {
  const qc = useQueryClient()
  const [user, setUser] = useState(lastUser)
  const [askCode, setAskCode] = useState(false)
  const [loading, setLoading] = useState(!lastUser)
  const [offline, setOffline] = useState(false)

  // Pri pokretanju se sesija obnavlja spremljenim refresh tokenom.
  const retry = useCallback(() => refreshSession()
    .then(r => {
      if (!r || (lastUser && r.user.id !== lastUser.id)) { forgetLists(); qc.clear() }
      setUser(r?.user ?? null); setOffline(false)
    }, () => setOffline(true)).finally(() => setLoading(false)), [qc, lastUser])
  useEffect(() => {
    void retry()
    return session.onExpired(() => { forgetLists(); setUser(null); qc.clear() })
  }, [qc, retry])
  const userId = user?.id
  useEffect(() => { if (user) rememberUser(user) }, [user])
  useEffect(() => userId ? keepLists(qc, userId) : undefined, [qc, userId])
  useEffect(() => {
    if (!offline) return
    const timer = setInterval(() => { void retry() }, 3000)
    return () => clearInterval(timer)
  }, [offline, retry])

  const start = async (r: AuthResponse, registered = false) => {
    await session.set(r)
    setAskCode(registered); setUser(r.user)
    return r.user
  }

  // Podaci prethodnog korisnika ne ostaju u memoriji.
  const forget = async () => {
    await session.set(null)
    forgetLists()
    setAskCode(false); setUser(null)
    qc.clear()
  }

  const value: AuthState = {
    user,
    loading,
    offline,
    retry,
    city: isCity(user?.city) ? user.city : null,
    chooseCity: async city => setUser(await put<User>('/auth/me/city', { city })),
    login: async (email, password) => start(await post<AuthResponse>('/auth/login', { email: email.trim(), password })),
    register: async data => start(await post<AuthResponse>('/auth/register', data), true),
    resetPassword: async data => start(await post<AuthResponse>('/auth/password/reset', data)),
    askCode,
    confirmLater: () => setAskCode(false),
    updateUser: setUser,
    logout: async () => {
      forgetLists()
      const refreshToken = await session.storedRefreshToken()
      try { await post('/auth/logout', { refreshToken }) } catch { /* odjava i bez veze s poslužiteljem */ }
      await forget()
    },
    deleteAccount: async () => {
      await api('/auth/me', { method: 'DELETE' })
      clearPhotoFiles()
      await forget()
    },
  }
  return <AuthContext.Provider value={value}>{children}</AuthContext.Provider>
}

export function useAuth() {
  const ctx = useContext(AuthContext)
  if (!ctx) throw new Error('useAuth mora biti unutar AuthProvidera')
  return ctx
}
