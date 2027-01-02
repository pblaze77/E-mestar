import { useEffect, useState, type FormEvent } from 'react'
import { Link, useLocation } from 'react-router-dom'
import { useQuery, useQueryClient } from '@tanstack/react-query'
import {
  api, businessTypeLabel, dateHr, days, getOptional, OTHER_MAX, OTHER_SERVICE, post, put, todayIso, unitLabel,
  type BusinessType, type Category, type ContractorProfile, type PriceUnit, type Verification,
} from '../api'
import { Skeleton } from '../components'
import { Icon } from '../icons'
import { ProfileSetup } from '../ProfileSetup'
import { serviceStyle } from '../services'
import { WorksEditor } from '../WorksEditor'
import { ProfileView } from './ContractorProfilePage'

interface PriceRow { key: number; categoryId: number; name: string; unit: PriceUnit; price: string }

/** Na uskom zaslonu profil se otvara sa slike u zaglavlju, pa ima strelicu za povratak i Postavke, kao u mobilnoj aplikaciji. */
export default function EditProfilePage() {
  const { state } = useLocation() as { state: { from?: string } | null }
  const [from] = useState(state?.from && !/^\/(postavke|moj-profil)/.test(state.from) ? state.from : '/poslovi')
  const mine = useQuery({ queryKey: ['contractor', 'me'], queryFn: () => api<ContractorProfile>('/contractors/me') })
  return (
    <>
      <div className="page-head profile-head">
        <Link to={from} className="back narrow" aria-label="Natrag"><Icon name="back" width={2.4} /></Link>
        <h1>Moj profil</h1>
        <Link to="/postavke" state={{ from }} className="head-link narrow">Postavke</Link>
      </div>
      {mine.data
        ? <ProfileForm profile={mine.data} />
        : mine.error ? <div className="error">{(mine.error as Error).message}</div> : <Skeleton kind="page" />}
    </>
  )
}

/**
 * Obrazac se puni podacima s poslužitelja samo jednom, pri otvaranju. Kasnija osvježavanja (npr. obavijest o provjeri
 * profila) ne smiju prebrisati izmjene koje korisnik još nije spremio.
 */
