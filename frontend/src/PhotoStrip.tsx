import { useEffect, useRef, useState, type ChangeEvent } from 'react'
import { useQuery } from '@tanstack/react-query'
import { apiBlob } from './api'

/** Adresa za prikaz slike iz memorije; oslobađa se kad slika više nije na stranici. */
function useObjectUrl(blob: Blob | undefined) {
  const [url, setUrl] = useState<string>()
  useEffect(() => {
    if (!blob) return
    const u = URL.createObjectURL(blob)
    setUrl(u)
    return () => URL.revokeObjectURL(u)
  }, [blob])
  return blob ? url : undefined
}

function Photo({ id, alt, onOpen, onRemove }: { id: number; alt: string; onOpen: (url: string) => void; onRemove?: () => void }) {
  // Fotografija traži prijavu pa se ne može učitati običnim <img src>, nego zahtjevom s tokenom.
  const { data, isError } = useQuery({ queryKey: ['photo', id], queryFn: () => apiBlob(`/photos/${id}`), staleTime: Infinity })
  const url = useObjectUrl(data)
  return (
    <div className="photo">
      {url
        ? <button type="button" onClick={() => onOpen(url)} aria-label={`Povećaj: ${alt}`}><img src={url} alt={alt} /></button>
        : <span className="meta">{isError ? 'Nije dostupna' : 'Učitavanje…'}</span>}
      {onRemove && <button type="button" className="photo-remove" aria-label={`Ukloni: ${alt}`} onClick={onRemove}>×</button>}
    </div>
  )
}

/** Fotografije kvara uz zahtjev; klik otvara veći prikaz. */
export function PhotoStrip({ ids, onRemove }: { ids: number[]; onRemove?: (id: number) => void }) {
  const dialog = useRef<HTMLDialogElement>(null)
  const [open, setOpen] = useState<string>()
  if (ids.length === 0) return null
  return (
    <div className="photos">
      {ids.map((id, i) => (
        <Photo key={id} id={id} alt={`Fotografija kvara ${i + 1}`} onRemove={onRemove && (() => onRemove(id))}
          onOpen={url => { setOpen(url); dialog.current?.showModal() }} />
      ))}
      <dialog ref={dialog} className="photo-dialog" aria-label="Fotografija kvara" onClick={() => dialog.current?.close()}>
        {open && <img src={open} alt="Uvećana fotografija kvara" />}
        <button type="button" className="btn small">Zatvori</button>
      </dialog>
    </div>
  )
}

/** Pregled odabrane slike prije objave zahtjeva. */
export function PhotoPreview({ photo, index, onRemove }: { photo: Blob; index: number; onRemove: () => void }) {
  const url = useObjectUrl(photo)
  return (
    <div className="photo">
      {url && <img src={url} alt={`Odabrana fotografija ${index + 1}`} />}
      <button type="button" className="photo-remove" aria-label={`Ukloni fotografiju ${index + 1}`} onClick={onRemove}>×</button>
    </div>
  )
}

export function PhotoInput({ label, disabled, onPick }: { label: string; disabled?: boolean; onPick: (files: File[]) => void }) {
  function change(e: ChangeEvent<HTMLInputElement>) {
    const files = [...(e.target.files ?? [])]
    e.target.value = '' // ista datoteka može se odabrati ponovno
    if (files.length) onPick(files)
  }
  return (
    <label className={`btn small photo-input ${disabled ? 'disabled' : ''}`}>
      {label}
      <input type="file" accept="image/*" multiple disabled={disabled} onChange={change} />
    </label>
  )
}
