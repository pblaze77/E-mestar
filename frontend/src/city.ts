/** Gradovi u kojima platforma radi. */
export const cities = ['Zagreb', 'Split'] as const
export type City = typeof cities[number]
export const inCity: Record<City, string> = { Zagreb: 'u Zagrebu', Split: 'u Splitu' }
export const isCity = (value: unknown): value is City => cities.includes(value as City)

const KEY = 'emestar.grad'

/** Odabir vrijedi za jednu prijavu: preživi osvježavanje stranice, a pri novoj prijavi bira se ponovno. */
export const cityStore = {
  load(userId: number): City | null {
    try {
      const saved = JSON.parse(localStorage.getItem(KEY) ?? 'null') as { userId: number; city: unknown } | null
      return saved?.userId === userId && isCity(saved.city) ? saved.city : null
    } catch {
      return null
    }
  },
  save(userId: number, city: City) {
    try { localStorage.setItem(KEY, JSON.stringify({ userId, city })) } catch { /* bez pohrane odabir vrijedi do osvježavanja */ }
  },
  clear() {
    try { localStorage.removeItem(KEY) } catch { /* pohrana nije dostupna */ }
  },
}
