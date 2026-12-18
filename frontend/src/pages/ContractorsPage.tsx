import { useState } from 'react'
import { Link } from 'react-router-dom'
import { useQuery } from '@tanstack/react-query'
import { api, todayIso, type Category, type ContractorProfile } from '../api'
import { AvailabilityTag } from '../components'
import { LoadMore } from '../LoadMore'
import { afterCount, usePaged } from '../paging'

export default function ContractorsPage() {
  const [categoryId, setCategoryId] = useState('')
  const [city, setCity] = useState('')
  const [day, setDay] = useState('')
  const [urgent, setUrgent] = useState(false)
  const [verifiedOnly, setVerifiedOnly] = useState(false)
  const categories = useQuery({ queryKey: ['categories'], queryFn: () => api<Category[]>('/categories') })
  const params = new URLSearchParams()
  if (categoryId) params.set('categoryId', categoryId)
  if (city) params.set('city', city)
  if (day) params.set('availableOn', day)
  if (urgent) params.set('urgent', 'true')
  if (verifiedOnly) params.set('verifiedOnly', 'true')
  const list = usePaged<ContractorProfile>(['contractors', params.toString()], `/contractors?${params}`, afterCount)
  const shown = list.data?.pages.flatMap(p => p.items)

  return (
    <>
      <div className="page-head"><h1>Majstori</h1></div>
      <div className="filters">
        <select aria-label="Vrsta usluge" value={categoryId} onChange={e => setCategoryId(e.target.value)}>
          <option value="">Sve usluge</option>
          {categories.data?.map(c => <option key={c.id} value={c.id}>{c.name}</option>)}
        </select>
        <input aria-label="Lokacija" placeholder="Lokacija" value={city} onChange={e => setCity(e.target.value)} />
        <label className="check" style={{ gap: 6 }}>Dostupan na dan
          <input type="date" aria-label="Dostupan na dan" min={todayIso()} value={day} onChange={e => setDay(e.target.value)} style={{ width: 'auto', height: 42 }} />
        </label>
      </div>
      <div className="chips" style={{ marginBottom: 18 }}>
        <button className={`chip ${day === todayIso() ? 'on' : ''}`} onClick={() => setDay(d => d === todayIso() ? '' : todayIso())}>Dostupan danas</button>
        <button className={`chip ${urgent ? 'on' : ''}`} aria-pressed={urgent} onClick={() => setUrgent(u => !u)}>Prima hitne intervencije</button>
        <button className={`chip ${verifiedOnly ? 'on' : ''}`} aria-pressed={verifiedOnly} onClick={() => setVerifiedOnly(v => !v)}>Samo provjereni</button>
      </div>
      {list.error && <div className="error" role="alert">{(list.error as Error).message}</div>}
      {shown?.length === 0 && <div className="empty">Nema majstora za odabrane filtre.</div>}
      <div className="grid">
        {shown?.map(p => (
          <Link key={p.id} to={`/majstori/${p.id}`} className="card" style={{ textDecoration: 'none', color: 'inherit' }}>
            <div style={{ display: 'flex', gap: 14, alignItems: 'center' }}>
              <div className="avatar">{p.fullName.split(' ').map(s => s[0]).join('')}</div>
              <div>
                <h3>{p.fullName}</h3>
                <span className="meta">{p.averageRating ? `★ ${p.averageRating.toFixed(1)} (${p.reviewCount})` : 'Novi majstor'} · {p.serviceArea}</span>
              </div>
            </div>
            <div className="chips">{p.services.map(s => <span key={s.categoryId} className="tag">{s.category}</span>)}</div>
            <div className="chips">
              {p.isVerified && <span className="tag ok">Provjeren profil</span>}
              <AvailabilityTag p={p} />
              {p.acceptsUrgent && <span className="tag warn">Hitne intervencije</span>}
            </div>
          </Link>
        ))}
      </div>
      <LoadMore list={list} />
    </>
  )
}
