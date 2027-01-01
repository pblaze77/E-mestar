import { useState } from 'react'
import { Link } from 'react-router-dom'
import { useQuery, useQueryClient } from '@tanstack/react-query'
import { api, ApiError, eur, offersText, paymentLabel, post, timeAgo, urgencyLabel, type Job } from './api'
import { PriceRangeBox, ServiceIcon } from './components'
import { JobPhotos, PhotoThumb } from './PhotoStrip'
import { usePriceRange } from './prices'
import { VisitInput } from './VisitBox'

const offers = (j: Job) => j.offerCount ? offersText(j.offerCount) : 'još nema ponuda'

/** Posao u popisu: svi su redci jednako visoki, s prvom fotografijom ili ikonom usluge. */
export function JobRow({ job: j, open, replace }: { job: Job; open: boolean; replace: boolean }) {
  const icon = <ServiceIcon name={j.serviceCategory} size={68} />
  return (
    <Link to={`?posao=${j.id}`} replace={replace} className="job-row" aria-current={open ? 'true' : undefined}>
      {j.photoIds.length ? <PhotoThumb id={j.photoIds[0]} count={j.photoIds.length} fallback={icon} /> : icon}
      <span className="job-row-text">
        <b>{j.title}</b>
        <span className="meta">{j.serviceCategory}, {timeAgo(j.createdAt)}</span>
        <span className="meta">
          {j.isDirect && <><strong className="ok">Samo vama</strong>, </>}
          {j.urgency === 'Urgent' ? <strong className="warn">Hitno</strong> : urgencyLabel[j.urgency].toLowerCase()}, {j.hasMyOffer ? <strong className="ok">ponuda poslana</strong> : offers(j)}
        </span>
      </span>
    </Link>
  )
}

/** Odabrani posao: fotografije, podaci i obrazac za ponudu. Vezan je uz jedan posao, pa upisano ne prelazi na drugi. */
export function JobPane({ id, seed, onDeclined }: { id: number; seed?: Job; onDeclined: () => void }) {
  const qc = useQueryClient()
  const job = useQuery({ queryKey: ['job', String(id)], queryFn: () => api<Job>(`/jobs/${id}`), placeholderData: seed })
  const j = job.data
  const range = usePriceRange(j?.serviceCategoryId, j?.city, id)
  const [offer, setOffer] = useState({ price: '', note: '', visitAt: '' })
  const [busy, setBusy] = useState(false)
  const [msg, setMsg] = useState<{ ok: boolean; text: string } | null>(null)
  const back = <Link to="/poslovi" replace className="jobs-back">‹ Svi poslovi</Link>

  const gone = (job.error instanceof ApiError && [403, 404].includes(job.error.status)) || (j && j.status !== 'Open')
  if (gone || !j) return <>{back}<p className="jobs-none" role="status">{gone ? 'Ovaj zahtjev više nije otvoren.' : job.error ? job.error.message : 'Učitavanje…'}</p></>

  const refresh = () => Promise.all([['jobs'], ['job', String(id)], ['my-offers']].map(queryKey => qc.invalidateQueries({ queryKey })))

  async function send() {
    setMsg(null); setBusy(true)
    try {
      await post(`/jobs/${id}/offers`, { price: Number(offer.price), note: offer.note, visitAt: new Date(offer.visitAt).toISOString() })
      setMsg({ ok: true, text: `Ponuda od ${eur(Number(offer.price))} je poslana.` })
    } catch (e) {
      setMsg({ ok: false, text: (e as Error).message })
    }
    await refresh()
    setBusy(false)
  }

  async function decline(job: Job) {
    if (!window.confirm(`Odbiti zahtjev „${job.title}”? ${job.clientName} će ga moći objaviti drugim majstorima.`)) return
    setMsg(null); setBusy(true)
    try {
      await post(`/jobs/${id}/decline`)
      onDeclined()
    } catch (e) {
      setMsg({ ok: false, text: (e as Error).message })
      await refresh()
      setBusy(false)
    }
  }

  const sent = j.hasMyOffer || msg?.ok
  return (
    <section className="job-pane" aria-label="Odabrani posao">
      {back}
      <div className="job-pane-head">
        <div><h2>{j.title}</h2><span className="meta">{j.serviceCategory}, {j.city}, {timeAgo(j.createdAt)}</span></div>
        <div className="job-pane-actions">
          {j.isDirect && <span className="tag ok">Samo vama</span>}
          {j.urgency === 'Urgent' && <span className="tag warn">Hitno</span>}
          {j.isDirect && !sent && <button className="btn small danger" disabled={busy} onClick={() => { void decline(j) }}>Odbij</button>}
          <Link className="btn small" to={`/poruke/${j.id}/${j.clientId}`}>Poruke</Link>
        </div>
      </div>
      <div className={j.photoIds.length ? 'job-pane-body' : undefined}>
        {j.photoIds.length > 0 && <JobPhotos ids={j.photoIds} />}
        <div>
          <p className="job-pane-text">{j.description}</p>
          <dl className="facts">
            <div><dt>Klijent</dt><dd>{j.clientName}</dd></div>
            {j.urgency !== 'Urgent' && <div><dt>Kada</dt><dd>{urgencyLabel[j.urgency]}</dd></div>}
            <div><dt>Plaćanje</dt><dd>{paymentLabel[j.paymentMethod]}</dd></div>
            <div><dt>Ponude</dt><dd>{j.offerCount ? offersText(j.offerCount) : 'Još nema ponuda'}</dd></div>
          </dl>
        </div>
      </div>
      <div className="job-pane-offer">
        <div className="job-pane-offer-head"><h3>Vaša ponuda</h3>{sent ? <span className="tag ok">Ponuda poslana</span> : <PriceRangeBox compact range={range.isLoading ? undefined : range.data} />}</div>
        {msg && <div className={msg.ok ? 'success' : 'error'} role="status">{msg.text}</div>}
        {sent ? <Link to="/moje-ponude">Moje ponude</Link> : (
          <div className="form">
            <div className="job-pane-fields">
              <label className="field">Cijena (€)
                <input type="number" min={1} step="0.01" value={offer.price} onChange={e => setOffer({ ...offer, price: e.target.value })} />
              </label>
              <VisitInput label="Kada možete doći" value={offer.visitAt} onChange={visitAt => setOffer({ ...offer, visitAt })} />
            </div>
            <label className="field">Napomena
              <textarea maxLength={1000} value={offer.note} onChange={e => setOffer({ ...offer, note: e.target.value })} placeholder="Što je uključeno u cijenu" />
            </label>
            <button className="btn primary" style={{ alignSelf: 'flex-end' }} disabled={busy || !offer.price || !offer.visitAt} onClick={() => { void send() }}>Pošalji ponudu</button>
          </div>
        )}
      </div>
    </section>
  )
}
