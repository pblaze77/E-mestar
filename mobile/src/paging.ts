import { useInfiniteQuery } from '@tanstack/react-query'
import { api } from './api'

/** Dio popisa koji vraća API. */
export interface Page<T> { items: T[]; hasMore: boolean }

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

/** Nastavak iza zadnjeg učitanog zapisa (popis poslova). */
export const afterLast = (pages: Page<{ id: number }>[]) => `beforeId=${lastPage(pages)[lastPage(pages).length - 1].id}`
/** Razgovori nakon zadnjeg učitanog, prema njegovoj zadnjoj poruci. */
export const afterLastMessage = (pages: Page<{ lastMessageId: number }>[]) => `beforeId=${lastPage(pages)[lastPage(pages).length - 1].lastMessageId}`
/** Nastavak prema broju učitanih zapisa (popis majstora). */
export const afterCount = (pages: Page<unknown>[]) => `skip=${pages.reduce((n, p) => n + p.items.length, 0)}`
/** Poruke prije najstarije učitane (razgovor). */
export const beforeFirst = (pages: Page<{ id: number }>[]) => `beforeId=${lastPage(pages)[0].id}`

/** Učitava sljedeći dio kad korisnik dođe do kraja popisa. Nakon pogreške čeka da korisnik pokuša ponovno. */
export const loadNext = (list: { hasNextPage: boolean; isFetching: boolean; isFetchNextPageError: boolean; fetchNextPage: () => unknown }) => () => {
  if (list.hasNextPage && !list.isFetching && !list.isFetchNextPageError) list.fetchNextPage()
}
