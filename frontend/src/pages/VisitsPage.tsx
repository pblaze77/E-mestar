import { Link } from 'react-router-dom'
import { useQuery } from '@tanstack/react-query'
import { api, eur, type MyOffer } from '../api'
import { EmptyPage, Skeleton } from '../components'
import { Icon } from '../icons'
import { serviceStyle } from '../services'
import { groupVisits, mapUrl, visitTime } from '../visit'
import { VisitBox } from '../VisitBox'

/** Majstorov raspored: poslovi u izvršenju poredani po danu i satu dolaska. */
export default function VisitsPage() {
  const offers = useQuery({ queryKey: ['my-offers'], queryFn: () => api<MyOffer[]>('/offers/mine') })
  const groups = groupVisits(offers.data ?? [])
  return (
    <>
      <div className="page-head"><h1>Moji termini</h1></div>
      {offers.isLoading && <Skeleton kind="visits" />}
      {offers.error && <div className="error" role="alert">{(offers.error as Error).message}</div>}
      {offers.data && groups.length === 0 && <EmptyPage scene="door" title="Nemate dogovorenih termina" text="Ovdje će biti poslovi za koje je klijent prihvatio vašu ponudu."><Link to="/moje-ponude" className="btn primary">Pogledaj ponude</Link></EmptyPage>}
      {groups.map(g => (
        <section key={g.title} className="day">
          <h2>{g.title}</h2>
          <div className="day-jobs">
            {g.data.map(o => {
              const [icon, background, color] = serviceStyle(o.serviceCategory)
              return (
                <article key={o.id} className="day-job">
                  {o.visitAt && <time className="price" dateTime={o.visitAt}>{visitTime(o.visitAt)}</time>}
                  <span className="service-icon" style={{ background, color }}><Icon name={icon} size={27} /></span>
                  <div className="day-text">
                    <h3>{o.jobTitle}</h3>
                    <span className="meta">{o.serviceCategory}, {o.clientName}, {eur(o.price)}</span>
                    {o.address
                      ? <span><a href={mapUrl(o.address, o.city)} target="_blank" rel="noreferrer">{o.address}, {o.city}</a></span>
                      : <span className="meta">{o.city}, klijent još nije upisao adresu</span>}
                  </div>
                  <VisitBox jobId={o.jobRequestId} visit={o} isClient={false} actions={<Link to={`/poruke/${o.jobRequestId}/${o.clientId}`} className="btn small">Poruke</Link>} />
                </article>
              )
            })}
          </div>
        </section>
      ))}
    </>
  )
}
