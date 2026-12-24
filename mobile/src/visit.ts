import type { MyOffer } from './api'

const dayShort = ['ned', 'pon', 'uto', 'sri', 'čet', 'pet', 'sub']
const dayNames = ['Nedjelja', 'Ponedjeljak', 'Utorak', 'Srijeda', 'Četvrtak', 'Petak', 'Subota']
const two = (n: number) => String(n).padStart(2, '0')

export const visitTime = (iso: string) => { const d = new Date(iso); return `${two(d.getHours())}:${two(d.getMinutes())}` }

/** Termin za prikaz, npr. „pon, 4. 1. u 09:30”. */
export const visitText = (iso: string) => {
  const d = new Date(iso)
  return `${dayShort[d.getDay()]}, ${d.getDate()}. ${d.getMonth() + 1}. u ${visitTime(iso)}`
}

/** Naslov dana u popisu termina: Danas, Sutra ili npr. „Ponedjeljak, 4. 1.”. */
export function visitDay(iso: string) {
  const d = new Date(iso)
  const tomorrow = new Date()
  tomorrow.setDate(tomorrow.getDate() + 1)
  if (d.toDateString() === new Date().toDateString()) return 'Danas'
  if (d.toDateString() === tomorrow.toDateString()) return 'Sutra'
  return `${dayNames[d.getDay()]}, ${d.getDate()}. ${d.getMonth() + 1}.`
}

/** Poslovi u izvršenju po danima dolaska; oni bez termina su na kraju. */
export function groupVisits(offers: MyOffer[]) {
  const jobs = offers.filter(o => o.status === 'Accepted' && o.jobStatus === 'InProgress')
    .sort((a, b) => (a.visitAt ? Date.parse(a.visitAt) : Infinity) - (b.visitAt ? Date.parse(b.visitAt) : Infinity) || a.id - b.id)
  const groups: { title: string; data: MyOffer[] }[] = []
  for (const o of jobs) {
    const title = o.visitAt ? visitDay(o.visitAt) : 'Bez termina'
    const last = groups[groups.length - 1]
    if (last?.title === title) last.data.push(o)
    else groups.push({ title, data: [o] })
  }
  return groups
}

export const mapUrl = (address: string, city: string) =>
  `https://www.google.com/maps/search/?api=1&query=${encodeURIComponent(`${address}, ${city}`)}`
