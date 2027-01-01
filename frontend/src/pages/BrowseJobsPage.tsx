import { useState } from 'react'
import { Link } from 'react-router-dom'
import { useQuery, useQueryClient } from '@tanstack/react-query'
import { api, eur, offersText, paymentText, plural, post, timeAgo, urgencyLabel, type Category, type ContractorProfile, type Job } from '../api'
import { useAuth } from '../useAuth'
import { cities, type City } from '../city'
import { Pagination } from '../Pagination'
import { usePages } from '../paging'
import { PhotoStrip } from '../PhotoStrip'
import { JobHead, PriceRangeBox, EmptyPage, Skeleton } from '../components'
import { usePriceRange } from '../prices'
import { VisitInput } from '../VisitBox'

/** Majstoru uz obrazac ponude prikazuje koliko se za takav posao obično nudi. */
function OfferRangeHint({ job }: { job: Job }) {
  const range = usePriceRange(job.serviceCategoryId, job.city, job.id)
  return <PriceRangeBox range={range.isLoading ? undefined : range.data} />
}

const emptyOffer = { price: '', note: '', visitAt: '' }

export default function BrowseJobsPage() {
  const { user, city: ownCity } = useAuth()
  const qc = useQueryClient()
  const [categoryId, setCategoryId] = useState('')
  const [city, setCity] = useState<City>(ownCity ?? cities[0])
  const [q, setQ] = useState('')
  const [openId, setOpenId] = useState<number | null>(null)
  const [offer, setOffer] = useState(emptyOffer)
  const [busy, setBusy] = useState(false)
  /** Uz jobId poruka stoji na kartici tog posla, a ne na vrhu stranice. */
  const [msg, setMsg] = useState<{ ok: boolean; text: string; jobId?: number } | null>(null)

  const categories = useQuery({ queryKey: ['categories'], queryFn: () => api<Category[]>('/categories') })
  const params = new URLSearchParams()
  if (categoryId) params.set('categoryId', categoryId)
  params.set('city', city)
  if (q) params.set('q', q)
  const { list: jobs, page, pages, total, setPage } = usePages<Job>('jobs', `/jobs?${params}`)
  const shown = jobs.data?.items
  const direct = useQuery({ queryKey: ['jobs', 'direct'], queryFn: () => api<Job[]>('/jobs/direct') })

  const me = useQuery({ queryKey: ['contractor', 'me'], queryFn: () => api<ContractorProfile>('/contractors/me') })

  async function send(jobId: number) {
    setMsg(null); setBusy(true)
    try {
      await post(`/jobs/${jobId}/offers`, { price: Number(offer.price), note: offer.note, visitAt: new Date(offer.visitAt).toISOString() })
      setMsg({ ok: true, text: `Ponuda od ${eur(Number(offer.price))} je poslana.`, jobId })
      setOpenId(null)
    } catch (e) {
      setMsg({ ok: false, text: (e as Error).message, jobId })
    }
    await qc.invalidateQueries({ queryKey: ['jobs'] })
    setBusy(false)
  }

  async function decline(j: Job) {
    if (!window.confirm(`Odbiti zahtjev „${j.title}”? ${j.clientName} će ga moći objaviti drugim majstorima.`)) return
    setMsg(null)
    try {
      await post(`/jobs/${j.id}/decline`)
      setMsg({ ok: true, text: 'Zahtjev je odbijen.' })
    } catch (e) {
      setMsg({ ok: false, text: (e as Error).message })
    }
    await qc.invalidateQueries({ queryKey: ['jobs'] })
  }

  const card = (j: Job) => (
    <article key={j.id} className="card">
      <JobHead service={j.serviceCategory} title={j.title} when={timeAgo(j.createdAt)}>
        {j.isDirect && <span className="tag ok">Samo vama</span>}
        {j.urgency === 'Urgent' && <span className="tag warn">Hitno</span>}
      </JobHead>
      <p className="desc">{j.description}</p>
      <PhotoStrip ids={j.photoIds} />
      <span className="meta">
        {j.city}{j.urgency !== 'Urgent' && `, ${urgencyLabel[j.urgency].toLowerCase()}`}, {j.offerCount ? offersText(j.offerCount) : 'još nema ponuda'}
      </span>
      <span className="meta">{paymentText(j.paymentMethod)}</span>
      {msg?.jobId === j.id && <div className={msg.ok ? 'success' : 'error'} role="status">{msg.text}</div>}
      {openId === j.id ? (
        <div className="form" style={{ borderTop: '1px solid #eef0f3', paddingTop: 12 }}>
          <OfferRangeHint job={j} />
          <label className="field">Cijena (€)
            <input type="number" min={1} step="0.01" value={offer.price} onChange={e => setOffer({ ...offer, price: e.target.value })} />
          </label>
          <VisitInput label="Kada možete doći" value={offer.visitAt} onChange={visitAt => setOffer({ ...offer, visitAt })} />
          <label className="field">Napomena
            <textarea maxLength={1000} value={offer.note} onChange={e => setOffer({ ...offer, note: e.target.value })} placeholder="Što je uključeno u cijenu" />
          </label>
          <div className="row" style={{ justifyContent: 'flex-end' }}>
            <button className="btn small" onClick={() => setOpenId(null)}>Odustani</button>
            <button className="btn small primary" disabled={busy || !offer.price || !offer.visitAt} onClick={() => send(j.id)}>Pošalji ponudu</button>
          </div>
        </div>
      ) : (
        <div className="card-foot">
          <span style={{ display: 'flex', gap: 16 }}><Link to={`/poruke/${j.id}/${j.clientId}`}>Poruke</Link>{j.isDirect && <button className="link-btn" style={{ color: 'var(--danger)' }} onClick={() => decline(j)}>Odbij</button>}</span>
          {j.hasMyOffer
            ? <span style={{ display: 'flex', alignItems: 'center', gap: 10 }}><span className="tag ok" style={{ alignSelf: 'center' }}>Ponuda poslana</span><Link to="/moje-ponude">Moje ponude</Link></span>
            : <button className="btn small primary" onClick={() => { setOpenId(j.id); setOffer(emptyOffer); setMsg(null) }}>Pošalji ponudu</button>}
        </div>
      )}
    </article>
  )

  return (
    <>
      <div className="page-head">
        <div>
          <div className="eyebrow">Majstorski račun · {user?.firstName}</div>
          <h1>Poslovi u blizini</h1>
        </div>
        {total > 0 && <span className="eyebrow">{total} {plural(total, 'posao', 'posla', 'poslova')}{pages > 1 && `, stranica ${page} od ${pages}`}</span>}
      </div>
      {me.data?.services.length === 0 && (
        <div className="reminder" role="status"><span><b>Odaberite usluge.</b> Tek tada vas klijenti nalaze i dobivate obavijesti o novim poslovima.</span><Link to="/moj-profil#usluge" className="btn small">Odaberi usluge</Link></div>
      )}
      {msg && (!msg.jobId || ![...(shown ?? []), ...(direct.data ?? [])].some(j => j.id === msg.jobId)) && <div className={msg.ok ? 'success' : 'error'} style={{ marginBottom: 16 }}>{msg.text}</div>}
      {direct.data && direct.data.length > 0 && (
        <section style={{ marginBottom: 26 }}>
          <h2 style={{ fontSize: 20, marginBottom: 12 }}>Zahtjevi samo za vas ({direct.data.length})</h2>
          <div className="grid">{direct.data.map(card)}</div>
        </section>
      )}
      <div className="filters">
        <input type="search" aria-label="Pretraga" placeholder="Pretražite poslove" value={q} onChange={e => setQ(e.target.value)} />
        <select aria-label="Vrsta usluge" value={categoryId} onChange={e => setCategoryId(e.target.value)}>
          <option value="">Sve usluge</option>
          {categories.data?.map(c => <option key={c.id} value={c.id}>{c.name}</option>)}
        </select>
        <select aria-label="Grad" value={city} onChange={e => setCity(e.target.value as City)}>
          {cities.map(c => <option key={c}>{c}</option>)}
        </select>
      </div>
      {jobs.error && <div className="error" role="alert">{(jobs.error as Error).message}</div>}
      {jobs.isLoading && <Skeleton kind="cards" />}
      {shown?.length === 0 && (q || categoryId
        ? <EmptyPage scene="wall" title="Nema takvih poslova" text="Nema otvorenih poslova za odabrane filtre."><button className="btn primary" onClick={() => { setQ(''); setCategoryId('') }}>Ukloni filtre</button></EmptyPage>
        : <EmptyPage scene="wall" title="Trenutačno nema poslova" text="Javit ćemo vam kad klijent u vašem gradu objavi posao za usluge koje nudite." />)}
      <div className="grid">
        {shown?.map(card)}
      </div>
      <Pagination page={page} pages={pages} total={total} setPage={setPage} />
    </>
  )
}
