import { lazy, type ComponentType } from 'react'
import type { Role } from './api'
import { LoadFailed } from './components'

type Load = () => Promise<{ default: ComponentType }>

/** Stara datoteka nestane nakon nove objave, pa se stranica jednom sama ponovno učita. */
const RELOADED = 'erez.ponovno'
function reloadOnce(): Promise<{ default: ComponentType }> {
  try {
    if (Date.now() - Number(sessionStorage.getItem(RELOADED)) > 10_000) {
      sessionStorage.setItem(RELOADED, String(Date.now()))
      window.location.reload()
      return new Promise(() => {})
    }
  } catch { /* bez pohrane ostaje gumb */ }
  return Promise.resolve({ default: LoadFailed })
}

const load = {
  CityPage: () => import('./pages/CityPage'),
  ConfirmEmailPage: () => import('./pages/ConfirmEmailPage'),
  RegisterPage: () => import('./pages/RegisterPage'),
  ForgotPasswordPage: () => import('./pages/ForgotPasswordPage'),
  MyJobsPage: () => import('./pages/MyJobsPage'),
  NewJobPage: () => import('./pages/NewJobPage'),
  JobOffersPage: () => import('./pages/JobOffersPage'),
  BrowseJobsPage: () => import('./pages/BrowseJobsPage'),
  ContractorProfilePage: () => import('./pages/ContractorProfilePage'),
  EditProfilePage: () => import('./pages/EditProfilePage'),
  ChatPage: () => import('./pages/ChatPage'),
  ContractorsPage: () => import('./pages/ContractorsPage'),
  AdminVerificationsPage: () => import('./pages/AdminVerificationsPage'),
  AdminReviewsPage: () => import('./pages/AdminReviewsPage'),
  AdminStatisticsPage: () => import('./pages/AdminStatisticsPage'),
  MyOffersPage: () => import('./pages/MyOffersPage'),
  VisitsPage: () => import('./pages/VisitsPage'),
  // razgovor se otvara unutar popisa, pa dolaze zajedno
  ConversationsPage: () => Promise.all([import('./pages/ConversationsPage'), import('./pages/ChatPage')]).then(([list]) => list),
  SettingsPage: () => import('./pages/SettingsPage'),
} satisfies Record<string, Load>

/** Kod stranice učitava se kad se stranica prvi put otvori. */
const page = (get: Load) => lazy(() => get().catch(reloadOnce))

export const CityPage = page(load.CityPage)
export const ConfirmEmailPage = page(load.ConfirmEmailPage)
export const RegisterPage = page(load.RegisterPage)
export const ForgotPasswordPage = page(load.ForgotPasswordPage)
export const MyJobsPage = page(load.MyJobsPage)
export const NewJobPage = page(load.NewJobPage)
export const JobOffersPage = page(load.JobOffersPage)
export const BrowseJobsPage = page(load.BrowseJobsPage)
export const ContractorProfilePage = page(load.ContractorProfilePage)
export const EditProfilePage = page(load.EditProfilePage)
export const ChatPage = page(load.ChatPage)
export const ContractorsPage = page(load.ContractorsPage)
export const AdminVerificationsPage = page(load.AdminVerificationsPage)
export const AdminReviewsPage = page(load.AdminReviewsPage)
export const AdminStatisticsPage = page(load.AdminStatisticsPage)
export const MyOffersPage = page(load.MyOffersPage)
export const VisitsPage = page(load.VisitsPage)
export const ConversationsPage = page(load.ConversationsPage)
export const SettingsPage = page(load.SettingsPage)

const pagesFor: Record<Role, Load[]> = {
  Client: [load.MyJobsPage, load.JobOffersPage, load.NewJobPage, load.ConversationsPage, load.ContractorsPage, load.ContractorProfilePage, load.SettingsPage],
  Contractor: [load.BrowseJobsPage, load.MyOffersPage, load.VisitsPage, load.ConversationsPage, load.EditProfilePage, load.SettingsPage],
  Admin: [load.AdminVerificationsPage, load.AdminReviewsPage, load.AdminStatisticsPage, load.ContractorsPage, load.ContractorProfilePage],
}

/** Ostale stranice iz izbornika dohvaćaju se unaprijed, nakon prvog prikaza, pa se otvaraju bez čekanja. */
export function preloadPages(role: Role) {
  const timer = setTimeout(() => pagesFor[role].forEach(get => { get().catch(() => undefined) }), 1500)
  return () => clearTimeout(timer)
}
