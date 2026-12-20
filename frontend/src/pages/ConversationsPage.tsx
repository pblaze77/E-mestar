import { useEffect } from 'react'
import { Link, useSearchParams } from 'react-router-dom'
import { plural, timeAgo } from '../api'
import { Avatar } from '../Avatar'
import { useConversations } from '../conversations'
import { Pagination } from '../Pagination'
import { pageFrom } from '../paging'

/** Svi razgovori korisnika; nepročitani su istaknuti. */
export default function ConversationsPage() {
  const [search, setSearch] = useSearchParams()
  const { list, page, pages, total, setPage } = useConversations(pageFrom(search))
  const shown = list.data?.items

  // Stranica je i u adresi, pa povratak iz razgovora otvara isto mjesto na popisu.
  const address = page > 1 ? `stranica=${page}` : ''
  useEffect(() => {
    if (search.toString() !== address) setSearch(address, { replace: true })
  }, [address, search, setSearch])

  return (
    <div style={{ maxWidth: 760, margin: '0 auto' }}>
      <div className="page-head"><h1>Poruke</h1>{total > 0 && <span className="eyebrow">{total} {plural(total, 'razgovor', 'razgovora', 'razgovora')}{pages > 1 && `, stranica ${page} od ${pages}`}</span>}</div>
      {list.isLoading && <p>Učitavanje…</p>}
      {list.error && <div className="error" role="alert">{(list.error as Error).message}</div>}
      {shown?.length === 0 && <div className="empty">Još nemate poruka.</div>}
      <div style={{ display: 'flex', flexDirection: 'column', gap: 10 }}>
        {shown?.map(c => (
          <Link key={`${c.jobRequestId}-${c.withUserId}`} to={`/poruke/${c.jobRequestId}/${c.withUserId}`} state={{ name: c.withName, photoId: c.withPhotoId }} className={`card conversation ${c.unread ? 'unread' : ''}`}>
            <Avatar name={c.withName} photoId={c.withPhotoId} />
            <div className="conversation-text">
              <div className="row"><h3>{c.withName}</h3><span className="meta">{timeAgo(c.lastAt)}</span></div>
              <span className="meta">{c.jobTitle}</span>
              <div className="row">
                <p className="desc">{c.lastFromMe && 'Vi: '}{c.lastMessage}</p>
                {c.unread > 0 && <span className="badge" aria-label={`Nepročitano: ${c.unread}`}>{c.unread}</span>}
              </div>
            </div>
          </Link>
        ))}
      </div>
      <Pagination page={page} pages={pages} total={total} setPage={setPage} />
    </div>
  )
}
