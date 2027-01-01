import { useState } from 'react'
import { Link, useLocation, useNavigate, useParams } from 'react-router-dom'
import { useQuery, useQueryClient } from '@tanstack/react-query'
import { api, eur, paymentText, post, statusLabel, urgencyLabel, type Job, type Offer } from '../api'
import { Avatar } from '../Avatar'
import { deletePhoto, MAX_PHOTOS, preparePhoto, uploadPhoto } from '../photos'
import { PhotoInput, PhotoStrip } from '../PhotoStrip'
import { PriceRangeBox, Skeleton } from '../components'
import { EditJobBox } from '../EditJobBox'
import { AddressBox } from '../AddressBox'
import { VisitBox } from '../VisitBox'
import { visitText } from '../visit'
import { positionLabel, pricePosition, usePriceRange } from '../prices'

/** Ime i ocjena majstora koji je poslao ponudu. */
function OfferAuthor({ o }: { o: Offer }) {
  return (
    <div style={{ flex: 1 }}>
      {o.contractorProfileId
        ? <Link to={`/majstori/${o.contractorProfileId}`} style={{ fontWeight: 600, fontSize: 17, color: 'var(--text)', textDecoration: 'none' }}>{o.contractorName}</Link>
        : <b>{o.contractorName}</b>}
      <div className="meta">
        {o.contractorRating ? `★ ${o.contractorRating.toFixed(1)} (${o.contractorReviewCount})` : 'Novi majstor'}
        {o.contractorVerified && ' · Provjeren'}
      </div>
    </div>
  )
}

