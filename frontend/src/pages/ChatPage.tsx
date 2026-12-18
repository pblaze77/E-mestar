import { useEffect, useRef, useState, type FormEvent } from 'react'
import { Link, useParams } from 'react-router-dom'
import { useQuery, useQueryClient } from '@tanstack/react-query'
import { api, eur, post, type Job, type Message, type Offer } from '../api'
import { useAuth } from '../useAuth'
import { useRealtimeConnected } from '../useRealtimeConnected'

export default function ChatPage() {
  const { jobId, userId } = useParams()
  const { user } = useAuth()
  const qc = useQueryClient()
  const [text, setText] = useState('')
  const [error, setError] = useState('')
  const end = useRef<HTMLDivElement>(null)
  const live = useRealtimeConnected()

  const job = useQuery({ queryKey: ['job', jobId], queryFn: () => api<Job>(`/jobs/${jobId}`) })
  const offers = useQuery({ queryKey: ['offers', jobId], queryFn: () => api<Offer[]>(`/jobs/${jobId}/offers`) })
  const thread = useQuery({
    queryKey: ['messages', jobId, userId],
    queryFn: () => api<Message[]>(`/jobs/${jobId}/messages?withUserId=${userId}`),
    // Nove poruke stižu kroz SignalR; ako veza ne radi, poruke se dohvaćaju svakih 10 sekundi.
    refetchInterval: live ? false : 10_000,
  })

  useEffect(() => { end.current?.scrollIntoView({ block: 'end' }) }, [thread.data?.length])

  // Dohvat razgovora označava poruke pročitanima, pa treba osvježiti i broj nepročitanih u navigaciji.
  useEffect(() => {
    if (thread.dataUpdatedAt) void qc.invalidateQueries({ queryKey: ['conversations'] })
  }, [thread.dataUpdatedAt, qc])

  const other = Number(userId)
  const offer = offers.data?.find(o => o.contractorId === other || o.contractorId === user?.id)
  const otherName = job.data?.clientId === other ? job.data.clientName 
    : offer?.contractorName ?? thread.data?.find(m => m.senderId === other)?.senderName ?? 'Sugovornik'

  async function send(e: FormEvent) {
    e.preventDefault()
    if (!text.trim()) return
    setError('')
    try {
      await post(`/jobs/${jobId}/messages`, { recipientId: other, content: text })
      setText('')
      qc.invalidateQueries({ queryKey: ['messages', jobId, userId] })
    } catch (err) {
      setError((err as Error).message)
    }
  }

  return (
    <div style={{ maxWidth: 760, margin: '0 auto' }}>
      <div className="eyebrow" style={{ marginBottom: 12 }}><Link to="/poruke">← Poruke</Link></div>
      <div className="chat">
        <div className="chat-head">
          <div className="avatar">{otherName.split(' ').map(s => s[0]).join('')}</div>
          <div>
            <h1 style={{ fontSize: 17 }}>{otherName}</h1>
            <span className="meta" style={{ fontSize: 13, color: 'var(--muted)' }}>
              {user?.role === 'Client' ? <Link to={`/zahtjevi/${jobId}`}>{job.data?.title}</Link> : job.data?.title}{offer ? ` · ponuda ${eur(offer.price)}` : ''}
            </span>
          </div>
        </div>
        <div className="chat-body">
          {thread.error && <div className="error" role="alert">{(thread.error as Error).message}</div>}
          {thread.data?.length === 0 && <div className="meta" style={{ textAlign: 'center', color: 'var(--muted)' }}>Još nema poruka.</div>}
          {thread.data?.map(m => (
            <div key={m.id} className={`bubble ${m.senderId === user?.id ? 'mine' : ''}`}>
              {m.content}
              <time dateTime={m.sentAt}>{new Date(m.sentAt).toLocaleTimeString('hr-HR', { hour: '2-digit', minute: '2-digit' })}</time>
            </div>
          ))}
          <div ref={end} />
        </div>
        {error && <div className="error" style={{ margin: '0 12px' }}>{error}</div>}
        <form className="chat-form" onSubmit={send}>
          <input aria-label="Poruka" placeholder="Napišite poruku" value={text} maxLength={2000} onChange={e => setText(e.target.value)} />
          <button className="btn primary" disabled={!text.trim()}>Pošalji</button>
        </form>
      </div>
    </div>
  )
}
