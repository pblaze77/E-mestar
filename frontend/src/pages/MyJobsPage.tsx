import { useState } from 'react'
import { Link } from 'react-router-dom'
import { useQuery } from '@tanstack/react-query'
import { api, offersText, paymentText, statusLabel, timeAgo, urgencyLabel, type Job } from '../api'
import { visitText } from '../visit'
import { useAuth } from '../useAuth'

export default function MyJobsPage() {
  const { user } = useAuth()
  const [tab, setTab] = useState<'active' | 'done'>('active')
  const { data: jobs = [], isLoading, error } = useQuery({ queryKey: ['jobs', 'mine'], queryFn: () => api<Job[]>('/jobs/mine') })

  const active = jobs.filter(j => j.status === 'Open' || j.status === 'InProgress')
  const done = jobs.filter(j => j.status === 'Completed' || j.status === 'Cancelled')
  const shown = tab === 'active' ? active : done

  return (
    <>
      <div className="page-head">
        <div>
          <div className="eyebrow">Pozdrav, {user?.firstName}</div>
          <h1>Moji zahtjevi</h1>
        </div>
        <Link to="/zahtjevi/novi" className="btn primary">+ Novi zahtjev</Link>
      </div>
      <div className="chips" style={{ marginBottom: 18 }}>
        <button className={`chip ${tab === 'active' ? 'on' : ''}`} onClick={() => setTab('active')}>Aktivni ({active.length})</button>
        <button className={`chip ${tab === 'done' ? 'on' : ''}`} onClick={() => setTab('done')}>Završeni ({done.length})</button>
      </div>
      {isLoading && <p>Učitavanje…</p>}
      {error && <div className="error">{(error as Error).message}</div>}
      {!isLoading && !error && shown.length === 0 && <div className="empty">Ovdje još nema zahtjeva.</div>}
      <div className="grid">
        {shown.map(j => (
          <article key={j.id} className="card">
            <div className="row">
              <span className="tag">{j.serviceCategory}</span>
              <span className="meta">{timeAgo(j.createdAt)}</span>
            </div>
            <h3>{j.title}</h3>
            <span className="meta">{j.city} · {urgencyLabel[j.urgency]} · {statusLabel[j.status]}</span>
            <span className="meta">{paymentText(j.paymentMethod)}</span>
            {j.status === 'InProgress' && (j.proposedVisitAt && !j.visitProposedByClient
              ? <span style={{ color: 'var(--warn)', fontWeight: 600 }}>Majstor predlaže novi termin</span>
              : <span>{j.visitAt ? <>Dolazak: <b>{visitText(j.visitAt)}</b></> : 'Termin još nije dogovoren'}</span>)}
            <div className="card-foot">
              {j.status === 'Open' && j.isDirect && !j.offerCount
                ? j.directDeclined
                  ? <span style={{ fontWeight: 600, color: 'var(--warn)' }}>Majstor ga ne može preuzeti</span>
                  : <span className="meta">Poslano samo: {j.directContractorName}</span>
                : j.status === 'Open'
                ? <span style={{ fontWeight: 600, color: j.offerCount ? 'var(--ok)' : 'var(--muted)' }}>
                    {j.offerCount ? offersText(j.offerCount) : 'Čeka se ponuda'}
                  </span>
                : <span className="meta">{statusLabel[j.status]}</span>}
              <Link to={`/zahtjevi/${j.id}`} style={{ fontWeight: 600 }}>Pogledaj</Link>
            </div>
          </article>
        ))}
      </div>
    </>
  )
}
