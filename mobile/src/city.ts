/** Gradovi u kojima platforma radi. */
export const cities = ['Zagreb', 'Split'] as const
export type City = typeof cities[number]
export const inCity: Record<City, string> = { Zagreb: 'u Zagrebu', Split: 'u Splitu' }
export const isCity = (value: unknown): value is City => cities.includes(value as City)
