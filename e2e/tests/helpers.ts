import { expect, request as apiRequest, type APIRequestContext, type Browser, type Page } from '@playwright/test'

/** Demo računi iz DemoSeeder.cs (lozinka iz seed podataka projekta). */
export const PASSWORD = 'Lozinka123!'
export const users = {
  ana: 'ana.horvat@primjer.hr',
  petra: 'petra.maric@primjer.hr',
  marko: 'marko.kovac@primjer.hr',
  ivan: 'ivan.babic@primjer.hr',
  tomislav: 'tomislav.peric@primjer.hr',
  admin: 'admin@primjer.hr',
}

export const category = { vodoinstalater: 1, elektricar: 2, stolar: 3 }

/** Jedinstvena oznaka da se testovi mogu ponavljati nad istom bazom. */
export const unique = (text: string) => `${text} ${Date.now().toString(36).slice(-5)}`

const baseURL = () => process.env.BASE_URL ?? 'https://localhost:8443'

/** Prijava; klijent zatim radi u zadanom gradu (odabere ga prvi put ili promijeni zapamćeni). */
export async function login(page: Page, email: string, password = PASSWORD, city: 'Zagreb' | 'Split' = 'Split') {
  await page.goto('/prijava')
  await page.getByLabel('E-mail').fill(email)
  await page.getByLabel('Lozinka').fill(password)
  await page.getByRole('button', { name: 'Prijavi se', exact: true }).click()
  const question = page.getByRole('heading', { name: 'U kojem ste gradu' })
  const nav = page.getByRole('navigation', { name: 'Glavna navigacija' })
  await question.or(nav).waitFor()
  if (await question.isVisible()) await page.getByRole('button', { name: city, exact: true }).click()
  await nav.waitFor()
  const remembered = page.locator('.city-select')
  if (await remembered.count()) {
    if (await remembered.inputValue() !== city) await remembered.selectOption(city)
    await expect(remembered).toHaveValue(city)
  }
}

/** Novi preglednički kontekst (zasebni kolačići) s prijavljenim korisnikom. */
export async function openAs(browser: Browser, email: string) {
  const context = await browser.newContext()
  const page = await context.newPage()
  await login(page, email)
  return { context, page }
}

export interface ApiUser { api: APIRequestContext; id: number; token: string; email: string }

/** API klijent za pripremu podataka (koraci „Zadano” u scenarijima). */
export async function apiAs(email: string, password = PASSWORD): Promise<ApiUser> {
  const anon = await apiRequest.newContext({ baseURL: baseURL(), ignoreHTTPSErrors: true })
  const res = await anon.post('/api/auth/login', { data: { email, password }, headers: { 'X-Client': 'mobile' } })
  expect(res.ok(), `prijava ${email}: ${res.status()}`).toBeTruthy()
  const body = await res.json()
  await anon.dispose()
  const api = await apiRequest.newContext({
    baseURL: baseURL(),
    ignoreHTTPSErrors: true,
    extraHTTPHeaders: { Authorization: `Bearer ${body.token}`, 'X-Client': 'mobile' },
  })
  return { api, id: body.user.id, token: body.token, email }
}

/** Zadnji kod poslan na adresu, iz testnog poštanskog sandučića (Mailpit). */
export async function emailCode(email: string) {
  const mail = await apiRequest.newContext({ baseURL: process.env.MAIL_URL ?? 'http://localhost:8025' })
  let code = ''
  await expect.poll(async () => {
    const res = await mail.get('/api/v1/search', { params: { query: `to:"${email}"`, limit: 1 } })
    const subject: string = (await res.json()).messages?.[0]?.Subject ?? ''
    return code = subject.match(/^\d+/)?.[0] ?? ''
  }, { message: `kod za ${email}` }).not.toBe('')
  await mail.dispose()
  return code
}

/** Naslov zadnje poruke poslane na adresu. */
export async function lastSubject(email: string): Promise<string> {
  const mail = await apiRequest.newContext({ baseURL: process.env.MAIL_URL ?? 'http://localhost:8025' })
  const res = await mail.get('/api/v1/search', { params: { query: `to:"${email}"`, limit: 1 } })
  const subject = (await res.json()).messages?.[0]?.Subject ?? ''
  await mail.dispose()
  return subject
}

