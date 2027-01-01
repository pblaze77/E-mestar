import { useState } from 'react'
import { useQueryClient } from '@tanstack/react-query'
import { ApiError, put, todayIso, type MyOffer } from './api'
import { visitTime } from './visit'
import { VisitInput } from './VisitBox'

/** Uređivanje poslane ponude u samoj kartici, dok klijent ne odluči. */
export function EditOfferBox({ offer, onClose, onDone }: { offer: MyOffer; onClose: () => void; onDone: (msg: { ok: boolean; text: string }) => void }) {
  const qc = useQueryClient()
  const [initial] = useState(() => ({
    price: String(offer.price), note: offer.note,
    visitAt: offer.offeredVisitAt ? `${todayIso(new Date(offer.offeredVisitAt))}T${visitTime(offer.offeredVisitAt)}` : '',
  }))
  const [form, setForm] = useState(initial)
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState('')

  async function save() {
    if (Number(form.price) === offer.price && form.note === initial.note && form.visitAt === initial.visitAt) { onClose(); return }
    setError(''); setBusy(true)
    try {
      await put(`/offers/${offer.id}`, { price: Number(form.price), note: form.note, visitAt: new Date(form.visitAt).toISOString() })
      await qc.invalidateQueries({ queryKey: ['my-offers'] })
      onDone({ ok: true, text: 'Ponuda je promijenjena, klijent je obaviješten.' })
    } catch (e) {
      const text = (e as Error).message
      if (e instanceof ApiError && e.status === 409) { // klijent je u međuvremenu odlučio
        await qc.invalidateQueries({ queryKey: ['my-offers'] })
        onDone({ ok: false, text })
        return
      }
      setError(text)
      setBusy(false)
    }
  }

  return (
    <form className="form offer-edit" onSubmit={e => { e.preventDefault(); void save() }}>
      <label className="field">Cijena (€)
        <input type="number" min={1} step="0.01" required value={form.price} onChange={e => setForm({ ...form, price: e.target.value })} />
      </label>
      <VisitInput label="Kada možete doći" value={form.visitAt} onChange={visitAt => setForm({ ...form, visitAt })} />
      <label className="field">Napomena
        <textarea maxLength={1000} value={form.note} onChange={e => setForm({ ...form, note: e.target.value })} placeholder="Što je uključeno u cijenu" />
      </label>
      {error && <div className="error" role="alert">{error}</div>}
      <div className="offer-actions">
        <button type="button" className="btn small" disabled={busy} onClick={onClose}>Odustani</button>
        <button className="btn small primary" disabled={busy || !form.price || !form.visitAt}>Spremi izmjene</button>
      </div>
    </form>
  )
}