function ProfileForm({ profile }: { profile: ContractorProfile }) {
  const qc = useQueryClient()
  const { hash, key: visit } = useLocation() // obavijest o recenziji vodi na #recenzije
  const preview = hash === '#pregled' || hash === '#recenzije'
  useEffect(() => { if (hash) document.getElementById(hash.slice(1))?.scrollIntoView() }, [hash, visit])
  const categories = useQuery({ queryKey: ['categories'], queryFn: () => api<Category[]>('/categories') })
  const [bio, setBio] = useState(profile.bio)
  const [years, setYears] = useState(profile.yearsOfExperience)
  const [area, setArea] = useState(profile.serviceArea)
  const [prices, setPrices] = useState<Record<number, string>>(() =>
    Object.fromEntries(profile.services.map(s => [s.categoryId, s.priceFrom?.toString() ?? ''])))
  const [other, setOther] = useState(profile.services.find(s => s.categoryId === OTHER_SERVICE)?.otherService ?? '')
  const [workDays, setWorkDays] = useState(profile.workDays)
  const [urgent, setUrgent] = useState(profile.acceptsUrgent)
  const [awayUntil, setAwayUntil] = useState(profile.unavailableUntil ?? '')
  const [rows, setRows] = useState<PriceRow[]>(() =>
    profile.priceList.map((i, key) => ({ key, categoryId: i.categoryId, name: i.name, unit: i.unit, price: String(i.price) })))
  const [msg, setMsg] = useState<{ ok: boolean; text: string } | null>(null)

  const offered = (categories.data ?? []).filter(c => c.id in prices)

  const toggle = (id: number) => setPrices(prev => {
    const next = { ...prev }
    if (id in next) delete next[id]; else next[id] = ''
    return next
  })
  const setRow = (key: number, patch: Partial<PriceRow>) => setRows(rs => rs.map(r => r.key === key ? { ...r, ...patch } : r))
  const addRow = () => setRows(rs => [...rs, { key: Math.max(-1, ...rs.map(r => r.key)) + 1, categoryId: offered[0]?.id ?? 0, name: '', unit: 'Fixed', price: '' }])

  async function save(e: FormEvent) {
    e.preventDefault(); setMsg(null)
    try {
      await put('/contractors/me', {
        bio, yearsOfExperience: years, serviceArea: area,
        services: Object.entries(prices).map(([id, p]) => ({ categoryId: Number(id), priceFrom: p ? Number(p) : null, otherService: Number(id) === OTHER_SERVICE ? other : null })),
        workDays, acceptsUrgent: urgent, unavailableUntil: awayUntil || null,
        priceList: rows.filter(r => r.name.trim() || r.price)
          .map(r => ({ categoryId: r.categoryId, name: r.name, unit: r.unit, price: Number(r.price) })),
      })
      await qc.invalidateQueries({ queryKey: ['contractor'] })
      setMsg({ ok: true, text: 'Profil je spremljen.' })
    } catch (err) {
      setMsg({ ok: false, text: (err as Error).message })
    }
  }

  return (
    <>
      <nav className="chips" aria-label="Dijelovi profila" style={{ marginBottom: 20 }}>
        <Link to="/moj-profil" className={`chip ${preview ? '' : 'on'}`} aria-current={preview ? undefined : 'page'}>Uređivanje</Link>
        <Link to="#pregled" className={`chip ${preview ? 'on' : ''}`} aria-current={preview ? 'page' : undefined}>Pregled i recenzije</Link>
      </nav>
      {/* Obrazac ostaje na stranici i dok je otvoren pregled, da se nespremljene izmjene ne izgube. */}
      <div hidden={preview}>
      <ProfileSetup p={profile} />
      <div className="two-col">
        <form className="main profile-form" onSubmit={save}>
          <section className="card form">
          <h2>O vama</h2>
          <label className="field">O meni<textarea maxLength={1000} value={bio} onChange={e => setBio(e.target.value)} /></label>
          <div className="seg">
            <label className="field">Godine iskustva<input type="number" min={0} max={60} value={years} onChange={e => setYears(Number(e.target.value))} /></label>
            <label className="field">Područje rada<input value={area} onChange={e => setArea(e.target.value)} /></label>
          </div>

          </section>

          <WorksEditor works={profile.works} />

          <section className="card form" id="usluge">
            <h2>Usluge i okvirna cijena</h2>
            <div className="offered">
              {categories.data?.map(c => {
                const on = c.id in prices
                const [icon, background, color] = serviceStyle(c.name)
                return (
                  <div key={c.id} className="offered-row">
                    <button type="button" aria-pressed={on} className={`offered-pick ${on ? 'on' : ''}`} onClick={() => toggle(c.id)}>
                      <span className="service-icon" style={{ background, color }}><Icon name={icon} size={21} /></span>{c.name}
                      {on && <span className="offered-tick"><Icon name="tick" size={20} width={2.6} /></span>}
                    </button>
                    {on && (
                      <label className="offered-price">od
                        <input type="number" min={0} step="0.01" aria-label={`Cijena od za ${c.name}`} value={prices[c.id] ?? ''} onChange={e => setPrices({ ...prices, [c.id]: e.target.value })} />€
                      </label>
                    )}
                  </div>
                )
              })}
              {OTHER_SERVICE in prices && (
                <label className="field">Što radite pod „Ostalo”
                  <input required pattern=".*\S.*" title="Upišite uslugu" maxLength={OTHER_MAX} value={other} onChange={e => setOther(e.target.value)} placeholder="npr. Bravar" />
                </label>
              )}
            </div>
          </section>

          <section className="card form">
            <h2>Dostupnost</h2>
            <div className="chips" role="group" aria-label="Radni dani">
              {days.map(d => (
                <button key={d.bit} type="button" aria-pressed={!!(workDays & d.bit)} className={`chip ${workDays & d.bit ? 'on' : ''}`}
                  onClick={() => setWorkDays(w => w ^ d.bit)}>{d.short}</button>
              ))}
            </div>
            <label className="check"><input type="checkbox" checked={urgent} onChange={e => setUrgent(e.target.checked)} />Primam hitne intervencije (isti ili sljedeći dan)</label>
            <div style={{ display: 'flex', gap: 10, alignItems: 'center', flexWrap: 'wrap' }}>
              <label className="check" htmlFor="away">Nisam dostupan do</label>
              <input id="away" type="date" min={todayIso()} value={awayUntil} onChange={e => setAwayUntil(e.target.value)}
                style={{ height: 38, borderRadius: 10, border: '1px solid var(--border-strong)', padding: '0 10px' }} />
              {awayUntil && <button type="button" className="link-btn" onClick={() => setAwayUntil('')}>Ukloni</button>}
            </div>
          </section>

          <section className="card form" id="cjenik">
            <h2>Cjenik</h2>
            <span className="meta">Pojedinačni radovi s cijenom. Stavka mora pripadati jednoj od odabranih usluga.</span>
            {rows.map(r => (
              <div key={r.key} className="pricelist-row">
                <select aria-label="Usluga" value={r.categoryId} onChange={e => setRow(r.key, { categoryId: Number(e.target.value) })}>
                  {offered.map(c => <option key={c.id} value={c.id}>{c.name}</option>)}
                  {!offered.some(c => c.id === r.categoryId) && <option value={r.categoryId}>(usluga nije odabrana)</option>}
                </select>
                <input aria-label="Naziv stavke" placeholder="npr. Zamjena kartuše" maxLength={150} value={r.name} onChange={e => setRow(r.key, { name: e.target.value })} />
                <select aria-label="Jedinica" value={r.unit} onChange={e => setRow(r.key, { unit: e.target.value as PriceUnit })}>
                  {(Object.keys(unitLabel) as PriceUnit[]).map(u => <option key={u} value={u}>{unitLabel[u]}</option>)}
                </select>
                <input aria-label="Cijena u eurima" type="number" min={1} step="0.01" placeholder="€" value={r.price} onChange={e => setRow(r.key, { price: e.target.value })} />
                <button type="button" className="btn small remove" aria-label="Ukloni stavku" onClick={() => setRows(rs => rs.filter(x => x.key !== r.key))}>×</button>
              </div>
            ))}
            <button type="button" className="btn small" style={{ alignSelf: 'flex-start' }} disabled={offered.length === 0} onClick={addRow}>+ Dodaj stavku</button>
          </section>

          {msg && <div className={msg.ok ? 'success' : 'error'} role="status">{msg.text}</div>}
          <button className="btn primary">Spremi profil</button>
        </form>
        <aside className="side" id="provjera">
          <VerificationPanel verified={profile.isVerified} />
        </aside>
      </div>
      </div>
      {preview && <ProfileView p={profile} own />}
    </>
  )
}

