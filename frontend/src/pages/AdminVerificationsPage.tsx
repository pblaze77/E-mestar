import { useState } from 'react'
import { Link } from 'react-router-dom'
import { useQuery, useQueryClient } from '@tanstack/react-query'
import { api, businessTypeLabel, post, timeAgo, type Verification, type VerificationStatus } from '../api'
import { Skeleton } from '../components'

const tabs: { status: VerificationStatus; label: string }[] = [
  { status: 'Pending', label: 'Čekaju obradu' },
  { status: 'Approved', label: 'Odobreni' },
  { status: 'Rejected', label: 'Odbijeni' },
  { status: 'Revoked', label: 'Ukinuti' },
]

export default function AdminVerificationsPage() {
  const qc = useQueryClient()
  const [status, setStatus] = useState<VerificationStatus>('Pending')
  const [rejecting, setRejecting] = useState<number | null>(null)
  const [note, setNote] = useState('')
  const [msg, setMsg] = useState<{ ok: boolean; text: string } | null>(null)
  const list = useQuery({ queryKey: ['admin', 'verifications', status], queryFn: () => api<Verification[]>(`/admin/verifications?status=${status}`) })

  async function act(fn: () => Promise<unknown>, text: string) {
    setMsg(null)
    try {
      await fn()
      setRejecting(null); setNote('')
      await qc.invalidateQueries({ queryKey: ['admin'] })
      setMsg({ ok: true, text })
    } catch (e) {
      setMsg({ ok: false, text: (e as Error).message })
    }
  }

  return (
    <>
      <div className="page-head">
        <div>
          <div className="eyebrow">Administracija</div>
          <h1>Provjera majstora</h1>
        </div>
      </div>
      <p className="meta" style={{ marginTop: -8, marginBottom: 16, color: 'var(--muted)' }}>
        Sustav provjerava samo da OIB ima 11 znamenki. Prije odobravanja provjerite naziv i OIB u obrtnom ili sudskom registru.
      </p>
      <div className="chips" style={{ marginBottom: 18 }}>
        {tabs.map(t => <button key={t.status} className={`chip ${status === t.status ? 'on' : ''}`} onClick={() => setStatus(t.status)}>{t.label}</button>)}
      </div>
      {msg && <div className={msg.ok ? 'success' : 'error'} role="status" style={{ marginBottom: 16 }}>{msg.text}</div>}
      {list.isLoading && <Skeleton kind="cards" />}
      {list.error && <div className="error" role="alert">{(list.error as Error).message}</div>}
      {list.data?.length === 0 && <div className="empty">Nema zahtjeva u ovoj skupini.</div>}
      <div className="grid">
        {list.data?.map(v => (
          <article key={v.id} className="card">
            <div className="row">
              <Link to={`/majstori/${v.contractorProfileId}`} style={{ fontWeight: 600, fontSize: 17 }}>{v.contractorName}</Link>
              <span className="meta">{timeAgo(v.submittedAt)}</span>
            </div>
            <div className="list">
              <div><span>Oblik</span><b>{businessTypeLabel[v.businessType]}</b></div>
              <div><span>Naziv</span><b>{v.businessName}</b></div>
              <div><span>OIB</span><b>{v.oib}</b></div>
              <div><span>E-mail</span><b>{v.contractorEmail}</b></div>
            </div>
            {v.note && <p className="desc">{v.note}</p>}
            {v.adminNote && <p className="desc"><b>Razlog odbijanja:</b> {v.adminNote}</p>}
            {v.status === 'Pending' && (rejecting === v.id ? (
              <div className="form">
                <label className="field">Razlog odbijanja (vidi ga majstor)
                  <textarea maxLength={1000} value={note} onChange={e => setNote(e.target.value)} />
                </label>
                <div className="row" style={{ justifyContent: 'flex-end' }}>
                  <button className="btn small" onClick={() => setRejecting(null)}>Odustani</button>
                  <button className="btn small primary" disabled={!note.trim()}
                    onClick={() => act(() => post(`/admin/verifications/${v.id}/reject`, { note }), `Zahtjev majstora ${v.contractorName} je odbijen.`)}>Odbij zahtjev</button>
                </div>
              </div>
            ) : (
              <div className="card-foot">
                <button className="btn small" onClick={() => { setRejecting(v.id); setNote('') }}>Odbij</button>
                <button className="btn small primary" onClick={() => act(() => post(`/admin/verifications/${v.id}/approve`), `${v.contractorName} je sada provjeren majstor.`)}>Odobri</button>
              </div>
            ))}
            {v.status === 'Approved' && (
              <div className="card-foot">
                <span className="tag ok">Odobreno</span>
                <button className="btn small" onClick={() => act(() => post(`/admin/contractors/${v.contractorProfileId}/revoke-verification`), `Oznaka provjere je uklonjena za ${v.contractorName}.`)}>Ukloni oznaku</button>
              </div>
            )}
          </article>
        ))}
      </div>
    </>
  )
}
