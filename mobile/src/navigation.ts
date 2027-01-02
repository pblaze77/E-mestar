import type { NativeStackNavigationProp } from '@react-navigation/native-stack'
import { createNavigationContainerRef, StackActions, useNavigation } from '@react-navigation/native'
import type { Job, Notification } from './api'

/** Cjeline profila majstora koje se uređuju zasebno. */
export type ProfileSection = 'about' | 'services' | 'availability' | 'prices' | 'works'

export type RootStackParamList = {
  Login: undefined
  Register: undefined
  ForgotPassword: { email: string }
  Tabs: { screen: string } | undefined
  ChooseCity: undefined
  ConfirmEmail: undefined
  City: undefined
  Account: undefined
  /** section: cjelina koja se uređuje, a bez nje popis svih */
  EditProfile: { section: ProfileSection } | undefined
  /** vlastiti profil majstora, sa slike u zaglavlju kartica */
  MyProfile: undefined
  Verification: undefined
  /** posao iz popisa prikazuje se odmah, a svježi podaci stižu u pozadini; iz obavijesti je poznat samo broj */
  Job: { jobId: number; job?: Job }
  DirectJob: { profileId: number; name: string }
  /** edit odmah otvara uređivanje (olovka na popisu zahtjeva); naslov iz obavijesti nije poznat dok se zahtjev ne učita */
  JobOffers: { jobId: number; title?: string; edit?: boolean }
  ContractorProfile: { profileId: number; name: string }
  Chat: { jobId: number; userId: number; name: string }
}

export const useRootNavigation = () => useNavigation<NativeStackNavigationProp<RootStackParamList>>()

/** Navigacija izvan zaslona: obavijest stoji iznad svih zaslona. */
export const navigationRef = createNavigationContainerRef<RootStackParamList>()

/** Zaslon na koji se obavijest odnosi, a null ako nema što otvoriti. */
type Target = { [K in 'Tabs' | 'Job' | 'JobOffers' | 'Chat']: { name: K; params: NonNullable<RootStackParamList[K]> } }['Tabs' | 'Job' | 'JobOffers' | 'Chat'] | { name: 'MyProfile'; params?: undefined }

export function targetFor(n: Notification, role: string | undefined): Target | null {
  const tab = (screen: string): Target => ({ name: 'Tabs', params: { screen } })
  if (n.type === 'MessageReceived') return n.jobId && n.fromUserId
    ? { name: 'Chat', params: { jobId: n.jobId, userId: n.fromUserId, name: n.text.split(': ')[0] } } // tekst počinje imenom pošiljatelja
    : null
  if (role === 'Client') return n.jobId ? { name: 'JobOffers', params: { jobId: n.jobId } } : null
  if (role !== 'Contractor') return null
  if (n.type === 'JobPosted' && n.jobId) return { name: 'Job', params: { jobId: n.jobId } }
  if (n.type.startsWith('Visit') || n.type === 'AddressChanged') return tab('Visits')
  if (n.type.startsWith('Offer') || n.type.startsWith('Job')) return tab('MyOffers')
  if (n.type.startsWith('Verification') || n.type === 'ReviewReceived') return { name: 'MyProfile' }
  return null
}

/** Je li taj zahtjev, razgovor ili profil već na zaslonu. */
export function isOpen(t: Target) {
  const route = navigationRef.isReady() ? navigationRef.getCurrentRoute() : undefined
  if (!route || route.name !== t.name || t.name === 'Tabs') return false
  if (t.name === 'MyProfile') return true
  const open = route.params as { jobId?: number; userId?: number } | undefined
  return open?.jobId === t.params.jobId && (t.name !== 'Chat' || open.userId === t.params.userId)
}

/** Zahtjev, razgovor i profil otvaraju se preko trenutnog zaslona, da upisano na njemu ostane i da „Natrag” vrati na njega. */
export function openTarget(t: Target) {
  // Dok korisnik bira grad ili potvrđuje e-mail, ti zasloni još ne postoje.
  if (!navigationRef.isReady() || !navigationRef.getRootState()?.routeNames.includes(t.name) || isOpen(t)) return
  navigationRef.dispatch(t.name === 'Tabs' ? StackActions.popTo(t.name, t.params) : StackActions.push(t.name, t.params))
}
