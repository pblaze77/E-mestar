import { useEffect, useRef, useState, type ChangeEvent, type ReactNode } from 'react'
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

const usePhoto = (path: string, id: number, size: 'small' | 'full', enabled = true) =>
  useQuery({ queryKey: ['photo', path, id, size], queryFn: () => apiBlob(`${path}/${id}${size === 'small' ? '/small' : ''}`), staleTime: Infinity, enabled })

/** Sličica, ili uz full cijela fotografija, kojoj mala zauzima mjesto dok ne stigne. */
function Photo({ id, path, alt, action = 'Povećaj', full = false, onOpen, onRemove }: { id: number; path: string; alt: string; action?: string; full?: boolean; onOpen: () => void; onRemove?: () => void }) {
  // Fotografija traži prijavu pa se ne može učitati običnim <img src>, nego zahtjevom s tokenom.
  const small = usePhoto(path, id, 'small')
  const large = usePhoto(path, id, 'full', full)
  const data = large.data ?? small.data
  const img = useBlobImage(data)
  return (
    <div className="photo">
      {data
        ? <button type="button" onClick={onOpen} aria-label={`${action}: ${alt}`}><img ref={img} alt={alt} /></button>
        : <span className="meta">{small.isError ? 'Nije dostupna' : 'Učitavanje…'}</span>}
      {onRemove && <button type="button" className="photo-remove" aria-label={`Ukloni: ${alt}`} onClick={onRemove}>×</button>}
    </div>
  )
}

/** Uvećana fotografija. Dok cijela ne stigne, mala je razvučena na istu veličinu, pa prikaz ne skoči. */
function LargePhoto({ id, path, alt }: { id: number; path: string; alt: string }) {
  const small = usePhoto(path, id, 'small')
  const full = usePhoto(path, id, 'full')
  const img = useBlobImage(full.data ?? small.data)
  const [ratio, setRatio] = useState<number>()
  const width = !full.data && ratio ? `min(88vw, ${78 * ratio}vh, ${Math.round(1600 * Math.min(1, ratio))}px)` : undefined
  return <img ref={img} alt={alt} style={{ width }} onLoad={e => setRatio(e.currentTarget.naturalWidth / e.currentTarget.naturalHeight)} />
}

/** Fotografije kvara uz zahtjev ili slike iz razgovora; klik otvara veći prikaz. */
export function PhotoStrip({ ids, onRemove, path = '/photos', label = 'Fotografija kvara' }: {
  ids: number[]; onRemove?: (id: number) => void; path?: string; label?: string
}) {
  const dialog = useRef<HTMLDialogElement>(null)
  const [open, setOpen] = useState<number>()
  if (ids.length === 0) return null
  return (
    <div className="photos">
      {ids.map((id, i) => (
        <Photo key={id} id={id} path={path} alt={`${label} ${i + 1}`} onRemove={onRemove && (() => onRemove(id))}
          onOpen={() => { setOpen(id); dialog.current?.showModal() }} />
      ))}
      <dialog ref={dialog} className="photo-dialog" aria-label={label} onClick={() => dialog.current?.close()}>
        {open && <LargePhoto key={open} id={open} path={path} alt={`Uvećana ${label.toLowerCase()}`} />}
        <button type="button" className="btn small">Zatvori</button>
      </dialog>
    </div>
  )
}

/** Prva fotografija uz posao u popisu, s brojem ako ih je više; ako nije dostupna, zamjenjuje je ikona. */
export function PhotoThumb({ id, count, fallback }: { id: number; count: number; fallback: ReactNode }) {
  const { data, isError } = usePhoto('/photos', id, 'small')
  const img = useBlobImage(data)
  if (isError) return fallback
  return (
    <span className="job-thumb">
      {data && <img ref={img} alt="" />}
      {count > 1 && <span aria-label={`Broj fotografija: ${count}`}>{count}</span>}
    </span>
  )
}

/** Fotografije otvorenog posla: jedna je velika, a ostale su ispod nje. */
export function JobPhotos({ ids }: { ids: number[] }) {
  const dialog = useRef<HTMLDialogElement>(null)
  const [open, setOpen] = useState<number>()
  const [picked, setPicked] = useState(ids[0])
  const main = ids.includes(picked) ? picked : ids[0]
  const alt = (id: number) => `Fotografija kvara ${ids.indexOf(id) + 1}`
  return (
    <div className="job-photos">
      <Photo key={main} id={main} path="/photos" alt={alt(main)} full onOpen={() => { setOpen(main); dialog.current?.showModal() }} />
      {ids.length > 1 && (
        <div className="photos">
          {ids.filter(id => id !== main).map(id => <Photo key={id} id={id} path="/photos" alt={alt(id)} action="Prikaži" onOpen={() => setPicked(id)} />)}
        </div>
      )}
      <dialog ref={dialog} className="photo-dialog" aria-label="Fotografija kvara" onClick={() => dialog.current?.close()}>
        {open && <LargePhoto key={open} id={open} path="/photos" alt="Uvećana fotografija kvara" />}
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