export async function apiRegister(role: 'Client' | 'Contractor', city = 'Zagreb', confirmed = true) {
  const email = `${role.toLowerCase()}.${Date.now()}${Math.floor(Math.random() * 1000)}@test.hr`
  const anon = await apiRequest.newContext({ baseURL: baseURL(), ignoreHTTPSErrors: true })
  const res = await anon.post('/api/auth/register', {
    data: { email, password: PASSWORD, firstName: 'Test', lastName: role === 'Client' ? 'Klijent' : 'Majstor', city, phone: null, role },
    headers: { 'X-Client': 'mobile' },
  })
  expect(res.ok(), `registracija: ${res.status()}`).toBeTruthy()
  if (confirmed) {
    const { token } = await res.json()
    const done = await anon.post('/api/auth/me/email/confirm', { data: { code: await emailCode(email) }, headers: { Authorization: `Bearer ${token}` } })
    expect(done.ok(), `potvrda e-maila: ${done.status()}`).toBeTruthy()
  }
  await anon.dispose()
  return email
}

export async function createJob(client: ApiUser, data: { title: string; categoryId?: number; city?: string; urgency?: string; address?: string }) {
  const res = await client.api.post('/api/jobs', {
    data: {
      serviceCategoryId: data.categoryId ?? category.vodoinstalater,
      title: data.title,
      description: 'Opis kvara za prihvatni test.',
      city: data.city ?? 'Split', // demo majstori Marko, Ivan i Tomislav rade u Splitu
      urgency: data.urgency ?? 'ThisWeek',
      address: data.address,
    },
  })
  expect(res.ok(), `novi zahtjev: ${res.status()}`).toBeTruthy()
  return (await res.json()) as { id: number; title: string }
}

export async function sendOffer(contractor: ApiUser, jobId: number, price: number, note = '', visitAt?: string) {
  const res = await contractor.api.post(`/api/jobs/${jobId}/offers`, { data: { price, note, visitAt } })
  expect(res.ok(), `ponuda: ${res.status()}`).toBeTruthy()
  return (await res.json()) as { id: number; contractorProfileId: number | null }
}

/** Poruke su moguće tek uz prihvaćenu ponudu: majstor je šalje, a klijent prihvaća. */
export async function agree(client: ApiUser, contractor: ApiUser, jobId: number, price = 40) {
  const offer = await sendOffer(contractor, jobId, price)
  const res = await client.api.post(`/api/offers/${offer.id}/accept`)
  expect(res.ok(), `prihvaćanje: ${res.status()}`).toBeTruthy()
}

/** Ispravan OIB (kontrolna znamenka po ISO 7064, MOD 11,10), izmišljen za test. */
export function testOib() {
  const digits = Array.from({ length: 10 }, () => Math.floor(Math.random() * 10))
  let a = 10
  for (const d of digits) {
    a = (a + d) % 10
    if (a === 0) a = 10
    a = (a * 2) % 11
  }
  const check = (11 - a) % 10
  return digits.join('') + check
}

/** Sljedeći ponedjeljak u formatu YYYY-MM-DD (po zagrebačkom vremenu). */
export function nextMonday() {
  const now = new Date(new Date().toLocaleString('en-US', { timeZone: 'Europe/Zagreb' }))
  const add = ((8 - now.getDay()) % 7) || 7
  now.setDate(now.getDate() + add)
  const p = (n: number) => String(n).padStart(2, '0')
  return `${now.getFullYear()}-${p(now.getMonth() + 1)}-${p(now.getDate())}`
}

/** Trenutak zadanog dana i sata po zagrebačkom vremenu, neovisno o zoni računala koje izvodi testove. */
export function zagrebTime(day: string, time: string) {
  const summer = new Date(`${day}T${time}:00+02:00`)
  const matches = summer.toLocaleTimeString('hr-HR', { timeZone: 'Europe/Zagreb', hour: '2-digit', minute: '2-digit' }) === time
  return (matches ? summer : new Date(`${day}T${time}:00+01:00`)).toISOString()
}

/** Testna fotografija 2400 x 1800 nacrtana u pregledniku (JPEG). */
export async function drawPhoto(page: Page) {
  const base64 = await page.evaluate(() => {
    const canvas = document.createElement('canvas')
    canvas.width = 2400
    canvas.height = 1800
    const ctx = canvas.getContext('2d')!
    ctx.fillStyle = '#6b8fb5'
    ctx.fillRect(0, 0, 2400, 1800)
    ctx.fillStyle = '#444'
    ctx.fillRect(0, 800, 2400, 220)
    return canvas.toDataURL('image/jpeg', 0.9).split(',')[1]
  })
  return Buffer.from(base64, 'base64')
}

/** Umeće EXIF segment s izmišljenom lokacijom, kakav mobitel doda svojoj fotografiji. */
export function withExif(jpeg: Buffer) {
  const payload = Buffer.from('Exif\0\0GPS 45.81 15.98', 'latin1')
  const head = Buffer.from([0xff, 0xe1, 0, payload.length + 2])
  return Buffer.concat([jpeg.subarray(0, 2), head, payload, jpeg.subarray(2)])
}
