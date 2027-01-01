import { useEffect, useRef, useState, type FormEvent } from 'react'
import { useLocation, useNavigate, useSearchParams } from 'react-router-dom'
import { useQuery, useQueryClient } from '@tanstack/react-query'
import { api, OTHER_MAX, OTHER_SERVICE, post, urgencyLabel, type Category, type ContractorProfile, type Job, type Urgency } from '../api'
import { cities, type City } from '../city'
import { PriceRangeBox, Skeleton } from '../components'
import { Icon } from '../icons'
import { usePriceRange } from '../prices'
import { serviceStyle } from '../services'
import { Steps } from '../Steps'
import { useAuth } from '../useAuth'
import { useSteps } from '../useSteps'
import { MAX_PHOTOS, preparePhoto, uploadPhoto } from '../photos'
import { PhotoInput, PhotoPreview } from '../PhotoStrip'

/** Primjer naslova uz odabranu uslugu. */
const example: Record<string, string> = { 'Vodoinstalater': 'npr. Curi slavina u kuhinji', 'Električar': 'npr. Ne radi utičnica u sobi', 'Stolar': 'npr. Vrata zapinju o pod', 'Ličilac': 'npr. Bojenje dnevnog boravka', 'Montaža namještaja': 'npr. Sastavljanje ormara' }
const urgencyHint: Record<Urgency, string> = { Urgent: 'Treba što prije, npr. curi voda', ThisWeek: 'Može pričekati nekoliko dana', Flexible: 'Termin ćemo dogovoriti' }

