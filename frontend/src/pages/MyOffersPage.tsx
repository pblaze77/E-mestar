import { useState } from 'react'
import { Link } from 'react-router-dom'
import { useQuery, useQueryClient } from '@tanstack/react-query'
import { api, eur, paymentText, post, statusLabel, timeAgo, type MyOffer, type OfferStatus } from '../api'
import { EditOfferBox } from '../EditOfferBox'
import { EmptyPage, JobHead, Skeleton } from '../components'
import { visitText } from '../visit'
import { PhotoStrip } from '../PhotoStrip'

const offerLabel: Record<OfferStatus, string> = { Pending: 'Čeka odluku', Accepted: 'Prihvaćena', Rejected: 'Nije odabrana', Withdrawn: 'Povučena' }
const offerTone: Record<OfferStatus, string> = { Pending: '', Accepted: 'ok', Rejected: 'grey', Withdrawn: 'grey' }

/** Majstorov pregled poslanih ponuda; ponudu koja čeka odluku može urediti ili povući. */
export default function MyOffersPage() {
  const qc = useQueryClient()
  const [tab, setTab] = useState<'active' | 'closed'>('active')
  const [msg, setMsg] = useState<{ ok: boolean; text: string } | null>(null)
  const [editing, setEditing] = useState<number | null>(null)
  const offers = useQuery({ queryKey: ['my-offers'], queryFn: () => api<MyOffer[]>('/offers/mine') })

  const all = offers.data ?? []
  const isActive = (o: MyOffer) => o.status === 'Pending' || (o.status === 'Accepted' && o.jobStatus === 'InProgress')
  const isOpen = (o: MyOffer) => o.status === 'Pending' && o.jobStatus === 'Open'
  const shown = all.filter(o => (tab === 'active') === isActive(o))

  async function withdraw(o: MyOffer) {
    if (!window.confirm(`Povući ponudu od ${eur(o.price)} za „${o.jobTitle}”?`)) return
    setMsg(null)
    try {
      await post(`/offers/${o.id}/withdraw`)
      await Promise.all([qc.invalidateQueries({ queryKey: ['my-offers'] }), qc.invalidateQueries({ queryKey: ['jobs'] })])
      setMsg({ ok: true, text: 'Ponuda je povučena. Dok je zahtjev otvoren, možete poslati novu.' })
    } catch (e) {
      setMsg({ ok: false, text: (e as Error).message })
    }
  }

  return (
    <>
      <div className="page-head"><h1>Moje ponude</h1></div>
      <div className="chips" style={{ marginBottom: 18, justifyContent: 'center' }}>
        <button className={`chip ${tab === 'active' ? 'on' : ''}`} onClick={() => setTab('active')}>Aktivne{offers.data && ` (${all.filter(isActive).length})`}</button>
        <button className={`chip ${tab === 'closed' ? 'on' : ''}`} onClick={() => setTab('closed')}>Zatvorene{offers.data && ` (${all.filter(o => !isActive(o)).length})`}</button>
      </div>
      {msg && <div className={msg.ok ? 'success' : 'error'} role="status" style={{ marginBottom: 16 }}>{msg.text}</div>}
      {offers.isLoading && <Skeleton kind="cards" />}
      {offers.error && <div className="error" role="alert">{(offers.error as Error).message}</div>}
      {offers.data && shown.length === 0 && (tab === 'active'
        ? <EmptyPage scene="wall" title="Nemate aktivnih ponuda" text="Pronađite posao u svojem gradu i pošaljite ponudu."><Link to="/poslovi" className="btn primary">Pogledaj poslove</Link></EmptyPage>
        : <EmptyPage scene="door" title="Još nema zatvorenih ponuda" text="Ovdje će biti završeni poslovi te odbijene i povučene ponude." />)}
      <div className={`grid ${shown.some(o => o.id === editing && isOpen(o)) ? 'editing' : ''}`}>
        {shown.map(o => (
          <article key={o.id} className="card">
            <JobHead service={o.serviceCategory} title={o.jobTitle} when={timeAgo(o.createdAt)} />
            <span className="meta">{o.clientName}, {o.city}, zahtjev: {statusLabel[o.jobStatus].toLowerCase()}</span>
            <span className="meta">{paymentText(o.paymentMethod)}</span>
            <p className="desc">{o.jobDescription}</p>
            {o.jobStatus === 'Cancelled' && o.cancelReason && <p className="desc">Razlog otkazivanja: {o.cancelReason}</p>}
            <PhotoStrip ids={o.photoIds} />
            {o.id === editing && isOpen(o) ? <EditOfferBox offer={o} onClose={() => setEditing(null)} onDone={m => { setEditing(null); setMsg(m) }} /> : <>
            {o.status === 'Pending' && o.offeredVisitAt && <span className="meta">Ponuđeni dolazak: {visitText(o.offeredVisitAt)}</span>}
            {o.status === 'Accepted' && o.jobStatus === 'InProgress' && <span>{o.visitAt ? <>Dolazak: <b>{visitText(o.visitAt)}</b></> : 'Termin još nije dogovoren'} · <Link to="/moji-termini">Termin i adresa</Link></span>}
            <div className="row">
              <span className="price">{eur(o.price)}</span>
              <span className={`tag ${offerTone[o.status]}`} style={{ alignSelf: 'center' }}>{offerLabel[o.status]}</span>
            </div>
            {o.status === 'Accepted' && <div className="card-foot"><Link to={`/poruke/${o.jobRequestId}/${o.clientId}`}>Poruke</Link></div>}
            {isOpen(o) && (
              <div className="card-foot offer-actions">
                <button className="btn small" onClick={() => withdraw(o)}>Povuci ponudu</button>
                <button className="btn small" onClick={() => { setMsg(null); setEditing(o.id) }}>Uredi ponudu</button>
              </div>
            )}
            </>}
          </article>
        ))}
      </div>
    </>
  )
}