function VerificationPanel({ verified }: { verified: boolean }) {
  const qc = useQueryClient()
  const current = useQuery({ queryKey: ['verification', 'me'], queryFn: () => getOptional<Verification>('/contractors/me/verification') })
  const [form, setForm] = useState({ businessType: 'Craft' as BusinessType, businessName: '', oib: '', note: '' })
  const [error, setError] = useState('')

  async function submit(e: FormEvent) {
    e.preventDefault(); setError('')
    try {
      await post('/contractors/me/verification', { ...form, note: form.note || null })
      await qc.invalidateQueries({ queryKey: ['verification'] })
    } catch (err) {
      setError((err as Error).message)
    }
  }

  const v = current.data
  return (
    <div className="card">
      <h3>Provjera profila</h3>
      {verified ? (
        <>
          <span className="tag ok">Profil je provjeren</span>
          <p className="desc">Klijenti uz vaše ime vide oznaku provjerenog majstora.</p>
        </>
      ) : v?.status === 'Pending' ? (
        <>
          <span className="tag warn">Zahtjev čeka obradu</span>
          <p className="desc">{v.businessName}, OIB {v.oib}. Poslano {dateHr(v.submittedAt)}</p>
        </>
      ) : (
        <form className="form" onSubmit={submit}>
          {v?.status === 'Rejected' && (
            <div className="error">Prethodni zahtjev je odbijen: {v.adminNote}</div>
          )}
          {v?.status === 'Revoked' && <div className="error">Administrator je ukinuo oznaku provjere. Možete poslati novi zahtjev.</div>}
          <p className="desc">Administrator provjerava podatke o obrtu ili tvrtki u javnim registrima. Provjereni profili prikazuju se prvi u pretrazi.</p>
          {error && <div className="error" role="alert">{error}</div>}
          <label className="field">Oblik poslovanja
            <select value={form.businessType} onChange={e => setForm({ ...form, businessType: e.target.value as BusinessType })}>
              {(Object.keys(businessTypeLabel) as BusinessType[]).map(b => <option key={b} value={b}>{businessTypeLabel[b]}</option>)}
            </select>
          </label>
          <label className="field">Naziv obrta ili tvrtke<input required maxLength={200} value={form.businessName} onChange={e => setForm({ ...form, businessName: e.target.value })} /></label>
          <label className="field">OIB<input required inputMode="numeric" pattern="\d{11}" maxLength={11} value={form.oib} onChange={e => setForm({ ...form, oib: e.target.value.replace(/\D/g, '') })} /></label>
          <label className="field">Napomena<textarea maxLength={1000} value={form.note} onChange={e => setForm({ ...form, note: e.target.value })} placeholder="npr. broj obrtnice, poveznica na registar" /></label>
          <button className="btn primary">Zatraži provjeru</button>
        </form>
      )}
    </div>
  )
}
