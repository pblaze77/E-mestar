import { dehydrate, hydrate, type DehydratedState, type QueryClient } from '@tanstack/react-query'
import { File, Paths } from 'expo-file-system'
import { API_URL, type User } from './api'

/*
 * Zadnji viđeni popisi pamte se na uređaju, pa se pri otvaranju vide odmah, a novi podaci stižu u pozadini.
 * Pamte se samo popisi: razgovori, profili i fotografije ne. Zapis pripada jednom korisniku i jednom
 * poslužitelju, vrijedi jedan dan, a briše se pri odjavi.
 */
/** Povećati kad se promijeni oblik podataka na nekom od zapamćenih popisa. */
const BUILD = `1 ${API_URL}`
const file = () => new File(Paths.cache, 'zadnje.json')
const DAY = 24 * 60 * 60 * 1000
const LISTS = new Set<unknown>(['categories', 'jobs', 'my-offers', 'conversations', 'contractors'])
const MAX_LISTS = 30

interface Saved { build: string; user: User; at: number; state: DehydratedState | null }

function read(): Saved | null {
  try {
    const f = file()
    return f.exists ? JSON.parse(f.textSync()) as Saved : null
  } catch { return null }
}

function write(saved: Saved) {
  try { file().write(JSON.stringify(saved)) } catch { /* bez pohrane se popisi dohvaćaju kao i prije */ }
}

export function forgetLists() {
  try {
    const f = file()
    if (f.exists) f.delete()
  } catch { /* pohrana nije dostupna */ }
}

/** Vraća korisnika koji je zadnji bio prijavljen i njegove popise. Vrijedi li prijava još, provjerava AuthProvider. */
export function restoreLists(qc: QueryClient): User | null {
  const saved = read()
  if (!saved) return null
  const { user } = saved
  if (saved.build !== BUILD || Date.now() - saved.at > DAY || !user.emailConfirmed || (user.role === 'Client' && !user.city)) {
    forgetLists()
    return null
  }
  if (saved.state) hydrate(qc, saved.state, { defaultOptions: { queries: { gcTime: DAY } } })
  return user
}

/** Otvara zapis za prijavljenog korisnika; popisi drugog korisnika pritom nestaju. */
export function rememberUser(user: User) {
  const saved = read()
  const same = saved?.build === BUILD && saved.user.id === user.id
  write({ build: BUILD, user, at: same ? saved.at : Date.now(), state: same ? saved.state : null })
}

/** Sprema popise malo nakon svake promjene. */
export function keepLists(qc: QueryClient, userId: number) {
  let timer: ReturnType<typeof setTimeout> | undefined
  function save() {
    timer = undefined
    const saved = read()
    if (saved?.user.id !== userId) return // odjava je obrisala zapis, pa se ne stvara ponovno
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
