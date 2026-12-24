import { Link } from 'react-router-dom'
import { useQuery } from '@tanstack/react-query'
import { api, eur, type MyOffer } from '../api'
import { groupVisits, mapUrl, visitTime } from '../visit'
import { VisitBox } from '../VisitBox'

/** Majstorov raspored: poslovi u izvršenju poredani po danu i satu dolaska. */
export default function VisitsPage() {
  const offers = useQuery({ queryKey: ['my-offers'], queryFn: () => api<MyOffer[]>('/offers/mine') })
  const groups = groupVisits(offers.data ?? [])
  return (
    <>
      <div className="page-head"><h1>Moji termini</h1></div>
      {offers.isLoading && <p>Učitavanje…</p>}
      {offers.error && <div className="error" role="alert">{(offers.error as Error).message}</div>}
      {offers.data && groups.length === 0 && <div className="empty">Ovdje će biti poslovi za koje je klijent prihvatio vašu ponudu.</div>}
      {groups.map(g => (
        <section key={g.title} style={{ marginBottom: 26 }}>
          <h2 style={{ fontSize: 20, marginBottom: 12 }}>{g.title}</h2>
          <div className="grid">
            {g.data.map(o => (
              <article key={o.id} className="card">
                <div className="row">
                  <span className="tag">{o.serviceCategory}</span>
                  {o.visitAt && <span className="price">{visitTime(o.visitAt)}</span>}
                </div>
                <h3>{o.jobTitle}</h3>
                <span className="meta">{o.clientName} · {eur(o.price)}</span>
                {o.address
                  ? <a href={mapUrl(o.address, o.city)} target="_blank" rel="noreferrer">{o.address}, {o.city}</a>
                  : <span className="meta">{o.city} · klijent još nije upisao adresu</span>}
                <VisitBox jobId={o.jobRequestId} visit={o} isClient={false} />
                <div className="card-foot"><Link to={`/poruke/${o.jobRequestId}/${o.clientId}`}>Poruke</Link></div>
              </article>
            ))}
          </div>
        </section>
      ))}
    </>
  )
}
