import { Navigate, NavLink, Route, Routes, Link, useLocation } from 'react-router-dom'
import { useState, type ReactNode } from 'react'
import { useAuth } from './useAuth'
import type { Role } from './api'
import { cities, type City } from './city'
import { Avatar } from './Avatar'
import { ConfirmEmail } from './ConfirmEmail'
import CityPage from './pages/CityPage'
import ConfirmEmailPage from './pages/ConfirmEmailPage'
import LoginPage from './pages/LoginPage'
import RegisterPage from './pages/RegisterPage'
import ForgotPasswordPage from './pages/ForgotPasswordPage'
import MyJobsPage from './pages/MyJobsPage'
import NewJobPage from './pages/NewJobPage'
import JobOffersPage from './pages/JobOffersPage'
import BrowseJobsPage from './pages/BrowseJobsPage'
import ContractorProfilePage from './pages/ContractorProfilePage'
import EditProfilePage from './pages/EditProfilePage'
import ChatPage from './pages/ChatPage'
import ContractorsPage from './pages/ContractorsPage'
import AdminVerificationsPage from './pages/AdminVerificationsPage'
import AdminReviewsPage from './pages/AdminReviewsPage'
import AdminStatisticsPage from './pages/AdminStatisticsPage'
import MyOffersPage from './pages/MyOffersPage'
import VisitsPage from './pages/VisitsPage'
import ConversationsPage from './pages/ConversationsPage'
import SettingsPage from './pages/SettingsPage'
import { useUnreadCount } from './conversations'
import { useRealtimeConnected } from './useRealtimeConnected'
import { useQuery } from '@tanstack/react-query'
import { api, type Verification } from './api'
import { Icon, type IconName } from './icons'

const homeFor: Record<Role, string> = { Client: '/zahtjevi', Contractor: '/poslovi', Admin: '/admin/provjere' }

/** Velik broj ne smije raširiti izbornik. */
const capped = (n: number) => n > 99 ? '99+' : n

interface MenuItem { to: string; icon: IconName; label: string; short?: string; end?: boolean; badge?: ReactNode; narrowOnly?: boolean }

/** Na širokom zaslonu izbornik je u zaglavlju, a na uskom traka s ikonama na dnu, kao u mobilnoj aplikaciji. */
const menuFor: Record<Role, MenuItem[]> = {
  Client: [
    { to: '/zahtjevi', icon: 'wrench', label: 'Moji zahtjevi', short: 'Zahtjevi', end: true },
    { to: '/zahtjevi/novi', icon: 'plus', label: 'Novi zahtjev' },
    { to: '/poruke', icon: 'chat', label: 'Poruke', badge: <UnreadBadge /> },
    { to: '/majstori', icon: 'person', label: 'Majstori' },
  ],
  Contractor: [
    { to: '/poslovi', icon: 'search', label: 'Poslovi' },
    { to: '/moje-ponude', icon: 'euro', label: 'Ponude' },
    { to: '/moji-termini', icon: 'calendar', label: 'Termini' },
    { to: '/poruke', icon: 'chat', label: 'Poruke', badge: <UnreadBadge /> },
    { to: '/moj-profil', icon: 'person', label: 'Profil', narrowOnly: true }, // na širokom zaslonu profil se otvara klikom na ime
  ],
  Admin: [
    { to: '/admin/provjere', icon: 'check', label: 'Provjere majstora', short: 'Provjere', badge: <PendingBadge /> },
    { to: '/admin/recenzije', icon: 'star', label: 'Recenzije' },
    { to: '/admin/statistika', icon: 'chart', label: 'Statistika' },
    { to: '/majstori', icon: 'person', label: 'Majstori' },
  ],
}

function PendingBadge() {
  const { data } = useQuery({ queryKey: ['admin', 'verifications', 'Pending'], queryFn: () => api<Verification[]>('/admin/verifications?status=Pending') })
  return data?.length ? <span className="badge" aria-label={`${data.length} na čekanju`}>{capped(data.length)}</span> : null
}

function UnreadBadge() {
  const count = useUnreadCount().data
  return count ? <span className="badge" aria-label={`Nepročitano: ${count}`}>{capped(count)}</span> : null
}

function Guard({ role, children }: { role?: Role; children: ReactNode }) {
  const { user, loading, city } = useAuth()
  const location = useLocation()
  if (loading) return <div className="page">Učitavanje…</div>
  if (!user) return <Navigate to="/prijava" replace />
  if (user.role === 'Contractor' && !user.emailConfirmed) return <Navigate to="/potvrda" replace />
  if (role && user.role !== role) return <Navigate to="/" replace />
  if (user.role === 'Client' && !city) return <Navigate to="/grad" replace state={{ from: location.pathname + location.search }} />
  return <Shell>{children}</Shell>
}

/** Zahtjev može objaviti samo klijent s potvrđenim e-mailom. */
function ConfirmedOnly({ children }: { children: ReactNode }) {
  const { user } = useAuth()
  if (user?.emailConfirmed) return children
  return (
    <div style={{ maxWidth: 520 }}>
      <div className="page-head"><h1>Prvo potvrdite e-mail</h1></div>
      <div className="card" style={{ padding: 24 }}><ConfirmEmail /></div>
    </div>
  )
}

