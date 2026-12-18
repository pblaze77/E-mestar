interface Props {
  list: { hasNextPage: boolean; isFetchingNextPage: boolean; isFetchNextPageError: boolean; fetchNextPage: () => unknown }
  label?: string
}

/** Gumb za sljedeći dio popisa; ne prikazuje se kad je sve učitano. */
export function LoadMore({ list, label = 'Učitaj još' }: Props) {
  if (!list.hasNextPage) return null
  return (
    <div className="load-more">
      {list.isFetchNextPageError && <span className="error" role="alert">Učitavanje nije uspjelo. Pokušajte ponovno.</span>}
      <button type="button" className="btn small" disabled={list.isFetchingNextPage} onClick={() => list.fetchNextPage()}>
        {list.isFetchingNextPage ? 'Učitavanje…' : label}
      </button>
    </div>
  )
}
