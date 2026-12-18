import { Link } from 'react-router-dom'
import { timeAgo } from '../api'
import { useConversations } from '../conversations'
import { LoadMore } from '../LoadMore'

/** Svi razgovori korisnika; nepročitani su istaknuti. */
export default function ConversationsPage() {
  const list = useConversations()
  const shown = list.data?.pages.flatMap(p => p.items)
  return (
    <div style={{ maxWidth: 760, margin: '0 auto' }}>
      <div className="page-head"><h1>Poruke</h1></div>
      {list.isLoading && <p>Učitavanje…</p>}
      {list.error && <div className="error" role="alert">{(list.error as Error).message}</div>}
      {shown?.length === 0 && <div className="empty">Još nemate poruka.</div>}
      <div style={{ display: 'flex', flexDirection: 'column', gap: 10 }}>
        {shown?.map(c => (
          <Link key={`${c.jobRequestId}-${c.withUserId}`} to={`/poruke/${c.jobRequestId}/${c.withUserId}`} state={{ name: c.withName }} className={`card conversation ${c.unread ? 'unread' : ''}`}>
            <div className="avatar">{c.withName.split(' ').map(s => s[0]).join('')}</div>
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
      <LoadMore list={list} />
    </div>
  )
}
