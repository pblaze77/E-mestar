import { useState, type FormEvent } from 'react'
import { useNavigate, useSearchParams } from 'react-router-dom'
import { useQuery, useQueryClient } from '@tanstack/react-query'
import { api, OTHER_MAX, OTHER_SERVICE, paymentLabel, post, urgencyLabel, type Category, type ContractorProfile, type Job, type PaymentMethod, type Urgency } from '../api'
import { cities, type City } from '../city'
import { useAuth } from '../useAuth'
import { MAX_PHOTOS, preparePhoto, uploadPhoto } from '../photos'
import { PhotoInput, PhotoPreview } from '../PhotoStrip'

export default function NewJobPage() {
  const { city: home } = useAuth()
  const [otherCity, setOtherCity] = useState<City | null>(null) // vrijedi samo za ovaj zahtjev
  const city = otherCity ?? home
  const navigate = useNavigate()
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
  const [paymentMethod, setPaymentMethod] = useState<PaymentMethod>('Cash')
  const [photos, setPhotos] = useState<Blob[]>([])
  const [error, setError] = useState('')
  const [busy, setBusy] = useState(false)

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
    if (categoryId === OTHER_SERVICE && !other.trim()) { setError('Upišite koja vam usluga treba.'); return }
    setBusy(true); setError('')
    try {
      const job = await post<Job>('/jobs', { serviceCategoryId: categoryId, title, description, city, urgency, paymentMethod, address, contractorProfileId: targetId ? Number(targetId) : null, otherService: categoryId === OTHER_SERVICE ? other : null })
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

  return (
    <div style={{ maxWidth: 640 }}>
      <div className="page-head"><h1>Novi zahtjev</h1></div>
      <form className="form card" onSubmit={submit} style={{ padding: 24 }}>
        {error && <div className="error" role="alert">{error}</div>}
        {targetId && (target.error
          ? <div className="error" role="alert">Majstor više nije dostupan. <button type="button" className="link-btn" onClick={() => setSearch({})}>Objavi svima</button></div>
          : <div className="direct"><span>Zahtjev vidi samo <b>{target.data?.fullName ?? '…'}</b>.</span><button type="button" className="link-btn" onClick={() => setSearch({})}>Ipak objavi svima</button></div>)}
        <div className="field">Vrsta usluge
          <div className="chips">
            {categories.filter(c => !offered || offered.includes(c.id)).map(c => (
              <button type="button" key={c.id} className={`chip ${categoryId === c.id ? 'on' : ''}`} onClick={() => setCategoryId(c.id)}>{c.name}</button>
            ))}
          </div>
        </div>
        {categoryId === OTHER_SERVICE && (
          <label className="field">Koja usluga vam treba
            <input required maxLength={OTHER_MAX} value={other} onChange={e => setOther(e.target.value)} placeholder="npr. Bravar" />
          </label>
        )}
        <label className="field">Naslov
          <input required maxLength={150} value={title} onChange={e => setTitle(e.target.value)} placeholder="npr. Curi slavina u kuhinji" />
        </label>
        <label className="field">Opis problema
          <textarea required maxLength={2000} value={description} onChange={e => setDescription(e.target.value)} placeholder="Što se dogodilo, od kada, ima li dodatnih detalja" />
        </label>
        <div className="field">Fotografije kvara (nije obavezno, najviše {MAX_PHOTOS})
          {photos.length > 0 && (
            <div className="photos">
              {photos.map((p, i) => <PhotoPreview key={i} photo={p} index={i} onRemove={() => setPhotos(photos.filter(x => x !== p))} />)}
            </div>
          )}
          <PhotoInput label="Dodaj fotografije" disabled={busy || photos.length >= MAX_PHOTOS} onPick={addPhotos} />
          <span className="hint">{targetId ? 'Vidi ih samo majstor kojem šaljete zahtjev.' : 'Vide ih svi majstori dok je zahtjev otvoren.'} Pazite da se na slici ne vide osobni podaci.</span>
        </div>
        <label className="field">Lokacija
          <select required value={city ?? ''} onChange={e => setOtherCity(e.target.value as City)}>
            {cities.map(c => <option key={c}>{c}</option>)}
          </select>
        </label>
        <label className="field">Ulica i kućni broj
          <input required maxLength={200} autoComplete="street-address" value={address} onChange={e => setAddress(e.target.value)} placeholder="npr. Ulica slobode 5, 2. kat" />
          <span className="hint">Vidi je samo majstor čiju ponudu prihvatite. Ostali vide samo grad.</span>
        </label>
        <div className="field">Kada vam odgovara
          <div className="chips">
            {(Object.keys(urgencyLabel) as Urgency[]).map(u => (
              <button type="button" key={u} className={`chip ${urgency === u ? 'on' : ''}`} onClick={() => setUrgency(u)}>{urgencyLabel[u]}</button>
            ))}
          </div>
        </div>
        <div className="field">Način plaćanja
          <div className="chips">
            {(Object.keys(paymentLabel) as PaymentMethod[]).map(p => (
              <button type="button" key={p} className={`chip ${paymentMethod === p ? 'on' : ''}`} aria-pressed={paymentMethod === p} onClick={() => setPaymentMethod(p)}>{paymentLabel[p]}</button>
            ))}
          </div>
          <span className="hint">Zasad je moguće samo plaćanje gotovinom. Majstor to vidi uz vaš zahtjev.</span>
        </div>
        <button className="btn primary" disabled={busy || (!!targetId && !target.data)}>{busy ? 'Slanje…' : targetId ? 'Pošalji zahtjev' : 'Objavi zahtjev'}</button>
      </form>
    </div>
  )
}
