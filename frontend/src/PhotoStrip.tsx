import { useEffect, useRef, useState, type ChangeEvent } from 'react'
import { useQuery } from '@tanstack/react-query'
import { apiBlob } from './api'

/** Prikazuje sliku iz memorije u elementu <img>; adresa se oslobađa kad slika više nije na stranici. */
function useBlobImage(blob: Blob | undefined) {
  const img = useRef<HTMLImageElement>(null)
  useEffect(() => {
    if (!blob || !img.current) return
    const url = URL.createObjectURL(blob)
    img.current.src = url
    return () => URL.revokeObjectURL(url)
  }, [blob])
  return img
}

function Photo({ id, path, alt, onOpen, onRemove }: { id: number; path: string; alt: string; onOpen: (url: string) => void; onRemove?: () => void }) {
  // Fotografija traži prijavu pa se ne može učitati običnim <img src>, nego zahtjevom s tokenom.
  const { data, isError } = useQuery({ queryKey: ['photo', path, id], queryFn: () => apiBlob(`${path}/${id}`), staleTime: Infinity })
  const img = useBlobImage(data)
  return (
    <div className="photo">
      {data
        ? <button type="button" onClick={() => img.current && onOpen(img.current.src)} aria-label={`Povećaj: ${alt}`}><img ref={img} alt={alt} /></button>
        : <span className="meta">{isError ? 'Nije dostupna' : 'Učitavanje…'}</span>}
      {onRemove && <button type="button" className="photo-remove" aria-label={`Ukloni: ${alt}`} onClick={onRemove}>×</button>}
    </div>
  )
}

/** Fotografije kvara uz zahtjev ili slike iz razgovora; klik otvara veći prikaz. */
export function PhotoStrip({ ids, onRemove, path = '/photos', label = 'Fotografija kvara' }: {
  ids: number[]; onRemove?: (id: number) => void; path?: string; label?: string
}) {
  const dialog = useRef<HTMLDialogElement>(null)
  const [open, setOpen] = useState<string>()
  if (ids.length === 0) return null
  return (
    <div className="photos">
      {ids.map((id, i) => (
        <Photo key={id} id={id} path={path} alt={`${label} ${i + 1}`} onRemove={onRemove && (() => onRemove(id))}
          onOpen={url => { setOpen(url); dialog.current?.showModal() }} />
      ))}
      <dialog ref={dialog} className="photo-dialog" aria-label={label} onClick={() => dialog.current?.close()}>
        {open && <img src={open} alt={`Uvećana ${label.toLowerCase()}`} />}
        <button type="button" className="btn small">Zatvori</button>
      </dialog>
    </div>
  )
}

/** Pregled odabrane slike prije objave zahtjeva. */
export function PhotoPreview({ photo, index, onRemove }: { photo: Blob; index: number; onRemove: () => void }) {
  const img = useBlobImage(photo)
  return (
    <div className="photo">
      <img ref={img} alt={`Odabrana fotografija ${index + 1}`} />
      <button type="button" className="photo-remove" aria-label={`Ukloni fotografiju ${index + 1}`} onClick={onRemove}>×</button>
    </div>
  )
}

export function PhotoInput({ label, disabled, single, onPick }: { label: string; disabled?: boolean; single?: boolean; onPick: (files: File[]) => void }) {
  function change(e: ChangeEvent<HTMLInputElement>) {
    const files = [...(e.target.files ?? [])]
    e.target.value = '' // ista datoteka može se odabrati ponovno
    if (files.length) onPick(files)
  }
  return (
    <label className={`btn small photo-input ${disabled ? 'disabled' : ''}`}>
      {label}
      <input type="file" accept="image/*" multiple={!single} disabled={disabled} onChange={change} />
    </label>
  )
}
