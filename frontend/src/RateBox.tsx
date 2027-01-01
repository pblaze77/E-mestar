import { useState, type FormEvent } from 'react'
import { Icon } from './icons'

const words = ['Loše', 'Slabo', 'Dobro', 'Vrlo dobro', 'Izvrsno']

/** Ocjena majstora nakon završenog posla: pet zvjezdica i komentar koji nije obavezan. */
export function RateBox({ onSend }: { onSend: (rating: number, comment: string) => Promise<unknown> }) {
  const [rating, setRating] = useState(0) // ništa nije unaprijed odabrano, da ocjena bude klijentova
  const [comment, setComment] = useState('')
  const [busy, setBusy] = useState(false)

  async function submit(e: FormEvent) {
    e.preventDefault()
    setBusy(true)
    try { await onSend(rating, comment) } finally { setBusy(false) }
  }

  return (
    <form className="rate" onSubmit={e => { void submit(e) }}>
      <fieldset>
        <legend>Koliko ste zadovoljni poslom?</legend>
        <div className="rate-stars">
          {words.map((word, i) => (
            <label key={word} className={i < rating ? 'on' : ''}>
              <input type="radio" name="rating" required value={i + 1} checked={rating === i + 1} onChange={() => setRating(i + 1)} aria-label={`${i + 1} od 5, ${word.toLowerCase()}`} />
              <Icon name="star" size={44} width={1.4} />
            </label>
          ))}
        </div>
        <span className="rate-word" aria-hidden="true">{rating ? words[rating - 1] : 'Dodirnite zvjezdicu'}</span>
      </fieldset>
      {rating > 0 && (
        <label className="field">Komentar (nije obavezno)
          <textarea value={comment} maxLength={1000} onChange={e => setComment(e.target.value)} placeholder="Što je bilo dobro, a što bi moglo bolje" />
        </label>
      )}
      <button className="btn primary" disabled={!rating || busy}>Pošalji recenziju</button>
    </form>
  )
}
