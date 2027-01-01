import { useEffect, useState } from 'react'
import { Link, useSearchParams } from 'react-router-dom'
import { useQuery } from '@tanstack/react-query'
import { api, eur, plural, todayIso, type Category, type ContractorProfile } from '../api'
import { Avatar } from '../Avatar'
import { cities, inCity, type City } from '../city'
import { AvailabilityTag, Rating, ServiceIcon, EmptyPage, Skeleton } from '../components'
import { Pagination } from '../Pagination'
import { pageFrom, useDebounced, usePages } from '../paging'
import { useAuth } from '../useAuth'

/** Klijent vidi majstore iz odabranog grada, a ostali (administrator) iz svih gradova uz filtar. */
export default function ContractorsPage() {
  const { user, city: chosen } = useAuth()
  const isClient = user?.role === 'Client'
  // Filtri i stranica zapisani su i u adresi, pa povratak s profila majstora otvara isto mjesto na popisu.
  const [search, setSearch] = useSearchParams()
  const [nameInput, setNameInput] = useState(search.get('ime') ?? '')
  const name = useDebounced(nameInput.trim())
  const [categoryId, setCategoryId] = useState(search.get('usluga') ?? '')
  const [filter, setFilter] = useState<City | ''>(() => cities.find(c => c === search.get('grad')) ?? '')
  const city = isClient ? chosen : filter
  const [day, setDay] = useState(search.get('dan') ?? '')
  const [urgent, setUrgent] = useState(search.has('hitno'))
  const [verifiedOnly, setVerifiedOnly] = useState(search.has('provjereni'))
  const categories = useQuery({ queryKey: ['categories'], queryFn: () => api<Category[]>('/categories') })
  const params = new URLSearchParams()
  if (name) params.set('name', name)
  if (categoryId) params.set('categoryId', categoryId)
  if (city) params.set('city', city)
  if (day) params.set('availableOn', day)
  if (urgent) params.set('urgent', 'true')
  if (verifiedOnly) params.set('verifiedOnly', 'true')
  const { list, page, pages, total, setPage } = usePages<ContractorProfile>('contractors', `/contractors?${params}`, { initialPage: pageFrom(search) })
  const shown = list.data?.items

  const address = new URLSearchParams(Object.entries({
    ime: name, usluga: categoryId, grad: filter, dan: day, hitno: urgent ? '1' : '', provjereni: verifiedOnly ? '1' : '', stranica: page > 1 ? String(page) : '',
  }).filter(([, value]) => value)).toString()
  useEffect(() => {
    if (search.toString() !== address) setSearch(address, { replace: true })
  }, [address, search, setSearch])

  /** Cijena je za odabranu uslugu, a bez odabira najniža od svih. */
  const priceFrom = (p: ContractorProfile) => {
    const prices = p.services.filter(s => !categoryId || s.categoryId === Number(categoryId)).flatMap(s => s.priceFrom ?? [])
    return prices.length ? eur(Math.min(...prices)) : null
  }

  return (
    <>
      <div className="page-head"><h1>Majstori{city ? ` ${inCity[city]}` : ''}</h1>{total > 0 && <span className="eyebrow">{total} {plural(total, 'majstor', 'majstora', 'majstora')}{pages > 1 && `, stranica ${page} od ${pages}`}</span>}</div>
      <div className="filters">
        <input type="search" aria-label="Ime majstora" placeholder="Ime majstora" maxLength={100} value={nameInput} onChange={e => setNameInput(e.target.value)} />
        <select aria-label="Vrsta usluge" value={categoryId} onChange={e => setCategoryId(e.target.value)}>
          <option value="">Sve usluge</option>
          {categories.data?.map(c => <option key={c.id} value={c.id}>{c.name}</option>)}
        </select>
        {!isClient && (
          <select aria-label="Grad" value={filter} onChange={e => setFilter(e.target.value as City | '')}>
            <option value="">Svi gradovi</option>
            {cities.map(c => <option key={c}>{c}</option>)}
          </select>
        )}
        <label className="check" style={{ gap: 6, whiteSpace: 'nowrap' }}>Dostupan na dan
          <input type="date" aria-label="Dostupan na dan" min={todayIso()} value={day} onChange={e => setDay(e.target.value)} style={{ width: 'auto', height: 42 }} />
        </label>
      </div>
      <div className="chips" style={{ marginBottom: 18 }}>
        <button className={`chip ${day === todayIso() ? 'on' : ''}`} onClick={() => setDay(d => d === todayIso() ? '' : todayIso())}>Dostupan danas</button>
        <button className={`chip ${urgent ? 'on' : ''}`} aria-pressed={urgent} onClick={() => setUrgent(u => !u)}>Prima hitne intervencije</button>
        <button className={`chip ${verifiedOnly ? 'on' : ''}`} aria-pressed={verifiedOnly} onClick={() => setVerifiedOnly(v => !v)}>Samo provjereni</button>
      </div>
      {list.error && <div className="error" role="alert">{(list.error as Error).message}</div>}
      {list.isLoading && <Skeleton kind="people" />}
      {shown?.length === 0 && (
        <EmptyPage scene="door" title="Nema takvih majstora" text={`Nema majstora ${name ? `s imenom „${name}” ` : ''}${city ? `${inCity[city]} ` : ''}za odabrane filtre.`}>
          {(nameInput || categoryId || filter || day || urgent || verifiedOnly) && <button className="btn primary" onClick={() => { setNameInput(''); setCategoryId(''); setFilter(''); setDay(''); setUrgent(false); setVerifiedOnly(false) }}>Ukloni filtre</button>}
        </EmptyPage>
      )}
      <div className="grid">
        {shown?.map(p => (
          <Link key={p.id} to={`/majstori/${p.id}`} className="card" style={{ textDecoration: 'none', color: 'inherit' }}>
            <div style={{ display: 'flex', gap: 14, alignItems: 'center' }}>
              <Avatar name={p.fullName} photoId={p.photoId} />
              <div style={{ flex: 1, minWidth: 0 }}>
                <h3>{p.fullName}</h3>
                {p.averageRating ? <Rating value={p.averageRating} count={p.reviewCount} /> : <span className="meta">Novi majstor</span>}
              </div>
              <span className="from">{priceFrom(p) ? <>od <b>{priceFrom(p)}</b></> : 'po dogovoru'}</span>
            </div>
            <div className="offers">{p.services.map(s => <span key={s.categoryId}><ServiceIcon name={s.category} size={26} />{s.category}</span>)}</div>
            {p.serviceArea && <span className="meta">{p.serviceArea}</span>}
            <div className="chips card-end">
              {p.isVerified && <span className="tag ok">Provjeren profil</span>}
              <AvailabilityTag p={p} />
              {p.acceptsUrgent && <span className="tag warn">Hitne intervencije</span>}
            </div>
          </Link>
        ))}
      </div>
      <Pagination page={page} pages={pages} total={total} setPage={setPage} />
    </>
  )
}
