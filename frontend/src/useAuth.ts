import { createContext, useContext } from 'react'
import type { User } from './api'
import type { City } from './city'

export interface AuthState {
  user: User | null
  loading: boolean
  /** Grad zapamćen uz račun; null dok ga klijent ne odabere nakon registracije. */
  city: City | null
  chooseCity: (city: City) => Promise<void>
  login: (email: string, password: string) => Promise<User>
  register: (data: Record<string, unknown>) => Promise<User>
  /** Nova lozinka kodom iz poruke; uspjeh ujedno prijavljuje. */
  resetPassword: (data: { email: string; code: string; newPassword: string }) => Promise<User>
  /** Nakon promjene postavki. */
  updateUser: (user: User) => void
  logout: () => Promise<void>
  /** Briše sesiju i sve zapamćene podatke s ovog uređaja, bez poziva poslužitelju. */
  forget: () => void
}

export const AuthContext = createContext<AuthState | null>(null)

export function useAuth() {
  const ctx = useContext(AuthContext)
  if (!ctx) throw new Error('useAuth mora biti unutar AuthProvidera')
  return ctx
}