export default function JobOffersPage() {
  const { id } = useParams()
  const qc = useQueryClient()
  const navigate = useNavigate()
  const location = useLocation()
  const state = location.state as { photoError?: string; edit?: boolean } | null // edit: olovka na popisu zahtjeva
  const photoError = state?.photoError
  const [error, setError] = useState(photoError ? `Zahtjev je objavljen, ali fotografija nije poslana: ${photoError}` : '')
  const [review, setReview] = useState({ rating: 5, comment: '' })
  const [notice, setNotice] = useState('')
  const [editing, setEditing] = useState(state?.edit ?? false)
  const [cancelling, setCancelling] = useState(false)
  const [cancelReason, setCancelReason] = useState('')

  const job = useQuery({ queryKey: ['job', id], queryFn: () => api<Job>(`/jobs/${id}`) })
  const offers = useQuery({ queryKey: ['offers', id], queryFn: () => api<Offer[]>(`/jobs/${id}/offers`) })
  const range = usePriceRange(job.data?.serviceCategoryId, job.data?.city, job.data?.id)

  const canReview = offers.data?.some(o => o.status === 'Accepted')
  const inProgress = job.data?.status === 'InProgress'
  const agreed = inProgress ? offers.data?.find(o => o.status === 'Accepted') : undefined
  const sorted = (offers.data ?? []).filter(o => o !== agreed).sort((a, b) => a.price - b.price)

  const refresh = () => Promise.all([
    qc.invalidateQueries({ queryKey: ['job', id] }),
    qc.invalidateQueries({ queryKey: ['offers', id] }),
    qc.invalidateQueries({ queryKey: ['jobs'] }),
  ])

  function closeEditing() {
    setEditing(false)
    if (state?.edit) navigate(location.pathname, { replace: true }) // da se obrazac ne otvori opet pri osvježavanju stranice
  }

  async function act(fn: () => Promise<unknown>, msg: string) {
    setError(''); setNotice('')
    try { await fn(); await refresh(); setNotice(msg) } catch (e) { setError((e as Error).message) }
  }

  function accept(o: Offer) {
    const others = (offers.data ?? []).filter(x => x.status === 'Pending' && x.id !== o.id).length
    const rest = others ? '\n\nOstale ponude bit će odbijene i to se ne može poništiti.' : '\n\nTo se ne može poništiti.'
    const visit = !o.visitAt ? '' : new Date(o.visitAt) > new Date() ? `\n\nMajstor dolazi ${visitText(o.visitAt)}.` : '\n\nPonuđeni termin je prošao, pa ćete novi dogovoriti nakon prihvaćanja.'
    if (window.confirm(`Prihvatiti ponudu od ${eur(o.price)} (${o.contractorName})?${visit}${rest}`))
      void act(() => post(`/offers/${o.id}/accept`), 'Ponuda je prihvaćena, majstor je obaviješten.')
  }

  function complete() {
    if (window.confirm('Je li posao obavljen? Nakon potvrde zahtjev se zatvara i možete ocijeniti majstora.'))
      void act(() => post(`/jobs/${id}/complete`), 'Posao je označen završenim.')
  }

  async function addPhotos(files: File[], free: number) {
    for (const file of files.slice(0, free)) await uploadPhoto(Number(id), await preparePhoto(file))
  }

  if (job.isLoading) return <Skeleton kind="page" />
  if (!job.data) return <div className="error">{(job.error as Error | null)?.message ?? 'Zahtjev nije pronađen.'}</div>
  const j = job.data

  return (
    <>
      <div className="page-head">
        <div>
          <div className="eyebrow"><Link to="/zahtjevi">Moji zahtjevi</Link> / {j.serviceCategory}</div>
          <h1>{j.title}</h1>
        </div>
        <span className={`tag ${j.status === 'Completed' ? 'ok' : j.status === 'Open' ? '' : 'grey'}`}>{statusLabel[j.status]}</span>
      </div>
      {error && <div className="error" role="alert" style={{ marginBottom: 16 }}>{error}</div>}
      {notice && <div className="success" style={{ marginBottom: 16 }}>{notice}</div>}
      <div className="two-col">
        <section className="main">
          {inProgress && (
            <section className="card agreed" aria-label="Dogovoren posao">
              {agreed && <div className="agreed-who"><Avatar name={agreed.contractorName} photoId={agreed.contractorPhotoId} /><OfferAuthor o={agreed} /><span className="price">{eur(agreed.price)}</span></div>}
              {agreed?.note && <p className="desc">{agreed.note}</p>}
              <VisitBox jobId={j.id} visit={j} isClient />
              <div className="card-foot">
                {agreed && <Link to={`/poruke/${j.id}/${agreed.contractorId}`} className="btn">Poruka</Link>}
                <button className="btn primary" onClick={complete}>Označi kao završeno</button>
              </div>
            </section>
          )}
          {(!agreed || sorted.length > 0) && <h2 style={{ fontSize: 20, marginBottom: 14 }}>{agreed ? 'Ostale ponude' : 'Ponude'} ({sorted.length})</h2>}
          {offers.error && <div className="error" role="alert">{(offers.error as Error).message}</div>}
          {j.status === 'Open' && j.isDirect && (
            <div className="direct" style={{ marginBottom: 12 }}>
              <span>{!j.directContractorName ? 'Majstor kojem ste poslali zahtjev više nema račun.'
                : j.directDeclined ? <><b>{j.directContractorName}</b> ne može preuzeti ovaj posao.</>
                : <>Zahtjev vidi samo <b>{j.directContractorName}</b>.</>}</span>
              <button className={`btn small ${j.directDeclined ? 'primary' : ''}`} onClick={() => {
                if (j.directDeclined || window.confirm('Objaviti zahtjev svim majstorima?')) void act(() => post(`/jobs/${j.id}/publish`), 'Zahtjev sada vide svi majstori.')
              }}>Objavi svima</button>
            </div>
          )}
          {offers.data?.length === 0 && !inProgress && <div className="empty">{j.isDirect ? 'Još nema ponude.' : 'Majstori još nisu poslali ponude.'}</div>}
          <div style={{ display: 'flex', flexDirection: 'column', gap: 12 }}>
            {sorted.map(o => (
              <article key={o.id} className="card">
                <div style={{ display: 'flex', gap: 14, alignItems: 'center' }}>
                  <Avatar name={o.contractorName} photoId={o.contractorPhotoId} />
                  <OfferAuthor o={o} />
                  <div style={{ display: 'flex', flexDirection: 'column', alignItems: 'flex-end', gap: 4 }}>
                    <div className="price">{eur(o.price)}</div>
                    {range.data && (() => {
                      const pos = pricePosition(o.price, range.data)
                      return <span className={`tag ${pos === 'within' ? 'grey' : pos === 'below' ? 'ok' : 'warn'}`} style={{ alignSelf: 'flex-end' }}>{positionLabel[pos]}</span>
                    })()}
                  </div>
                </div>
                {o.visitAt && o.status === 'Pending' && <span className="meta">Može doći <b>{visitText(o.visitAt)}</b></span>}
                {o.note && <p className="desc">{o.note}</p>}
                <div className="row" style={{ justifyContent: 'flex-end' }}>
                  {o.status !== 'Pending' && <span className={`tag ${o.status === 'Accepted' ? 'ok' : 'grey'}`}>{o.status === 'Accepted' ? 'Prihvaćena' : 'Odbijena'}</span>}
                  <Link to={`/poruke/${j.id}/${o.contractorId}`} className="btn small">Poruka</Link>
                  {j.status === 'Open' && o.status === 'Pending' && (
                    <button className="btn small primary" onClick={() => accept(o)}>Prihvati</button>
                  )}
                </div>
              </article>
            ))}
          </div>
        </section>
        <aside className="side card">
          <div className="row">
            <h3>Detalji zahtjeva</h3>
            {j.status === 'Open' && !editing && <button className="link-btn" onClick={() => { setNotice(''); setEditing(true) }}>Uredi</button>}
          </div>
          {editing && j.status === 'Open'
            ? <EditJobBox job={j} hasOffers={sorted.some(o => o.status === 'Pending')} act={act} onClose={closeEditing} />
            : <p className="desc" style={{ whiteSpace: 'pre-wrap' }}>{j.description}</p>}
          <PhotoStrip ids={j.photoIds} onRemove={j.status === 'Open'
            ? photoId => { if (window.confirm('Ukloniti fotografiju?')) void act(() => deletePhoto(photoId), 'Fotografija je uklonjena.') }
            : undefined} />
          {j.status === 'Open' && j.photoIds.length < MAX_PHOTOS && (
            <PhotoInput label="Dodaj fotografiju" onPick={files => void act(() => addPhotos(files, MAX_PHOTOS - j.photoIds.length), 'Fotografije su dodane.')} />
          )}
          <span className="meta">{j.city} · {urgencyLabel[j.urgency]}</span>
          <span className="meta">{paymentText(j.paymentMethod)}</span>
          {j.status !== 'Cancelled' && <AddressBox jobId={j.id} address={j.address} city={j.city} open={j.status === 'Open'} editable={j.status === 'Open' || j.status === 'InProgress'} act={act} />}
          <div style={{ borderTop: '1px solid #eef0f3', paddingTop: 12 }}>
            <PriceRangeBox range={range.isLoading ? undefined : range.data} />
          </div>
          {j.status === 'Cancelled' && (
            <div className="error">Zahtjev je otkazan{j.cancelReason ? `: ${j.cancelReason}` : '.'}</div>
          )}
          {(j.status === 'Open' || j.status === 'InProgress') && (cancelling ? (
            <div className="form" style={{ borderTop: '1px solid #eef0f3', paddingTop: 12 }}>
              <label className="field">Razlog otkazivanja (vide ga majstori, nije obavezno)
                <input maxLength={500} value={cancelReason} onChange={e => setCancelReason(e.target.value)} placeholder="npr. kvar je riješen" />
              </label>
              <div className="row" style={{ justifyContent: 'flex-end' }}>
                <button className="btn small" onClick={() => setCancelling(false)}>Odustani</button>
                <button className="btn small primary" style={{ background: 'var(--danger)', borderColor: 'var(--danger)' }}
                  onClick={() => act(() => post(`/jobs/${j.id}/cancel`, { reason: cancelReason || null }), 'Zahtjev je otkazan. Majstori su obaviješteni.')
                    .then(() => setCancelling(false))}>Otkaži zahtjev</button>
              </div>
            </div>
          ) : (
            <button className="link-btn" style={{ color: 'var(--danger)', alignSelf: 'flex-start' }} onClick={() => setCancelling(true)}>Otkaži zahtjev</button>
          ))}
          {j.status === 'Completed' && j.hasReview && (
            <p className="desc" style={{ borderTop: '1px solid #eef0f3', paddingTop: 12 }}>Ocijenili ste majstora za ovaj posao.</p>
          )}
          {j.reviewReply && <div className="reply"><b>Odgovor majstora</b><p className="desc">{j.reviewReply}</p></div>}
          {j.status === 'Completed' && !j.hasReview && offers.data && !canReview && (
            <p className="desc" style={{ borderTop: '1px solid #eef0f3', paddingTop: 12 }}>Majstor više nema račun, pa ga nije moguće ocijeniti.</p>
          )}
          {j.status === 'Completed' && !j.hasReview && canReview && (
            <div className="form" style={{ borderTop: '1px solid #eef0f3', paddingTop: 12 }}>
              <h3>Ocijenite majstora</h3>
              <label className="field">Ocjena
                <select value={review.rating} onChange={e => setReview({ ...review, rating: Number(e.target.value) })}>
                  {[5, 4, 3, 2, 1].map(n => <option key={n} value={n}>{'★'.repeat(n)} ({n})</option>)}
                </select>
              </label>
              <label className="field">Komentar
                <textarea value={review.comment} maxLength={1000} onChange={e => setReview({ ...review, comment: e.target.value })} />
              </label>
              <button className="btn primary" onClick={() => act(() => post('/contractors/reviews', { jobRequestId: j.id, ...review }), 'Hvala na recenziji.')}>Pošalji recenziju</button>
            </div>
          )}
        </aside>
      </div>
    </>
  )
}
