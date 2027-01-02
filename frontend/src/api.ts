export type Role = 'Client' | 'Contractor' | 'Admin'
export type Urgency = 'Urgent' | 'ThisWeek' | 'Flexible'
export type PaymentMethod = 'Cash'
export type JobStatus = 'Open' | 'InProgress' | 'Completed' | 'Cancelled'
export type OfferStatus = 'Pending' | 'Accepted' | 'Rejected' | 'Withdrawn'

export interface User { id: number; email: string; firstName: string; lastName: string; city: string; role: Role; phone: string | null; photoId: string | null; emailConfirmed: boolean; pendingEmail: string | null; jobEmails: boolean }
export interface AuthResponse { token: string; user: User; expiresAt: string }
export interface Category { id: number; name: string }
/** Uz uslugu „Ostalo” upisuje se o čemu je riječ. */
export const OTHER_SERVICE = 6
export const OTHER_MAX = 60
export interface Job {
  id: number; title: string; description: string; city: string; urgency: Urgency; paymentMethod: PaymentMethod; status: JobStatus
  serviceCategoryId: number; serviceCategory: string; clientId: number; clientName: string
  createdAt: string; offerCount: number; cancelReason: string | null; photoIds: number[]; hasReview: boolean; hasMyOffer: boolean; clientPhotoId: string | null
  address: string | null; visitAt: string | null; proposedVisitAt: string | null; visitProposedByClient: boolean
  /** upućen samo jednom majstoru; ime je prazno ako je izbrisao račun */
  isDirect: boolean; directDeclined: boolean; directContractorName: string | null
  reviewReply: string | null
  /** završen posao čeka klijentovu ocjenu */
  canReview: boolean
}
export interface MyOffer {
  id: number; jobRequestId: number; jobTitle: string; jobDescription: string; serviceCategory: string; city: string; paymentMethod: PaymentMethod; jobStatus: JobStatus
  clientId: number; clientName: string; price: number; note: string; status: OfferStatus; createdAt: string
  cancelReason: string | null; photoIds: number[]; offeredVisitAt: string | null
  address: string | null; visitAt: string | null; proposedVisitAt: string | null; visitProposedByClient: boolean
}
export interface Notification { type: string; text: string; jobId: number | null; fromUserId: number | null }
export interface Offer {
  id: number; jobRequestId: number; contractorId: number; contractorName: string; contractorProfileId: number | null
  price: number; note: string; status: OfferStatus; contractorRating: number | null
  contractorReviewCount: number; contractorVerified: boolean; createdAt: string; contractorPhotoId: string | null
  visitAt: string | null; changedAt: string | null
}
export interface Message { id: number; jobRequestId: number; senderId: number; senderName: string; recipientId: number; content: string; sentAt: string; photoIds: number[] }
export interface Conversation {
  jobRequestId: number; jobTitle: string; withUserId: number; withName: string
  lastMessageId: number; lastMessage: string; lastFromMe: boolean; lastAt: string; unread: number; withPhotoId: string | null
}
export type PriceUnit = 'Fixed' | 'PerHour' | 'PerSquareMeter' | 'PerPiece'
export interface PriceListItem { id: number; categoryId: number; category: string; name: string; unit: PriceUnit; price: number }
export interface Review { id: number; clientName: string; rating: number; comment: string; createdAt: string; reply: string | null; photoIds: number[] }
export interface WorkPhoto { id: number; caption: string }
export interface ContractorProfile {
  id: number; userId: number; fullName: string; city: string; bio: string; yearsOfExperience: number
  serviceArea: string; isVerified: boolean; averageRating: number | null; reviewCount: number
  services: { categoryId: number; category: string; priceFrom: number | null; otherService: string | null }[]
  reviews: Review[]
  /** bitovna maska: ponedjeljak = 1 ... nedjelja = 64 */
  workDays: number; acceptsUrgent: boolean; unavailableUntil: string | null
  isAvailableToday: boolean; nextAvailableDay: string | null
  priceList: PriceListItem[]; photoId: string | null; works: WorkPhoto[]
}
export interface PriceRange {
  categoryId: number; category: string; city: string | null; cityOnly: boolean
  sampleSize: number; min: number; low: number; median: number; high: number; max: number
}
export type VerificationStatus = 'Pending' | 'Approved' | 'Rejected' | 'Revoked'
export type BusinessType = 'Craft' | 'Company' | 'Other'
export interface Verification {
  id: number; contractorProfileId: number; contractorName: string; contractorEmail: string
  businessType: BusinessType; businessName: string; oib: string; note: string | null
  status: VerificationStatus; submittedAt: string; reviewedAt: string | null; adminNote: string | null
}
export interface Statistics {
  from: string; to: string; jobs: number; jobsWithOffer: number; offers: number; completedJobs: number
  averageMinutesToFirstOffer: number | null
  daily: { date: string; jobs: number }[]
  categories: { categoryId: number; category: string; jobs: number; jobsWithOffer: number; offers: number; medianPrice: number | null }[]
}
export interface AdminReview {
  id: number; contractorProfileId: number; contractorName: string; clientName: string; jobTitle: string
  rating: number; comment: string; createdAt: string; isHidden: boolean; hiddenReason: string | null; reply: string | null; photoIds: number[]
}

