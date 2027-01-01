import { useEffect, useLayoutEffect, useRef, useState, type FormEvent } from 'react'
import { Link, useLocation, useParams } from 'react-router-dom'
import { useQuery, useQueryClient } from '@tanstack/react-query'
import { api, eur, post, type Job, type Message, type Offer } from '../api'
import { Avatar } from '../Avatar'
import { ServiceIcon } from '../components'
import { LoadMore } from '../LoadMore'
import { PhotoStrip } from '../PhotoStrip'
import { beforeFirst, usePaged } from '../paging'
import { useAuth } from '../useAuth'
import { useRealtimeConnected } from '../useRealtimeConnected'

export default function ChatPage() {
  const { jobId, userId } = useParams()
  const { user } = useAuth()
  const qc = useQueryClient()
  const [text, setText] = useState('')
  const [error, setError] = useState('')
  const body = useRef<HTMLDivElement>(null)
  const fromBottom = useRef(0)
  const live = useRealtimeConnected()

  const job = useQuery({ queryKey: ['job', jobId], queryFn: () => api<Job>(`/jobs/${jobId}`) })
  const offers = useQuery({ queryKey: ['offers', jobId], queryFn: () => api<Offer[]>(`/jobs/${jobId}/offers`) })
  // Nove poruke stižu kroz SignalR; ako veza ne radi, poruke se dohvaćaju svakih 10 sekundi.
  const thread = usePaged<Message>(['messages', jobId, userId], `/jobs/${jobId}/messages?withUserId=${userId}`, beforeFirst, live ? false : 10_000)
  // Prvi dio sadrži najnovije poruke, a svaki sljedeći starije.
  const messages = thread.data && [...thread.data.pages].reverse().flatMap(p => p.items)
  const fromList = useLocation().state as { name?: string; photoId?: string | null } | null

  // Starije poruke dodaju se na vrh, a pogled ostaje na istoj poruci. Nova poruka na dnu pomiče razgovor do kraja.
  const firstId = messages?.[0]?.id
  const lastId = messages?.[messages.length - 1]?.id
  useLayoutEffect(() => {
    if (body.current) body.current.scrollTop = body.current.scrollHeight - fromBottom.current
  }, [firstId])
  useLayoutEffect(() => {
    if (body.current) body.current.scrollTop = body.current.scrollHeight
  }, [lastId])

  // Dohvat razgovora označava poruke pročitanima, pa treba osvježiti i broj nepročitanih u navigaciji.
  useEffect(() => {
    if (thread.dataUpdatedAt) void qc.invalidateQueries({ queryKey: ['conversations'] })
  }, [thread.dataUpdatedAt, qc])

  const other = Number(userId)
  const offer = offers.data?.find(o => o.contractorId === other || o.contractorId === user?.id)
  const accepted = offer?.status === 'Accepted'
  const otherName = job.data?.clientId === other ? job.data.clientName 
    : offer?.contractorName ?? messages?.find(m => m.senderId === other)?.senderName
      ?? fromList?.name ?? 'Sugovornik'
  const otherPhoto = job.data?.clientId === other ? job.data.clientPhotoId : offer?.contractorPhotoId ?? fromList?.photoId

  async function send(e: FormEvent) {
    e.preventDefault()
    const content = text.trim()
    if (!content) return
    setError('')
    setText('') // polje se prazni odmah, pa se ista poruka ne može poslati dvaput, a može se pisati sljedeća
    try {
      await post(`/jobs/${jobId}/messages`, { recipientId: other, content })
      qc.invalidateQueries({ queryKey: ['messages', jobId, userId] })
    } catch (err) {
      setError((err as Error).message)
      setText(typed => [content, typed].filter(Boolean).join(' '))
    }
  }

  return (
    <>
      <div className="eyebrow chat-back"><Link to="/poruke">← Poruke</Link></div>
      <div className="chat">
        <div className="chat-head">
          <Avatar name={otherName} photoId={otherPhoto} />
          <h2 style={{ fontSize: 17 }}>{otherName}</h2>
        </div>
        {job.data && (
          <div className="chat-job">
            <ServiceIcon name={job.data.serviceCategory} size={38} />
            <div>
              {user?.role === 'Client' ? <Link to={`/zahtjevi/${jobId}`}>{job.data.title}</Link> : <b>{job.data.title}</b>}
              <span>{offer ? `${accepted ? 'Prihvaćena ponuda' : 'Ponuda'}, ${eur(offer.price)}` : job.data.serviceCategory}</span>
            </div>
          </div>
        )}
        <div className="chat-body" ref={body} onScroll={e => { fromBottom.current = e.currentTarget.scrollHeight - e.currentTarget.scrollTop }}>
          {thread.error && <div className="error" role="alert">{(thread.error as Error).message}</div>}
          <LoadMore list={thread} label="Starije poruke" />
          {/* Sistemska poruka na početku razgovora; ne sprema se u bazu i ne broji kao nepročitana. */}
          {messages && !thread.hasNextPage && <div className="bubble system"><b>E Meštar</b>Broj telefona šaljete na vlastitu odgovornost.</div>}
          {messages?.map(m => (
            <div key={m.id} className={`bubble ${m.senderId === user?.id ? 'mine' : ''}`}>
              <PhotoStrip ids={m.photoIds} path="/messages/photos" label="Slika" />
              {m.content}
              <time dateTime={m.sentAt}>{new Date(m.sentAt).toLocaleTimeString('hr-HR', { hour: '2-digit', minute: '2-digit' })}</time>
            </div>
          ))}
        </div>
        {error && <div className="error" style={{ margin: '0 12px' }}>{error}</div>}
        {offers.data && !accepted ? <p className="chat-locked">Poruke su moguće tek kad klijent prihvati ponudu.</p> : <form className="chat-form" onSubmit={send}>
          <input aria-label="Poruka" placeholder="Napišite poruku" value={text} maxLength={2000} onChange={e => setText(e.target.value)} />
          <button className="btn primary" disabled={!text.trim()}>Pošalji</button>
        </form>}
      </div>
    </>
  )
}
