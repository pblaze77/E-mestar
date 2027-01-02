import { useState, type FormEvent } from 'react'
import { Icon } from './icons'
import { MAX_PHOTOS, preparePhoto } from './photos'
import { PhotoInput, PhotoPreview } from './PhotoStrip'

const words = ['Loše', 'Slabo', 'Dobro', 'Vrlo dobro', 'Izvrsno']

/** Ocjena majstora nakon završenog posla: pet zvjezdica te komentar i slike, koji nisu obavezni. */
export function RateBox({ onSend }: { onSend: (rating: number, comment: string, photos: Blob[]) => Promise<unknown> }) {
  const [rating, setRating] = useState(0) // ništa nije unaprijed odabrano, da ocjena bude klijentova
  const [comment, setComment] = useState('')
  const [photos, setPhotos] = useState<Blob[]>([])
  const [error, setError] = useState('')
  const [busy, setBusy] = useState(false)

  async function submit(e: FormEvent) {
    e.preventDefault()
    setBusy(true)
    try { await onSend(rating, comment, photos) } finally { setBusy(false) }
  }

  async function addPhotos(files: File[]) {
    setError(''); setBusy(true)
    const free = MAX_PHOTOS - photos.length
    try {
      const prepared = await Promise.all(files.slice(0, free).map(preparePhoto))
      setPhotos(list => [...list, ...prepared])
      if (files.length > free) setError(`Uz recenziju idu najviše ${MAX_PHOTOS} slike, ostale su izostavljene.`)
    } catch (e) {
      setError((e as Error).message)
    } finally {
      setBusy(false)
    }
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
      {rating > 0 && (
        <div className="field" role="group" aria-label="Slike završenog rada">Slike završenog rada (nije obavezno)
          <div className="photos">
            {photos.map((p, i) => <PhotoPreview key={i} photo={p} index={i} onRemove={() => setPhotos(photos.filter(x => x !== p))} />)}
            {photos.length < MAX_PHOTOS && <PhotoInput tile label="+ Dodaj" disabled={busy} onPick={files => { void addPhotos(files) }} />}
          </div>
          <span className="hint">Najviše {MAX_PHOTOS}. Vide ih svi koji otvore profil majstora.</span>
          {error && <div className="error" role="alert">{error}</div>}
        </div>
      )}
      <button className="btn primary" disabled={!rating || busy}>Pošalji recenziju</button>
    </form>
  )
}