/*
 * Sesija: kratkotrajni pristupni token (15 min) drži se samo u memoriji, a refresh token je u
 * HttpOnly kolačiću koji JavaScript ne vidi. Kad pristupni token istekne, tiho se obnavlja
 * pozivom /api/auth/refresh. Time se token ne sprema u localStorage, gdje bi ga mogla pročitati
 * skripta ubačena XSS napadom.
 */
let accessToken: string | null = null
let expiresAt = 0
let current: AuthResponse | null = null
let changes = 0
let expectedId: number | undefined
let refreshing: Promise<AuthResponse | null> | null = null
const expiredListeners = new Set<() => void>()
const switchedListeners = new Set<(user: User) => void>()

try { ['erez.token', 'emestar.grad'].forEach(k => localStorage.removeItem(k)) } catch { /* starije verzije čuvale su token i grad ovdje */ }

export const session = {
  set(r: AuthResponse | null) {
    current = r
    changes++
    expectedId = undefined
    accessToken = r?.token ?? null
    expiresAt = r ? new Date(r.expiresAt).getTime() : 0
  },
  /** Korisnik zapamćen od prošlog otvaranja, dok se sesija ne obnovi. */
  expect(userId: number) { expectedId = userId },
  onExpired(fn: () => void) { expiredListeners.add(fn); return () => { expiredListeners.delete(fn) } },
  /** U drugoj kartici istog preglednika prijavio se netko drugi; kolačić je zajednički, pa je ovo sada njegova sesija. */
  onSwitched(fn: (user: User) => void) { switchedListeners.add(fn); return () => { switchedListeners.delete(fn) } },
}

export class ApiError extends Error {
  constructor(public status: number, message: string) { super(message) }
}

/** Obnavlja sesiju iz kolačića; istodobni pozivi dijele isti zahtjev. Null znači da sesije više nema, a pogreška da poslužitelj ne odgovara. */
export function refreshSession(): Promise<AuthResponse | null> {
  const once = async () => {
    const res = await fetch('/api/auth/refresh', { method: 'POST' }).catch(() => null)
    if (res?.ok) return (await res.json()) as AuthResponse
    if (res?.status === 401) return null
    throw new ApiError(res?.status ?? 0, 'Poslužitelj trenutačno nije dostupan. Pokušajte ponovno.')
  }
  const before = changes
  // Ako je druga kartica upravo obnovila sesiju, kolačić je već zamijenjen pa drugi pokušaj uspijeva.
  refreshing ??= once()
    .then(r => r ?? new Promise<AuthResponse | null>(ok => setTimeout(() => ok(once()), 400)))
    .then(r => {
      // Korisnik se u međuvremenu prijavio ili odjavio: zakašnjeli odgovor ne smije to poništiti.
      if (changes !== before) return current
      const previous = current?.user.id ?? expectedId
      session.set(r)
      if (r && previous && r.user.id !== previous) {
        switchedListeners.forEach(fn => fn(r.user))
        // Ono što je započeo prijašnji korisnik ne smije se izvršiti pod novim računom.
        throw new ApiError(409, 'U drugoj kartici prijavljen je drugi račun.')
      }
      return r
    })
    .finally(() => { refreshing = null })
  return refreshing
}

/** Važeći pristupni token, po potrebi obnovljen (koristi ga i SignalR veza). */
export async function getAccessToken(): Promise<string | null> {
  if (accessToken && Date.now() < expiresAt - 30_000) return accessToken
  return (await refreshSession())?.token ?? null
}

