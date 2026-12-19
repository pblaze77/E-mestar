import { useEffect, useState } from 'react'
import { useInfiniteQuery, useQuery } from '@tanstack/react-query'
import { api } from './api'

/** Dio popisa koji vraća API; total postoji samo kod popisa s brojevima stranica. */
export interface Page<T> { items: T[]; hasMore: boolean; total?: number | null }

export const PAGE_SIZE = 10

/**
 * Popis s brojevima stranica (majstori, poslovi, razgovori). Promjena filtra, tj. adrese, vraća na prvu stranicu.
 * Adresa mora već sadržavati upitnik.
 */
export function usePages<T>(key: string, path: string, refetchInterval: number | false = false) {
  const [page, setPage] = useState(1)
  const [shownPath, setShownPath] = useState(path)
  if (shownPath !== path) { setShownPath(path); setPage(1) }
  const list = useQuery({
    queryKey: [key, 'pages', path, page],
    queryFn: () => api<Page<T>>(`${path}&skip=${(page - 1) * PAGE_SIZE}&take=${PAGE_SIZE}`),
    // do dolaska sljedeće stranice ostaje prethodna, ali samo ako vrijede isti filtri
    placeholderData: (previous, query) => query?.queryKey[2] === path ? previous : undefined,
    refetchInterval,
  })
  const total = list.data?.total ?? 0
  const pages = Math.max(1, Math.ceil(total / PAGE_SIZE))
  // popis se u međuvremenu skratio
  if (list.data && !list.isPlaceholderData && page > pages) setPage(pages)
  return { list, page, pages, total, setPage }
}

/** Vrijednost nakon kratke stanke u pisanju, da se popis ne dohvaća za svako slovo. */
export function useDebounced(value: string) {
  const [settled, setSettled] = useState(value)
  useEffect(() => {
    const timer = setTimeout(() => setSettled(value), 300)
    return () => clearTimeout(timer)
  }, [value])
  return settled
}

/** Brojevi za prikaz: prva, zadnja i one oko trenutne; null je preskočeni dio. */
export function pageNumbers(page: number, pages: number, around: number): (number | null)[] {
  const shown = Array.from({ length: pages }, (_, i) => i + 1).filter(n => n === 1 || n === pages || Math.abs(n - page) <= around)
  return shown.flatMap((n, i) => {
    const gap = i ? n - shown[i - 1] : 1
    return gap === 1 ? [n] : gap === 2 ? [n - 1, n] : [null, n]
  })
}

/**
 * Popis koji se učitava u dijelovima. Funkcija next iz dosad učitanih dijelova slaže parametar za sljedeći,
 * npr. beforeId=15. Adresa mora već sadržavati upitnik.
 */
export function usePaged<T>(queryKey: unknown[], path: string, next: (pages: Page<T>[]) => string, refetchInterval: number | false = false) {
  return useInfiniteQuery({
    queryKey,
    queryFn: ({ pageParam }) => api<Page<T>>(pageParam ? `${path}&${pageParam}` : path),
    initialPageParam: '',
    getNextPageParam: (last: Page<T>, pages: Page<T>[]) => last.hasMore ? next(pages) : undefined,
    refetchInterval,
  })
}

const lastPage = <T,>(pages: Page<T>[]) => pages[pages.length - 1].items

/** Poruke prije najstarije učitane (razgovor). */
export const beforeFirst = (pages: Page<{ id: number }>[]) => `beforeId=${lastPage(pages)[0].id}`

/** Učitava sljedeći dio kad korisnik dođe do kraja popisa. Nakon pogreške čeka da korisnik pokuša ponovno. */
export const loadNext = (list: { hasNextPage: boolean; isFetching: boolean; isFetchNextPageError: boolean; fetchNextPage: () => unknown }) => () => {
  if (list.hasNextPage && !list.isFetching && !list.isFetchNextPageError) list.fetchNextPage()
}
