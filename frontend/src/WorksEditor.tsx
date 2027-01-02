import { useState } from 'react'
import { useQueryClient } from '@tanstack/react-query'
import { api, put, type WorkPhoto } from './api'
import { MAX_WORKS, preparePhoto, uploadWork } from './photos'
import { Photo, PhotoInput, usePhotoDialog } from './PhotoStrip'

/** Slike radova u „Moj profil”. Spremaju se odmah, neovisno o ostatku obrasca. */
export function WorksEditor({ works }: { works: WorkPhoto[] }) {
  const qc = useQueryClient()
  const [progress, setProgress] = useState('')
  const [error, setError] = useState('')
  const { show, dialog } = usePhotoDialog('/works', 'Slika rada')
  const free = MAX_WORKS - works.length

  async function act(fn: () => Promise<unknown>) {
    setError('')
    try { await fn() } catch (e) { setError((e as Error).message) }
    await qc.invalidateQueries({ queryKey: ['contractor'] }) // i nakon greške, jer je dio slika možda spremljen
  }

  async function add(files: File[]) {
    const chosen = files.slice(0, free)
    await act(async () => {
      for (const [i, file] of chosen.entries()) {
        setProgress(chosen.length > 1 ? `Šalje se ${i + 1} od ${chosen.length}…` : 'Šalje se…')
        await uploadWork(await preparePhoto(file))
      }
      if (files.length > free) throw new Error(`Na profilu može biti najviše ${MAX_WORKS} slika radova, ostale su izostavljene.`)
    })
    setProgress('')
  }

  return (
    <section className="card form" id="radovi" aria-label="Slike radova">
      <div className="row"><h2>Slike radova</h2><span className="meta">{works.length} od {MAX_WORKS}</span></div>
      <span className="meta">Klijent ih vidi na vrhu vašeg profila. Opis nije obavezan.</span>
      {error && <div className="error" role="alert">{error}</div>}
      <div className="works">
        {works.map((w, i) => {
          const name = w.caption || `Rad ${i + 1}`
          return (
            <div key={w.id} className="work">
              <Photo id={w.id} path="/works" alt={name} onOpen={() => show(w.id, w.caption)}
                onRemove={() => { if (window.confirm('Obrisati sliku s profila?')) void act(() => api(`/contractors/me/works/${w.id}`, { method: 'DELETE' })) }} />
              <Caption key={w.caption} label={`Opis slike ${i + 1}`} value={w.caption} onSave={caption => act(() => put(`/contractors/me/works/${w.id}`, { caption }))} />
            </div>
          )
        })}
        {free > 0 && <PhotoInput tile label={progress || '+ Dodaj slike'} disabled={!!progress} onPick={files => { void add(files) }} />}
      </div>
      {dialog}
    </section>
  )
}

/** Opis se sprema kad korisnik izađe iz polja ili pritisne Enter, koji ovdje ne smije poslati cijeli profil. */
function Caption({ label, value, onSave }: { label: string; value: string; onSave: (caption: string) => Promise<void> }) {
  const [text, setText] = useState(value)
  return (
    <input aria-label={label} placeholder="Opis" maxLength={80} value={text} onChange={e => setText(e.target.value)}
      onKeyDown={e => { if (e.key === 'Enter') { e.preventDefault(); e.currentTarget.blur() } }}
      onBlur={() => { if (text.trim() !== value) void onSave(text.trim()) }} />
  )
}