async function request(path: string, init: RequestInit = {}, retried = false): Promise<Response> {
  const isAuthCall = path.startsWith('/auth/') && !path.startsWith('/auth/me')
  const token = isAuthCall ? null : await getAccessToken()
  const res = await fetch(`/api${path}`, {
    ...init,
    headers: {
      // za FormData preglednik sam postavlja Content-Type s granicom dijelova
      ...(init.body instanceof FormData ? {} : { 'Content-Type': 'application/json' }),
      ...(token ? { Authorization: `Bearer ${token}` } : {}),
      ...init.headers,
    },
  })
  if (res.status === 401 && !isAuthCall) {
    if (!retried && await refreshSession()) return request(path, init, true)
    session.set(null)
    expiredListeners.forEach(fn => fn())
  }
  if (!res.ok) {
    let message = 'Došlo je do pogreške.'
    try {
      const body = await res.json()
      message = body.message ?? (body.errors ? Object.values(body.errors).flat().join(' ') : message)
    } catch { /* tijelo nije JSON */ }
    if (res.status === 401 && !isAuthCall) message = 'Prijava je istekla, prijavite se ponovno.'
    throw new ApiError(res.status, message)
  }
  return res
}

export async function api<T>(path: string, init?: RequestInit): Promise<T> {
  const res = await request(path, init)
  if (res.status === 204) return undefined as T
  return res.json() as Promise<T>
}

export const apiBlob = async (path: string) => (await request(path)).blob()

export const post = <T,>(path: string, body?: unknown) =>
  api<T>(path, { method: 'POST', body: body === undefined ? undefined : JSON.stringify(body) })

export const put = <T,>(path: string, body: unknown) =>
  api<T>(path, { method: 'PUT', body: JSON.stringify(body) })

/** Vraća null kad API odgovori s 204 (nema podataka). */
export const getOptional = async <T,>(path: string) => (await api<T | undefined>(path)) ?? null

export const days = [
  { bit: 1, short: 'Pon', name: 'ponedjeljak' }, { bit: 2, short: 'Uto', name: 'utorak' },
  { bit: 4, short: 'Sri', name: 'srijeda' }, { bit: 8, short: 'Čet', name: 'četvrtak' },
  { bit: 16, short: 'Pet', name: 'petak' }, { bit: 32, short: 'Sub', name: 'subota' },
  { bit: 64, short: 'Ned', name: 'nedjelja' },
]
export const workDaysText = (mask: number) => days.filter(d => mask & d.bit).map(d => d.short).join(', ') || 'nije navedeno'

export const unitLabel: Record<PriceUnit, string> = { Fixed: 'paušalno', PerHour: 'po satu', PerSquareMeter: 'po m²', PerPiece: 'po komadu' }
export const businessTypeLabel: Record<BusinessType, string> = { Craft: 'Obrt', Company: 'Trgovačko društvo', Other: 'Ostalo' }

/** Današnji datum u obliku YYYY-MM-DD po lokalnom vremenu. */
export const todayIso = (d = new Date()) => {
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`
}
export const dateHr = (iso: string) => new Date(`${iso.slice(0, 10)}T12:00:00`).toLocaleDateString('hr-HR')

export const urgencyLabel: Record<Urgency, string> = { Urgent: 'Hitno', ThisWeek: 'Ovaj tjedan', Flexible: 'Po dogovoru' }
export const paymentLabel: Record<PaymentMethod, string> = { Cash: 'Gotovina' }
export const paymentText = (p: PaymentMethod) => `Plaćanje: ${paymentLabel[p].toLowerCase()}`
export const statusLabel: Record<JobStatus, string> = { Open: 'Otvoren', InProgress: 'U izvršenju', Completed: 'Završen', Cancelled: 'Otkazan' }

export function timeAgo(iso: string) {
  const diff = (Date.now() - new Date(iso).getTime()) / 60000
  if (diff < 60) return `prije ${Math.max(1, Math.round(diff))} min`
  if (diff < 1440) return `prije ${Math.round(diff / 60)} h`
  const midnight = (t: Date) => new Date(t.getFullYear(), t.getMonth(), t.getDate()).getTime()
  const d = Math.round((midnight(new Date()) - midnight(new Date(iso))) / 86_400_000)
  return d === 1 ? 'jučer' : `prije ${d} dana`
}

export const eur = (n: number) =>
  `${n.toLocaleString('hr-HR', { minimumFractionDigits: Number.isInteger(n) ? 0 : 2, maximumFractionDigits: 2 })} €`

/** Broj s imenicom u pravom obliku: 1 ponuda, 2 ponude, 5 ponuda, 11 ponuda, 21 ponuda. */
export function plural(n: number, one: string, few: string, many: string) {
  const last = n % 10
  const teen = n % 100 >= 11 && n % 100 <= 14
  return teen || last === 0 || last > 4 ? many : last === 1 ? one : few
}
export const offersText = (n: number) => `${n} ${plural(n, 'ponuda', 'ponude', 'ponuda')}`
