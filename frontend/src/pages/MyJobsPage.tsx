import { useState } from 'react'
import { Link } from 'react-router-dom'
import { useQuery } from '@tanstack/react-query'
import { api, offersText, paymentText, statusLabel, timeAgo, urgencyLabel, type Job } from '../api'
import { EmptyPage, JobHead, Skeleton } from '../components'
import { Icon } from '../icons'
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
        <button className={`chip ${tab === 'active' ? 'on' : ''}`} onClick={() => setTab('active')}>Aktivni{!isLoading && ` (${active.length})`}</button>
        <button className={`chip ${tab === 'done' ? 'on' : ''}`} onClick={() => setTab('done')}>Završeni{!isLoading && ` (${done.length})`}{done.some(j => j.canReview) && <span className="dot" role="img" aria-label="čeka ocjenu" title="Majstor čeka ocjenu" />}</button>
      </div>
      {isLoading && <Skeleton kind="cards" />}
      {error && <div className="error">{(error as Error).message}</div>}
      {!isLoading && !error && shown.length === 0 && (tab === 'active'
        ? <EmptyPage scene="tap" title="Nemate aktivnih zahtjeva" text="Opišite što treba popraviti, a majstori će vam poslati ponude."><Link to="/zahtjevi/novi" className="btn primary">Objavi zahtjev</Link></EmptyPage>
        : <EmptyPage scene="door" title="Još nema završenih zahtjeva" text="Ovdje će biti završeni i otkazani zahtjevi." />)}
      <div className="grid">
        {shown.map(j => (
          <article key={j.id} className="card">
            <JobHead service={j.serviceCategory} title={j.title} when={timeAgo(j.createdAt)}>
              {j.urgency === 'Urgent' && <span className="tag warn">Hitno</span>}
              {j.status === 'Open' && (
                <Link to={`/zahtjevi/${j.id}`} state={{ edit: true }} className="icon-link" aria-label={`Uredi zahtjev ${j.title}`} title="Uredi zahtjev">
                  <svg viewBox="0 0 24 24" width="20" height="20" fill="none" stroke="currentColor" strokeWidth="1.9" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true"><path d="M4 20l1-4.2L16.2 4.6a1.7 1.7 0 0 1 2.4 0l.8.8a1.7 1.7 0 0 1 0 2.4L8.2 19zM14.2 6.6l3.2 3.2" /></svg>
                </Link>
              )}
            </JobHead>
            <span className="meta">{j.city}{j.urgency !== 'Urgent' && `, ${urgencyLabel[j.urgency].toLowerCase()}`}</span>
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
                : <span className="meta">{statusLabel[j.status]}{j.hasReview && ', ocijenjen'}</span>}
              {j.canReview
                ? <Link to={`/zahtjevi/${j.id}`} className="rate-link"><Icon name="star" size={19} /> Ocijenite majstora</Link>
                : <Link to={`/zahtjevi/${j.id}`} style={{ fontWeight: 600 }}>Pogledaj</Link>}
            </div>
          </article>
        ))}
      </div>
    </>
  )
}
