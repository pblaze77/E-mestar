import { Suspense, useEffect, useRef } from 'react'
import { Link, Outlet, useParams, useSearchParams } from 'react-router-dom'
import { plural, timeAgo } from '../api'
import { Avatar } from '../Avatar'
import { EmptyPage, Skeleton } from '../components'
import { useConversations } from '../conversations'
import { Pagination } from '../Pagination'
import { pageFrom } from '../paging'
import { useAuth } from '../useAuth'

/** Svi razgovori korisnika; nepročitani su istaknuti. Na širokom zaslonu otvoreni razgovor stoji desno od popisa. */
export default function ConversationsPage() {
  const { jobId, userId } = useParams()
  const { user } = useAuth()
  const [search, setSearch] = useSearchParams()
  const { list, page, pages, total, setPage } = useConversations(pageFrom(search))
  const shown = list.data?.items
  const scroller = useRef<HTMLDivElement>(null)

  // Stranica je i u adresi, pa povratak iz razgovora otvara isto mjesto na popisu.
  const address = page > 1 ? `stranica=${page}` : ''
  useEffect(() => {
    if (!jobId && search.toString() !== address) setSearch(address, { replace: true })
  }, [jobId, address, search, setSearch])
  useEffect(() => { scroller.current?.scrollTo(0, 0) }, [page])

  if (!jobId && shown?.length === 0) return (
    <>
      <div className="page-head"><h1>Poruke</h1></div>
      {user?.role === 'Contractor'
        ? <EmptyPage scene="wardrobe" title="Još nemate poruka" text="Razgovor se otvara čim klijent prihvati vašu ponudu."><Link to="/poslovi" className="btn primary">Pogledaj poslove</Link></EmptyPage>
        : <EmptyPage scene="tap" title="Još nemate poruka" text="Razgovor se otvara čim prihvatite ponudu majstora."><Link to="/zahtjevi/novi" className="btn primary">Objavi zahtjev</Link></EmptyPage>}
    </>
  )

  return (
    <div className={`messages ${jobId ? 'open' : ''}`}>
      <div className="messages-list" ref={scroller}>
        <div className="page-head"><h1>Poruke</h1>{total > 0 && <span className="eyebrow">{total} {plural(total, 'razgovor', 'razgovora', 'razgovora')}{pages > 1 && `, stranica ${page} od ${pages}`}</span>}</div>
        {list.isLoading && <Skeleton kind="rows" />}
        {list.error && <div className="error" role="alert">{(list.error as Error).message}</div>}
        {shown?.length === 0 && <div className="empty">Još nemate poruka.</div>}
        <div className="conversations">
          {shown?.map(c => {
            const open = String(c.jobRequestId) === jobId && String(c.withUserId) === userId
            return (
              <Link key={`${c.jobRequestId}-${c.withUserId}`} to={`/poruke/${c.jobRequestId}/${c.withUserId}`} state={{ name: c.withName, photoId: c.withPhotoId }} aria-current={open ? 'page' : undefined} className={`card conversation ${c.unread ? 'unread' : ''}`}>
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
            )
          })}
        </div>
        <Pagination page={page} pages={pages} total={total} setPage={setPage} />
      </div>
      <div className="messages-chat">
        {jobId ? <Suspense fallback={null}><Outlet key={`${jobId}-${userId}`} /></Suspense> : <p className="messages-none">{total > 0 ? 'Odaberite razgovor s popisa.' : 'Ovdje će se otvoriti razgovor.'}</p>}
      </div>
    </div>
  )
}
