import { useEffect, useRef, useState, type ChangeEvent, type ReactNode } from 'react'
import { useQuery } from '@tanstack/react-query'
import { apiBlob, type WorkPhoto } from './api'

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
export function Photo({ id, path, alt, action = 'Povećaj', full = false, onOpen, onRemove }: { id: number; path: string; alt: string; action?: string; full?: boolean; onOpen: () => void; onRemove?: () => void }) {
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

/** Veći prikaz fotografije, s opisom ako ga ima. */
// eslint-disable-next-line react-refresh/only-export-components
export function usePhotoDialog(path: string, label: string) {
  const ref = useRef<HTMLDialogElement>(null)
  const [open, setOpen] = useState<{ id: number; caption?: string }>()
  const dialog = (
    <dialog ref={ref} className="photo-dialog" aria-label={label} onClick={() => ref.current?.close()}>
      {open && <LargePhoto key={open.id} id={open.id} path={path} alt={`Uvećana ${label.toLowerCase()}`} />}
      {open?.caption && <p>{open.caption}</p>}
      <button type="button" className="btn small">Zatvori</button>
    </dialog>
  )
  return { show: (id: number, caption?: string) => { setOpen({ id, caption }); ref.current?.showModal() }, dialog }
}

/** Fotografije kvara uz zahtjev, slike iz razgovora ili uz recenziju; klik otvara veći prikaz. */
export function PhotoStrip({ ids, onRemove, path = '/photos', label = 'Fotografija kvara' }: {
  ids: number[]; onRemove?: (id: number) => void; path?: string; label?: string
}) {
  const { show, dialog } = usePhotoDialog(path, label)
  if (ids.length === 0) return null
  return (
    <div className="photos">
      {ids.map((id, i) => (
        <Photo key={id} id={id} path={path} alt={`${label} ${i + 1}`} onRemove={onRemove && (() => onRemove(id))} onOpen={() => show(id)} />
      ))}
      {dialog}
    </div>
  )
}

/** Koliko se radova vidi prije „Prikaži svih”: jedan red. */
const WORKS_SHOWN = 4

/** Slike radova na profilu majstora. */
export function Works({ works }: { works: WorkPhoto[] }) {
  const { show, dialog } = usePhotoDialog('/works', 'Slika rada')
  const [all, setAll] = useState(false)
  if (works.length === 0) return null
  return (
    <section aria-label="Radovi">
      <h2 style={{ fontSize: 18, marginBottom: 8 }}>Radovi</h2>
      <div className="works">
        {(all ? works : works.slice(0, WORKS_SHOWN)).map((w, i) => (
          <div key={w.id} className="work">
            <Photo id={w.id} path="/works" alt={w.caption || `Rad ${i + 1}`} onOpen={() => show(w.id, w.caption)} />
            {w.caption && <span>{w.caption}</span>}
          </div>
        ))}
      </div>
      {works.length > WORKS_SHOWN && <button type="button" className="link-btn works-more" onClick={() => setAll(!all)}>{all ? 'Prikaži manje' : `Prikaži svih ${works.length}`}</button>}
      {dialog}
    </section>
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
  const { show, dialog } = usePhotoDialog('/photos', 'Fotografija kvara')
  const [picked, setPicked] = useState(ids[0])
  const main = ids.includes(picked) ? picked : ids[0]
  const alt = (id: number) => `Fotografija kvara ${ids.indexOf(id) + 1}`
  return (
    <div className="job-photos">
      <Photo key={main} id={main} path="/photos" alt={alt(main)} full onOpen={() => show(main)} />
      {ids.length > 1 && (
        <div className="photos">
          {ids.filter(id => id !== main).map(id => <Photo key={id} id={id} path="/photos" alt={alt(id)} action="Prikaži" onOpen={() => setPicked(id)} />)}
        </div>
      )}
      {dialog}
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

/** Gumb za odabir slika, ili uz tile iscrtkano polje u nizu sličica. */
export function PhotoInput({ label, disabled, single, tile, onPick }: { label: string; disabled?: boolean; single?: boolean; tile?: boolean; onPick: (files: File[]) => void }) {
  function change(e: ChangeEvent<HTMLInputElement>) {
    const files = [...(e.target.files ?? [])]
    e.target.value = '' // ista datoteka može se odabrati ponovno
    if (files.length) onPick(files)
  }
  return (
    <label className={`${tile ? 'photo-tile' : 'btn small'} photo-input ${disabled ? 'disabled' : ''}`}>
      {label}
      <input type="file" accept="image/*" multiple={!single} disabled={disabled} onChange={change} />
    </label>
  )
}