/** Podsjetnik klijentu; na stranicama koje već nude upis koda nije potreban. */
function ConfirmReminder() {
  const { user } = useAuth()
  const { pathname } = useLocation()
  if (user?.role !== 'Client' || user.emailConfirmed || pathname === '/zahtjevi/novi' || pathname === '/postavke') return null
  return <div className="reminder" role="status"><span>Da biste mogli slati zahtjeve, potvrdite svoj e-mail.</span><Link to="/potvrda" className="btn small">Potvrdi</Link></div>
}

/** Znak aplikacije: slovo M od zidarskog metra, isti kao na kartici preglednika. */
export function BrandMark() {
  return <img className="brand-mark" src="/favicon.svg" alt="" width="34" height="34" />
}

function Shell({ children }: { children: ReactNode }) {
  const { user, logout, city, chooseCity } = useAuth()
  const live = useRealtimeConnected()
  const [cityError, setCityError] = useState('')
  const changeCity = (c: City) => { setCityError(''); chooseCity(c).catch((err: Error) => setCityError(`Grad nije promijenjen. ${err.message}`)) }
  return (
    <>
      <header className="topbar">
        <div className="topbar-inner">
          <Link to="/" className="brand"><BrandMark />E Meštar</Link>
          <nav className="nav" aria-label="Glavna navigacija">
            {user && menuFor[user.role].map(m => (
              <NavLink key={m.to} to={m.to} end={m.end} className={m.narrowOnly ? 'narrow-only' : undefined}>
                <Icon name={m.icon} size={23} />
                {m.short ? <><span className="wide">{m.label}</span><span className="narrow">{m.short}</span></> : m.label}
                {m.badge}
              </NavLink>
            ))}
            {user && user.role !== 'Admin' && <NavLink to="/postavke" className={({ isActive }) => `wide ${isActive ? 'active' : ''}`}>Postavke</NavLink>}
          </nav>
          <div className="userbox" data-live={live}>
            {user?.role === 'Client' && city && (
              <select className="city-select" aria-label="Grad" value={city} onChange={e => changeCity(e.target.value as City)}>
                {cities.map(c => <option key={c}>{c}</option>)}
              </select>
            )}
            {user?.role === 'Contractor' ? (
              <NavLink to="/moj-profil" className="user-link wide" aria-label={`${user.firstName} ${user.lastName}, moj profil`} title="Moj profil">
                <Avatar name={`${user.firstName} ${user.lastName}`} photoId={user.photoId} />
                <span className="username">{user.firstName} {user.lastName}</span>
              </NavLink>
            ) : user && <>
              <span className={user.role === 'Admin' ? '' : 'wide'}><Avatar name={`${user.firstName} ${user.lastName}`} photoId={user.photoId} /></span>
              <span className="username">{user.firstName} {user.lastName}</span>
            </>}
            {user && user.role !== 'Admin' && <NavLink to="/postavke" className="me" aria-label="Postavke" title="Postavke"><Avatar name={`${user.firstName} ${user.lastName}`} photoId={user.photoId} /></NavLink>}
            <button className="btn small" onClick={logout}>Odjava</button>
          </div>
        </div>
      </header>
      <main className="page">{cityError && <div className="error" role="alert" style={{ marginBottom: 16 }}>{cityError}</div>}<ConfirmReminder />{children}</main>
    </>
  )
}

function Home() {
  const { user, loading } = useAuth()
  if (loading) return null
  if (!user) return <Navigate to="/prijava" replace />
  return <Navigate to={homeFor[user.role]} replace />
}

export default function App() {
  return (
    <Routes>
      <Route path="/" element={<Home />} />
      <Route path="/prijava" element={<LoginPage />} />
      <Route path="/registracija" element={<RegisterPage />} />
      <Route path="/zaboravljena-lozinka" element={<ForgotPasswordPage />} />
      <Route path="/grad" element={<CityPage />} />
      <Route path="/potvrda" element={<ConfirmEmailPage />} />
      <Route path="/zahtjevi" element={<Guard role="Client"><MyJobsPage /></Guard>} />
      <Route path="/zahtjevi/novi" element={<Guard role="Client"><ConfirmedOnly><NewJobPage /></ConfirmedOnly></Guard>} />
      <Route path="/zahtjevi/:id" element={<Guard role="Client"><JobOffersPage /></Guard>} />
      <Route path="/majstori" element={<Guard><ContractorsPage /></Guard>} />
      <Route path="/majstori/:id" element={<Guard><ContractorProfilePage /></Guard>} />
      <Route path="/poslovi" element={<Guard role="Contractor"><BrowseJobsPage /></Guard>} />
      <Route path="/moje-ponude" element={<Guard role="Contractor"><MyOffersPage /></Guard>} />
      <Route path="/moji-termini" element={<Guard role="Contractor"><VisitsPage /></Guard>} />
      <Route path="/moj-profil" element={<Guard role="Contractor"><EditProfilePage /></Guard>} />
      <Route path="/postavke" element={<Guard><SettingsPage /></Guard>} />
      <Route path="/poruke" element={<Guard><ConversationsPage /></Guard>}>
        <Route path=":jobId/:userId" element={<ChatPage />} />
      </Route>
      <Route path="/admin/provjere" element={<Guard role="Admin"><AdminVerificationsPage /></Guard>} />
      <Route path="/admin/recenzije" element={<Guard role="Admin"><AdminReviewsPage /></Guard>} />
      <Route path="/admin/statistika" element={<Guard role="Admin"><AdminStatisticsPage /></Guard>} />
      <Route path="*" element={<Navigate to="/" replace />} />
    </Routes>
  )
}
