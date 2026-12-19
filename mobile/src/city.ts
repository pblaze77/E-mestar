import * as SecureStore from 'expo-secure-store'

/** Gradovi u kojima platforma radi. */
export const cities = ['Zagreb', 'Split'] as const
export type City = typeof cities[number]
export const inCity: Record<City, string> = { Zagreb: 'u Zagrebu', Split: 'u Splitu' }
const isCity = (value: unknown): value is City => cities.includes(value as City)

const KEY = 'emestar.grad'

/** Odabir vrijedi za jednu prijavu: preživi zatvaranje aplikacije, a pri novoj prijavi bira se ponovno. */
export const cityStore = {
  async load(userId: number): Promise<City | null> {
    try {
      const saved = JSON.parse((await SecureStore.getItemAsync(KEY)) ?? 'null') as { userId: number; city: unknown } | null
      return saved?.userId === userId && isCity(saved.city) ? saved.city : null
    } catch {
      return null
    }
  },
  save: (userId: number, city: City) => SecureStore.setItemAsync(KEY, JSON.stringify({ userId, city })).catch(() => {}),
  clear: () => SecureStore.deleteItemAsync(KEY).catch(() => {}),
}
