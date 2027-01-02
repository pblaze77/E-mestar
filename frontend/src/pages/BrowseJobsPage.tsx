import { useEffect, useRef, useState } from 'react'
import { Link, useSearchParams } from 'react-router-dom'
import { useQuery, useQueryClient } from '@tanstack/react-query'
import { api, plural, type Category, type ContractorProfile, type Job } from '../api'
import { openedAt } from '../cache'
import { useAuth } from '../useAuth'
import { cities, type City } from '../city'
import { EmptyPage, Skeleton } from '../components'
import { JobPane, JobRow } from '../JobPane'
import { Pagination } from '../Pagination'
import { usePages } from '../paging'

/** Otvoreni poslovi: popis, a na širokom zaslonu desno od njega odabrani posao s obrascem za ponudu. */
export default function BrowseJobsPage() {
  const { city: ownCity } = useAuth()
  const qc = useQueryClient()
  const [search, setSearch] = useSearchParams()
  const [categoryId, setCategoryId] = useState('')
  const [city, setCity] = useState<City>(ownCity ?? cities[0])
  const [typed, setTyped] = useState('')
  const [q, setQ] = useState('')
  const typing = useRef<ReturnType<typeof setTimeout>>(undefined)
  const [msg, setMsg] = useState('')
  const pane = useRef<HTMLDivElement>(null)

  const categories = useQuery({ queryKey: ['categories'], queryFn: () => api<Category[]>('/categories') })
  const params = new URLSearchParams()
  if (categoryId) params.set('categoryId', categoryId)
  params.set('city', city)
  if (q) params.set('q', q)
  const { list: jobs, page, pages, total, setPage } = usePages<Job>('jobs', `/jobs?${params}`)
  const shown = jobs.data?.items
  const direct = useQuery({ queryKey: ['jobs', 'direct'], queryFn: () => api<Job[]>('/jobs/direct') })
  const me = useQuery({ queryKey: ['contractor', 'me'], queryFn: () => api<ContractorProfile>('/contractors/me') })

  // Odabrani posao je u adresi. Dok ga nema, na širokom zaslonu otvoren je prvi s popisa i ostaje otvoren
  // i kad stigne noviji, da upisana ponuda ne nestane.
  const chosen = Number(search.get('posao')) || null
  const [first, setFirst] = useState<number | null>(null)
  const all = [...(direct.data ?? []), ...(shown ?? [])]
  // Popis zapamćen od prošlog otvaranja vidi se odmah, ali se posao otvara tek iz svježeg.
  const fresh = jobs.dataUpdatedAt >= openedAt && !(direct.data && direct.dataUpdatedAt < openedAt)
  if (first === null && fresh && shown && !jobs.isPlaceholderData && !direct.isLoading && all.length) setFirst(all[0].id)
  const openId = chosen ?? first

  function reset() {
    setFirst(null)
    if (chosen) setSearch({}, { replace: true })
  }
  const filter = (apply: () => void) => { setMsg(''); apply(); reset() }

  // Popis se dohvaća nakon kratke stanke u pisanju, a ne za svako slovo; do tada otvoreni posao ostaje isti.
  function type(text: string) {
    setTyped(text)
    clearTimeout(typing.current)
    if (text.trim() !== q) typing.current = setTimeout(() => filter(() => setQ(text.trim())), 300)
  }
  useEffect(() => () => clearTimeout(typing.current), [])

  // Na uskom zaslonu posao zamjenjuje popis, pa se prikazuje od početka.
  useEffect(() => { if (chosen && !window.matchMedia('(min-width: 1024px)').matches) window.scrollTo(0, 0) }, [chosen])

  const empty = shown?.length === 0 && !direct.data?.length && !chosen
  const visible = !empty && (all.length > 0 || chosen !== null)
  // Posao viši od zaslona staje tek kad mu se vidi dno, da su obrazac i gumb uvijek dohvatljivi.
  useEffect(() => {
    const el = pane.current
    if (!el) return
    const place = () => el.style.setProperty('--pane-top', `${Math.min(0, window.innerHeight - el.offsetHeight)}px`)
    const watch = new ResizeObserver(place)
    watch.observe(el)
    window.addEventListener('resize', place)
    return () => { watch.disconnect(); window.removeEventListener('resize', place) }
  }, [visible])

  const rows = (items: Job[]) => items.map(j => <JobRow key={j.id} job={j} open={j.id === openId} replace={chosen !== null} />)

  return (
    <>
      <div className={`jobs-head ${chosen ? 'open' : ''}`}>
        <h1>Poslovi</h1>
        <div className="filters">
          <input type="search" aria-label="Pretraga" placeholder="Pretražite poslove" value={typed} onChange={e => type(e.target.value)} />
          <select aria-label="Vrsta usluge" value={categoryId} onChange={e => filter(() => setCategoryId(e.target.value))}>
            <option value="">Sve usluge</option>
            {categories.data?.map(c => <option key={c.id} value={c.id}>{c.name}</option>)}
          </select>
          <select aria-label="Grad" value={city} onChange={e => filter(() => setCity(e.target.value as City))}>
            {cities.map(c => <option key={c}>{c}</option>)}
          </select>
        </div>
      </div>
      {me.data?.services.length === 0 && (
        <div className="reminder" role="status"><span><b>Odaberite usluge.</b> Tek tada vas klijenti nalaze i dobivate obavijesti o novim poslovima.</span><Link to="/moj-profil#usluge" className="btn small">Odaberi usluge</Link></div>
      )}
      {msg && <div className="success" role="status" style={{ marginBottom: 16 }}>{msg}</div>}
      {jobs.error && <div className="error" role="alert" style={{ marginBottom: 16 }}>{(jobs.error as Error).message}</div>}
      {jobs.isLoading && !all.length && !chosen && <Skeleton kind="rows" />}
      {empty && (q || categoryId
        ? <EmptyPage scene="wall" title="Nema takvih poslova" text="Nema otvorenih poslova za odabrane filtre."><button className="btn primary" onClick={() => filter(() => { clearTimeout(typing.current); setTyped(''); setQ(''); setCategoryId('') })}>Ukloni filtre</button></EmptyPage>
        : <EmptyPage scene="wall" title="Trenutačno nema poslova" text="Javit ćemo vam kad klijent u vašem gradu objavi posao za usluge koje nudite." />)}
      {visible && (
        <div className={`jobs ${chosen ? 'open' : ''}`}>
          <div className="jobs-list">
            {direct.data && direct.data.length > 0 && <><h2>Zahtjevi samo za vas ({direct.data.length})</h2>{rows(direct.data)}</>}
            {total > 0 && <p className="meta jobs-count">{total} {plural(total, 'posao', 'posla', 'poslova')}{pages > 1 && `, stranica ${page} od ${pages}`}</p>}
            {shown && rows(shown)}
            {shown?.length === 0 && <p className="meta jobs-count">{q || categoryId ? 'Nema otvorenih poslova za odabrane filtre.' : 'Drugih otvorenih poslova trenutačno nema.'}</p>}
            <Pagination page={page} pages={pages} total={total} setPage={n => { setPage(n); reset(); window.scrollTo(0, 0) }} />
          </div>
          <div className="jobs-pane" ref={pane}>
            {openId
              ? <JobPane key={openId} id={openId} seed={all.find(j => j.id === openId)} onDeclined={() => { setMsg('Zahtjev je odbijen.'); reset(); void qc.invalidateQueries({ queryKey: ['jobs'] }) }} />
              : <p className="jobs-none">{fresh ? 'Odaberite posao s popisa.' : 'Učitavanje…'}</p>}
          </div>
        </div>
      )}
    </>
  )
}
