import { useState } from 'react'
import { Link } from 'react-router-dom'
import { useQuery, useQueryClient } from '@tanstack/react-query'
import { api, post, type AdminReview } from '../api'
import { PhotoStrip } from '../PhotoStrip'

export default function AdminReviewsPage() {
  const qc = useQueryClient()
  const [hiddenOnly, setHiddenOnly] = useState(false)
  const [hiding, setHiding] = useState<number | null>(null)
  const [reason, setReason] = useState('')
  const [error, setError] = useState('')
  const list = useQuery({ queryKey: ['admin', 'reviews', hiddenOnly], queryFn: () => api<AdminReview[]>(`/admin/reviews?hiddenOnly=${hiddenOnly}`) })

  async function act(fn: () => Promise<unknown>) {
    setError('')
    try {
      await fn()
      setHiding(null); setReason('')
      await Promise.all([qc.invalidateQueries({ queryKey: ['admin'] }), qc.invalidateQueries({ queryKey: ['contractor'] })])
    } catch (e) {
      setError((e as Error).message)
    }
  }

  return (
    <>
      <div className="page-head">
        <div>
          <div className="eyebrow">Administracija</div>
          <h1>Recenzije</h1>
        </div>
      </div>
      <p className="meta" style={{ marginTop: -8, marginBottom: 16, color: 'var(--muted)' }}>
        Skrivena recenzija ne prikazuje se na profilu i ne ulazi u prosječnu ocjenu. Skrivaju se samo recenzije koje krše pravila
        (uvrede, oglašavanje, osobni podaci), a ne one s niskom ocjenom.
      </p>
      <div className="chips" style={{ marginBottom: 18 }}>
        <button className={`chip ${!hiddenOnly ? 'on' : ''}`} onClick={() => setHiddenOnly(false)}>Sve</button>
        <button className={`chip ${hiddenOnly ? 'on' : ''}`} onClick={() => setHiddenOnly(true)}>Skrivene</button>
      </div>
      {error && <div className="error" role="alert" style={{ marginBottom: 16 }}>{error}</div>}
      {list.error && <div className="error" role="alert">{(list.error as Error).message}</div>}
      {list.data?.length === 0 && <div className="empty">Nema recenzija.</div>}
      <div style={{ display: 'flex', flexDirection: 'column', gap: 12 }}>
        {list.data?.map(r => (
          <article key={r.id} className="card" style={r.isHidden ? { opacity: 0.75 } : undefined}>
            <div className="row">
              <b style={{ fontSize: 14 }}>{'★'.repeat(r.rating)}{'☆'.repeat(5 - r.rating)} {r.clientName} → <Link to={`/majstori/${r.contractorProfileId}`}>{r.contractorName}</Link></b>
              <span className="meta">{new Date(r.createdAt).toLocaleDateString('hr-HR')} · {r.jobTitle}</span>
            </div>
            <p className="desc">{r.comment || <i>bez komentara</i>}</p>
            <PhotoStrip ids={r.photoIds} path="/reviews/photos" label="Slika završenog rada" />
            {r.reply && <div className="reply"><b>Odgovor majstora</b><p className="desc">{r.reply}</p></div>}
            {r.isHidden && <span className="tag danger">Skrivena: {r.hiddenReason}</span>}
            {hiding === r.id ? (
              <div className="form">
                <label className="field">Razlog skrivanja
                  <input maxLength={500} value={reason} onChange={e => setReason(e.target.value)} placeholder="npr. oglašavanje, uvredljiv sadržaj" />
                </label>
                <div className="row" style={{ justifyContent: 'flex-end' }}>
                  <button className="btn small" onClick={() => setHiding(null)}>Odustani</button>
                  <button className="btn small primary" disabled={!reason.trim()} onClick={() => act(() => post(`/admin/reviews/${r.id}/hide`, { reason }))}>Sakrij</button>
                </div>
              </div>
            ) : (
              <div className="row" style={{ justifyContent: 'flex-end' }}>
                {r.isHidden
                  ? <button className="btn small" onClick={() => act(() => post(`/admin/reviews/${r.id}/show`))}>Ponovno prikaži</button>
                  : <button className="btn small" onClick={() => { setHiding(r.id); setReason('') }}>Sakrij recenziju</button>}
              </div>
            )}
          </article>
        ))}
      </div>
    </>
  )
}
