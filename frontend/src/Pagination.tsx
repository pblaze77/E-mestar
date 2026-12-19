import { PAGE_SIZE, pageNumbers } from './paging'

interface Props { page: number; pages: number; total: number; setPage: (page: number) => void }

/** Brojevi stranica ispod popisa; ne prikazuju se kad sve stane na jednu stranicu. */
export function Pagination({ page, pages, total, setPage }: Props) {
  if (pages === 1) return null
  const go = (n: number) => { setPage(n); window.scrollTo(0, 0) }
  return (
    <nav className="pagination" aria-label="Stranice">
      <div>
        <button type="button" disabled={page === 1} onClick={() => go(page - 1)}>Prethodna</button>
        {pageNumbers(page, pages, 1).map((n, i) => n === null
          ? <span key={`razmak-${i}`}>…</span>
          : <button key={n} type="button" aria-label={`Stranica ${n}`} aria-current={n === page ? 'page' : undefined} onClick={() => go(n)}>{n}</button>)}
        <button type="button" disabled={page === pages} onClick={() => go(page + 1)}>Sljedeća</button>
      </div>
      <span>Prikazano {(page - 1) * PAGE_SIZE + 1}–{Math.min(page * PAGE_SIZE, total)} od {total}</span>
    </nav>
  )
}
