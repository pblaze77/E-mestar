import { useState } from 'react'
import { useQueryClient } from '@tanstack/react-query'
import { api, put, type Review } from './api'

/** Majstorov javni odgovor na recenziju; uz editable ga majstor upisuje, mijenja i briše na svojem profilu. */
export function ReviewReply({ review, editable }: { review: Review; editable: boolean }) {
  const qc = useQueryClient()
  const [text, setText] = useState<string | null>(null) // null dok se ne uređuje
  const [error, setError] = useState('')
  const [busy, setBusy] = useState(false)
  const path = `/contractors/reviews/${review.id}/reply`

  async function run(fn: () => Promise<unknown>) {
    setError(''); setBusy(true)
    try { await fn(); await qc.invalidateQueries({ queryKey: ['contractor'] }); setText(null) } catch (e) { setError((e as Error).message) }
    setBusy(false)
  }

  if (text !== null) return (
    <form className="form" onSubmit={e => { e.preventDefault(); void run(() => put(path, { text })) }}>
      <label className="field">Vaš odgovor
        <textarea required autoFocus maxLength={1000} value={text} onChange={e => setText(e.target.value)} />
        <span className="hint">Odgovor je javan i vide ga svi na vašem profilu.</span>
      </label>
      {error && <div className="error" role="alert">{error}</div>}
      <div className="chips">
        <button className="btn small primary" disabled={busy || !text.trim() || text.trim() === review.reply}>{review.reply ? 'Spremi' : 'Objavi odgovor'}</button>
        <button type="button" className="btn small" onClick={() => { setText(null); setError('') }}>Odustani</button>
      </div>
    </form>
  )
  return (
    <>
      {review.reply && (
        <div className="reply">
          <b>Odgovor majstora</b>
          <p className="desc">{review.reply}</p>
        </div>
      )}
      {error && <div className="error" role="alert">{error}</div>}
      {editable && (
        <div style={{ display: 'flex', gap: 16 }}>
          <button className="link-btn" onClick={() => setText(review.reply ?? '')}>{review.reply ? 'Uredi odgovor' : 'Odgovori'}</button>
          {review.reply && <button className="link-btn" style={{ color: 'var(--danger)' }} disabled={busy}
            onClick={() => { if (window.confirm('Izbrisati odgovor?')) void run(() => api(path, { method: 'DELETE' })) }}>Izbriši</button>}
        </div>
      )}
    </>
  )
}