/** Novi zahtjev u četiri koraka: usluga, opis i slike, mjesto i vrijeme, pregled. */
export default function NewJobPage() {
  const { city: home } = useAuth()
  const [otherCity, setOtherCity] = useState<City | null>(null) // vrijedi samo za ovaj zahtjev
  const city = otherCity ?? home
  const navigate = useNavigate()
  const { state } = useLocation()
  const qc = useQueryClient()
  const { data: categories = [] } = useQuery({ queryKey: ['categories'], queryFn: () => api<Category[]>('/categories') })
  const [search, setSearch] = useSearchParams()
  const targetId = search.get('majstor') // s profila majstora: zahtjev vidi samo on
  const target = useQuery({ queryKey: ['contractor', targetId], queryFn: () => api<ContractorProfile>(`/contractors/${targetId}`), enabled: !!targetId })
  const preselected = Number(search.get('usluga')) // s profila majstora koji nudi jednu uslugu
  const [picked, setCategoryId] = useState<number | null>(preselected || null)
  const offered = targetId ? target.data?.services.map(s => s.categoryId) ?? [] : null
  const categoryId = !offered ? picked : offered.length === 1 ? offered[0] : picked && offered.includes(picked) ? picked : null
  const [typedOther, setOther] = useState<string | null>(null)
  const other = typedOther ?? target.data?.services.find(s => s.categoryId === OTHER_SERVICE)?.otherService ?? ''
  const [title, setTitle] = useState('')
  const [description, setDescription] = useState('')
  const [address, setAddress] = useState('')
  const [urgency, setUrgency] = useState<Urgency>('ThisWeek')
  const [photos, setPhotos] = useState<Blob[]>([])
  const isOther = categoryId === OTHER_SERVICE
  const first = offered?.length === 1 && !isOther ? 1 : 0 // majstor nudi jednu uslugu, pa nema što birati
  const { step, go } = useSteps(first)
  const range = usePriceRange(categoryId ?? undefined, city ?? undefined)
  const heading = useRef<HTMLHeadingElement>(null)
  useEffect(() => { if (step === 3) heading.current?.focus() }, [step])
  const [error, setError] = useState('')
  const [busy, setBusy] = useState(false)

  const move = (to: number) => { setError(''); go(to) }
  /** Odustaje od odabranog majstora, a usluga odabrana prema njemu ostaje. */
  function publishToAll() {
    setCategoryId(categoryId); setOther(other)
    setSearch({}, { replace: true, state })
  }

  async function addPhotos(files: File[]) {
    setError('')
    try {
      const prepared = await Promise.all(files.slice(0, MAX_PHOTOS - photos.length).map(preparePhoto))
      setPhotos(list => [...list, ...prepared].slice(0, MAX_PHOTOS))
      if (files.length > MAX_PHOTOS - photos.length) setError(`Uz zahtjev idu najviše ${MAX_PHOTOS} fotografije, ostale su izostavljene.`)
    } catch (err) {
      setError((err as Error).message)
    }
  }

  async function submit(e: FormEvent) {
    e.preventDefault()
    if (!categoryId) { setError('Odaberite vrstu usluge.'); return }
    if (isOther && !other.trim()) { setError('Upišite koja vam usluga treba.'); return }
    if (step === 1 && (!title.trim() || !description.trim())) { setError('Upišite naslov i opis.'); return }
    if (step === 2 && !address.trim()) { setError('Upišite ulicu i kućni broj.'); return }
    if (step < 3) { move(step + 1); return }
    setBusy(true); setError('')
    try {
      const job = await post<Job>('/jobs', { serviceCategoryId: categoryId, title, description, city, urgency, paymentMethod: 'Cash', address, contractorProfileId: targetId ? Number(targetId) : null, otherService: isOther ? other : null })
      // Zahtjev je već objavljen, pa neuspjelo slanje slike ne smije vratiti korisnika na obrazac.
      let photoError = ''
      for (const photo of photos) {
        try { await uploadPhoto(job.id, photo) } catch (err) { photoError = (err as Error).message }
      }
      await qc.invalidateQueries({ queryKey: ['jobs'] })
      navigate(`/zahtjevi/${job.id}`, { state: photoError ? { photoError } : null })
    } catch (err) {
      setError((err as Error).message)
    } finally {
      setBusy(false)
    }
  }

  if (targetId && target.isLoading) return <Skeleton kind="page" />
  const service = categories.find(c => c.id === categoryId)?.name ?? ''
  const [serviceIcon, serviceBg, serviceFg] = serviceStyle(service)
  const previews = photos.length > 0 && (
    <div className="photos">{photos.map((p, i) => <PhotoPreview key={i} photo={p} index={i} onRemove={() => setPhotos(photos.filter(x => x !== p))} />)}</div>
  )
  const line = (label: string, value: string, to?: number) => (
    <div className="sum">
      <div><span>{label}</span><b>{value}</b></div>
      {to !== undefined && <button type="button" className="link-btn" aria-label={`Promijeni: ${label}`} disabled={busy} onClick={() => move(to)}>Promijeni</button>}
    </div>
  )

  return (
    <form className="job-steps" onSubmit={submit}>
      <Steps step={step - first + 1} of={4 - first} disabled={busy} onBack={step > first ? () => move(step - 1) : undefined} />
      <h1 className="step-title" ref={heading} tabIndex={-1}>{['Što treba popraviti?', 'Opišite kvar', 'Gdje i kada?', targetId ? 'Provjerite prije slanja' : 'Provjerite prije objave'][step]}</h1>
      {targetId && (target.error
        ? <div className="error" role="alert">Majstor više nije dostupan. <button type="button" className="link-btn" onClick={publishToAll}>Objavi svima</button></div>
        : <div className="direct"><span>Zahtjev vidi samo <b>{target.data?.fullName}</b>.</span><button type="button" className="link-btn" disabled={busy} onClick={publishToAll}>Ipak objavi svima</button></div>)}

      {step === 0 && (
        <div className="service-grid" role="group" aria-label="Vrsta usluge">
          {categories.filter(c => !offered || offered.includes(c.id)).map(c => {
            const [icon, background, color] = serviceStyle(c.name)
            return (
              <button type="button" key={c.id} className={`service ${categoryId === c.id ? 'on' : ''}`} aria-pressed={categoryId === c.id} style={{ background, color }}
                onClick={() => { setCategoryId(c.id); if (c.id !== OTHER_SERVICE) move(1) }}>
                <Icon name={icon} size={50} width={1.7} />{c.name}
              </button>
            )
          })}
        </div>
      )}
      {step === 0 && isOther && (
        <label className="field">Koja usluga vam treba
          <input required autoFocus maxLength={OTHER_MAX} value={other} onChange={e => setOther(e.target.value)} placeholder="npr. Bravar" />
        </label>
      )}

      {step === 1 && (
        <div className="form card">
          <label className="field">Naslov
            <input required autoFocus maxLength={150} value={title} onChange={e => setTitle(e.target.value)} placeholder={example[service] ?? 'npr. Škripi kapija'} />
          </label>
          <label className="field">Opis problema
            <textarea required maxLength={2000} value={description} onChange={e => setDescription(e.target.value)} placeholder="Što se dogodilo, koliko je staro, ima li materijala" />
          </label>
          <div className="field">Slike kvara (nije obavezno, najviše {MAX_PHOTOS})
            {previews}
            <PhotoInput label="Dodaj fotografije" disabled={photos.length >= MAX_PHOTOS} onPick={addPhotos} />
            <span className="hint">{targetId ? 'Vidi ih samo majstor kojem šaljete zahtjev.' : 'Vide ih svi majstori dok je zahtjev otvoren.'} Pazite da se na slici ne vide osobni podaci.</span>
          </div>
        </div>
      )}

      {step === 2 && (
        <div className="form card">
          <div className="field" role="group" aria-label="Lokacija">Grad
            <div className="chips">
              {cities.map(c => <button type="button" key={c} className={`chip ${city === c ? 'on' : ''}`} aria-pressed={city === c} onClick={() => setOtherCity(c)}>{c}</button>)}
            </div>
          </div>
          <label className="field">Ulica i kućni broj
            <input required autoFocus maxLength={200} autoComplete="street-address" value={address} onChange={e => setAddress(e.target.value)} placeholder="npr. Ulica slobode 5, 2. kat" />
            <span className="hint">Vidi je samo majstor čiju ponudu prihvatite. Ostali vide samo grad.</span>
          </label>
          <div className="field" role="group" aria-label="Kada vam odgovara">Kada vam odgovara
            <div className="whens">
              {(Object.keys(urgencyLabel) as Urgency[]).map(u => (
                <button type="button" key={u} className={`when ${urgency === u ? 'on' : ''}`} aria-pressed={urgency === u} onClick={() => setUrgency(u)}><b>{urgencyLabel[u]}</b>{urgencyHint[u]}</button>
              ))}
            </div>
          </div>
        </div>
      )}

      {step === 3 && (
        <>
          <div className="card">
            <div className="sum-head">
              <span className="service-icon" style={{ background: serviceBg, color: serviceFg }}><Icon name={serviceIcon} size={29} /></span>
              <div><h3>{title}</h3><span className="meta">{isOther ? `${service}: ${other.trim()}` : service}</span></div>
            </div>
            <p className="desc">{description}</p>
            {previews}
            <button type="button" className="link-btn" disabled={busy} onClick={() => move(1)}>Uredi opis i slike</button>
            <div>
              {line('Adresa', `${address}, ${city}`, 2)}
              {line('Kada', urgencyLabel[urgency], 2)}
              {line('Plaćanje', 'Gotovinom, izravno majstoru')}
            </div>
          </div>
          {!range.isLoading && <div className="card"><PriceRangeBox range={range.data} /></div>}
        </>
      )}

      {error && <div className="error" role="alert">{error}</div>}
      {(step > 0 || categoryId) && (
        <div className="step-foot">
          {/* drugi klik dvostrukog klika na „Dalje” ne smije objaviti zahtjev */}
          <button key={step} className="btn primary" disabled={busy || (!!targetId && !target.data)} onClick={e => { if (e.detail > 1) e.preventDefault() }}>
            {step < 3 ? 'Dalje' : busy ? 'Slanje…' : targetId ? 'Pošalji zahtjev' : 'Objavi zahtjev'}
          </button>
        </div>
      )}
    </form>
  )
}
