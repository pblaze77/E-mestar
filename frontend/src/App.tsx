import { Navigate, NavLink, Route, Routes, Link, useLocation } from 'react-router-dom'
import { useState, type ReactNode } from 'react'
import { useAuth } from './useAuth'
import type { Role } from './api'
import { cities, type City } from './city'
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

const roleLabel: Record<Role, string> = { Client: 'klijent', Contractor: 'majstor', Admin: 'administrator' }
const homeFor: Record<Role, string> = { Client: '/zahtjevi', Contractor: '/poslovi', Admin: '/admin/provjere' }

function PendingBadge() {
  const { data } = useQuery({ queryKey: ['admin', 'verifications', 'Pending'], queryFn: () => api<Verification[]>('/admin/verifications?status=Pending') })
  return data?.length ? <span className="badge" aria-label={`${data.length} na čekanju`}>{data.length}</span> : null
}

function UnreadBadge() {
  const count = useUnreadCount().data
  return count ? <span className="badge" aria-label={`Nepročitano: ${count}`}>{count}</span> : null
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

export function BrandMark() {
  return (
    <span className="brand-mark" aria-hidden="true">
      <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="#fff" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
        <path d="M14.7 6.3a4 4 0 0 0-5.4 5.4L3 18l3 3 6.3-6.3a4 4 0 0 0 5.4-5.4l-2.5 2.5-2.4-.6-.6-2.4z" />
      </svg>
    </span>
  )
}

function Shell({ children }: { children: ReactNode }) {
  const { user, logout, city, chooseCity } = useAuth()
  const live = useRealtimeConnected()
  const [cityError, setCityError] = useState('')
  const changeCity = (c: City) => { setCityError(''); chooseCity(c).catch((err: Error) => setCityError(`Grad nije promijenjen. ${err.message}`)) }
  const isContractor = user?.role === 'Contractor'
  return (
    <>
      <header className="topbar">
        <div className="topbar-inner">
          <Link to="/" className="brand"><BrandMark />E Meštar</Link>
          <nav className="nav" aria-label="Glavna navigacija">
            {user?.role === 'Admin' ? (
              <>
                <NavLink to="/admin/provjere">Provjere majstora<PendingBadge /></NavLink>
                <NavLink to="/admin/recenzije">Recenzije</NavLink>
                <NavLink to="/admin/statistika">Statistika</NavLink>
                <NavLink to="/majstori">Majstori</NavLink>
              </>
            ) : isContractor ? (
              <>
                <NavLink to="/poslovi">Poslovi</NavLink>
                <NavLink to="/moje-ponude">Ponude</NavLink>
                <NavLink to="/moji-termini">Termini</NavLink>
                <NavLink to="/poruke">Poruke<UnreadBadge /></NavLink>
                <NavLink to="/moj-profil">Profil</NavLink>
                <NavLink to="/postavke">Postavke</NavLink>
              </>
            ) : (
              <>
                <NavLink to="/zahtjevi" end>Moji zahtjevi</NavLink>
                <NavLink to="/zahtjevi/novi">Novi zahtjev</NavLink>
                <NavLink to="/poruke">Poruke<UnreadBadge /></NavLink>
                <NavLink to="/majstori">Majstori</NavLink>
                <NavLink to="/postavke">Postavke</NavLink>
              </>
            )}
          </nav>
          <div className="userbox">
            {user?.role === 'Client' && city && (
              <select className="city-select" aria-label="Grad" value={city} onChange={e => changeCity(e.target.value as City)}>
                {cities.map(c => <option key={c}>{c}</option>)}
              </select>
            )}
            <span className={`live-dot ${live ? 'on' : ''}`} title={live ? 'Obavijesti uživo su uključene' : 'Povezivanje za obavijesti…'} />
            <span>{user?.firstName} {user?.lastName} · {user ? roleLabel[user.role] : ''}</span>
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
      <Route path="/poruke" element={<Guard><ConversationsPage /></Guard>} />
      <Route path="/poruke/:jobId/:userId" element={<Guard><ChatPage /></Guard>} />
      <Route path="/admin/provjere" element={<Guard role="Admin"><AdminVerificationsPage /></Guard>} />
      <Route path="/admin/recenzije" element={<Guard role="Admin"><AdminReviewsPage /></Guard>} />
      <Route path="/admin/statistika" element={<Guard role="Admin"><AdminStatisticsPage /></Guard>} />
      <Route path="*" element={<Navigate to="/" replace />} />
    </Routes>
  )
}
