import { dehydrate, hydrate, type DehydratedState, type QueryClient } from '@tanstack/react-query'
import type { User } from './api'

/*
 * Zadnji viđeni popisi pamte se u pregledniku, pa se pri otvaranju vide odmah, a novi podaci stižu u pozadini.
 * Pamte se samo popisi: razgovori, profili i fotografije ne. Zapis pripada jednom korisniku i jednoj izdanoj
 * inačici aplikacije, vrijedi jedan dan, a briše se pri odjavi.
 */
const KEY = 'erez.zadnje'
const DAY = 24 * 60 * 60 * 1000
const LISTS = new Set<unknown>(['categories', 'jobs', 'my-offers', 'conversations', 'contractors'])
const MAX_LISTS = 30

interface Saved { build: string; user: User; at: number; state: DehydratedState | null }

/** Podaci stariji od ovoga ostali su od prošlog otvaranja. */
export const openedAt = Date.now()

function read(): Saved | null {
  try {
    return JSON.parse(localStorage.getItem(KEY) ?? 'null') as Saved | null
  } catch { return null }
}

function write(saved: Saved) {
  try { localStorage.setItem(KEY, JSON.stringify(saved)) } catch { /* bez pohrane se popisi dohvaćaju kao i prije */ }
}

export function forgetLists() {
  try { localStorage.removeItem(KEY) } catch { /* pohrana nije dostupna */ }
}

/** Vraća korisnika koji je zadnji bio prijavljen i njegove popise. Vrijedi li prijava još, provjerava AuthProvider. */
export function restoreLists(qc: QueryClient): User | null {
  const saved = read()
  if (!saved) return null
  const { user } = saved
  if (saved.build !== __BUILD__ || Date.now() - saved.at > DAY || !user.emailConfirmed || (user.role === 'Client' && !user.city)) {
    forgetLists()
    return null
  }
  if (saved.state) hydrate(qc, saved.state, { defaultOptions: { queries: { gcTime: DAY } } })
  return user
}

/** Otvara zapis za prijavljenog korisnika; popisi drugog korisnika pritom nestaju. */
export function rememberUser(user: User) {
  const saved = read()
  const same = saved?.build === __BUILD__ && saved.user.id === user.id
  write({ build: __BUILD__, user, at: same ? saved.at : Date.now(), state: same ? saved.state : null })
}

/** Sprema popise malo nakon svake promjene. */
export function keepLists(qc: QueryClient, userId: number) {
  let timer: ReturnType<typeof setTimeout> | undefined
  function save() {
    timer = undefined
    const saved = read()
    if (saved?.user.id !== userId) return // odjava u drugoj kartici obrisala je zapis, pa se ne stvara ponovno
    const state = dehydrate(qc, {
      shouldDehydrateMutation: () => false,
      shouldDehydrateQuery: q => q.state.status === 'success' && LISTS.has(q.queryKey[0]) && Date.now() - q.state.dataUpdatedAt < DAY,
    })
    state.queries.sort((a, b) => b.state.dataUpdatedAt - a.state.dataUpdatedAt).splice(MAX_LISTS)
    write({ ...saved, at: Date.now(), state })
  }
  const stop = qc.getQueryCache().subscribe(e => {
    if (e.type === 'updated' && e.action.type === 'success' && LISTS.has(e.query.queryKey[0])) timer ??= setTimeout(save, 1000)
  })
  return () => { stop(); clearTimeout(timer) }
}
