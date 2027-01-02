import { expect, test, type Page } from '@playwright/test'
import {
  agree, apiAs, apiRegister, category, createJob, drawPhoto, emailCode, login, nextMonday, openAs, PASSWORD, sendOffer, testOib, unique, users, withExif, zagrebTime, lastSubject
} from './helpers'

/*
 * Prihvatni testovi: svaki scenarij provjerava jedan zahtjev iz prijave teme kroz web sučelje,
 * onako kako bi ga izveo korisnik. Oznake PT-xx odgovaraju tablici u docs/testiranje/prihvatni-testovi.md.
 * Koraci „Zadano” pripremaju podatke kroz API, a koraci „Kada” i „Tada” izvode se u pregledniku.
 */

/** Posao otvoren na stranici „Poslovi”. */
const pane = (page: Page) => page.getByRole('region', { name: 'Odabrani posao' })

/** Upisuje pretragu i čeka popis; on se dohvaća tek nakon kratke stanke u pisanju. */
async function searchJobs(page: Page, text: string) {
  const found = page.waitForResponse(r => r.url().includes('/api/jobs?') && new URL(r.url()).searchParams.get('q') === text)
  await page.getByLabel('Pretraga').fill(text)
  await found
}

test.describe('Z1 Registracija i autentikacija', () => {
  test('PT-01 klijent se registrira, odjavi i ponovno prijavi', async ({ page }) => {
    const email = `iva.${Date.now()}@test.hr`
    await page.goto('/registracija')
    await page.getByRole('button', { name: 'Ja sam majstor' }).click()
    await page.getByLabel('Grad u kojem radite').selectOption('Split')
    await page.getByRole('button', { name: 'Prethodni korak' }).click()
    await page.getByRole('button', { name: 'Trebam majstora' }).click()
    await expect(page.getByLabel('Grad u kojem radite')).toHaveCount(0)
    await page.getByLabel('Ime', { exact: true }).fill('Iva')
    await page.getByLabel('Prezime').fill('Test')
    await page.getByRole('button', { name: 'Dalje' }).click()
    await page.getByLabel('E-mail').fill(email)
    await page.getByLabel('Lozinka').fill(PASSWORD)
    await page.getByRole('button', { name: 'Otvori račun' }).click()

    await expect(page.getByRole('heading', { name: 'Potvrdite e-mail' })).toBeVisible()
    const code = await emailCode(email)
    await page.getByLabel('Kod iz poruke').fill(code === '000000' ? '000001' : '000000')
    await page.getByRole('button', { name: 'Potvrdi' }).click()
    await expect(page.getByText('Kod nije ispravan.')).toBeVisible()
    await page.getByLabel('Kod iz poruke').fill(code)
    await page.getByRole('button', { name: 'Potvrdi' }).click()

    // grad se bira jednom, nakon registracije
    await expect(page.getByRole('heading', { name: 'U kojem ste gradu' })).toBeVisible()
    await page.getByRole('button', { name: 'Zagreb', exact: true }).click()
    await expect(page).toHaveURL(/\/zahtjevi$/)
    await expect(page.getByRole('heading', { name: 'Moji zahtjevi' })).toBeVisible()

    // sljedeća prijava ga pamti, kao i svaku kasniju promjenu
    const again = async (city: string) => {
      await page.getByRole('button', { name: 'Odjava' }).click()
      await expect(page).toHaveURL(/\/prijava$/)
      await page.getByLabel('E-mail').fill(email)
      await page.getByLabel('Lozinka').fill(PASSWORD)
      await page.getByRole('button', { name: 'Prijavi se', exact: true }).click()
      await expect(page.getByRole('heading', { name: 'Moji zahtjevi' })).toBeVisible()
      await expect(page.locator('.city-select')).toHaveValue(city)
    }
    await again('Zagreb')
    await page.locator('.city-select').selectOption('Split')
    await expect(page.locator('.city-select')).toHaveValue('Split')
    await again('Split')
  })

  test('PT-31 bez potvrđenog e-maila majstor ne može dalje, a klijent ne može poslati zahtjev', async ({ page, browser }) => {
    const email = await apiRegister('Client', 'Split', false)
    await login(page, email)
    await expect(page.getByText('Da biste mogli slati zahtjeve, potvrdite svoj e-mail.')).toBeVisible()
    await page.getByRole('link', { name: 'Majstori' }).click()
    await expect(page.locator('a.card').first()).toBeVisible()
    await page.getByRole('link', { name: 'Novi zahtjev' }).click()
    await expect(page.getByLabel('Kod iz poruke')).toBeVisible()
    await expect(page.getByRole('heading', { name: 'Što treba popraviti?' })).toHaveCount(0)
    await page.getByLabel('Kod iz poruke').fill(await emailCode(email))
    await page.getByRole('button', { name: 'Potvrdi' }).click()
    await expect(page.getByRole('heading', { name: 'Što treba popraviti?' })).toBeVisible()

    const contractor = await apiRegister('Contractor', 'Split', false)
    const context = await browser.newContext()
    const p = await context.newPage()
    await p.goto('/prijava')
    await p.getByLabel('E-mail').fill(contractor)
    await p.getByLabel('Lozinka').fill(PASSWORD)
    await p.getByRole('button', { name: 'Prijavi se', exact: true }).click()
    await expect(p.getByRole('heading', { name: 'Potvrdite e-mail' })).toBeVisible()
    await p.goto('/poslovi')
    await expect(p).toHaveURL(/\/potvrda$/)
    await p.getByLabel('Kod iz poruke').fill(await emailCode(contractor))
    await p.getByRole('button', { name: 'Potvrdi' }).click()
    await expect(p).toHaveURL(/\/moj-profil$/)
    await context.close()
  })

  test('PT-32 korisnik u postavkama mijenja grad i e-mail, koji vrijedi tek nakon potvrde', async ({ page }) => {
    const email = await apiRegister('Client')
    const next = `nova.${Date.now()}@test.hr`
    await login(page, email, PASSWORD, 'Zagreb')
    await page.getByRole('link', { name: 'Postavke' }).click()

    // gumb radi samo kad postoji stvarna promjena
    const form = page.locator('form.card')
    const save = form.getByRole('button', { name: 'Spremi' })
    await expect(save).toBeDisabled()
    await form.getByLabel('Ime', { exact: true }).fill('Ivana')
    await expect(save).toBeEnabled()
    await form.getByLabel('Ime', { exact: true }).fill('Test')
    await expect(save).toBeDisabled()

    await form.getByLabel('Grad').selectOption('Split')
    await save.click()
    await expect(page.getByText('Podaci su spremljeni.')).toBeVisible()
    await expect(save).toBeDisabled()
    await expect(page.locator('.city-select')).toHaveValue('Split')

    await form.getByLabel(/^E-mail/).fill(next)
    await save.click()
    await expect(page.getByRole('heading', { name: 'Potvrdite novi e-mail' })).toBeVisible()
    await expect(form.getByLabel(/^E-mail/)).toHaveValue(email) // do potvrde vrijedi stara adresa
    await page.getByLabel('Kod iz poruke').fill(await emailCode(next))
    await page.getByRole('button', { name: 'Potvrdi' }).click()
    await expect(page.getByRole('heading', { name: 'Potvrdite novi e-mail' })).toHaveCount(0)
    await expect(form.getByLabel(/^E-mail/)).toHaveValue(next)

    await page.getByRole('button', { name: 'Odjava' }).click()
    await login(page, next)
  })

  test('PT-33 korisnik mijenja lozinku u postavkama, a zaboravljenu postavlja kodom iz e-maila', async ({ page, browser }) => {
    const email = await apiRegister('Client')
    const other = await openAs(browser, email)
    await login(page, email)
    await page.getByRole('link', { name: 'Postavke' }).click()
    await page.getByRole('button', { name: 'Promijeni lozinku' }).click()
    const change = async (current: string) => {
      await page.getByLabel('Trenutačna lozinka').fill(current)
      await page.getByLabel(/^Nova lozinka/).fill('DrugaLozinka1')
      await page.getByRole('button', { name: 'Promijeni', exact: true }).click()
    }
    await change('kriva-lozinka')
    await expect(page.getByText('Trenutačna lozinka nije ispravna.')).toBeVisible()
    await change(PASSWORD)
    await expect(page.getByText('Lozinka je promijenjena.')).toBeVisible()

    // ovaj uređaj ostaje prijavljen, a drugi ne
    await page.reload()
    await expect(page.getByRole('heading', { name: 'Postavke' })).toBeVisible()
    await other.page.reload()
    await expect(other.page).toHaveURL(/\/prijava$/)

    const p = other.page
    await p.getByLabel('E-mail').fill(email)
    await p.getByRole('link', { name: 'Zaboravili ste lozinku?' }).click()
    await expect(p.getByLabel('E-mail')).toHaveValue(email)
    const before = await emailCode(email)
    await p.getByRole('button', { name: 'Pošalji kod' }).click()
    await expect(p.getByRole('heading', { name: 'Nova lozinka' })).toBeVisible()
    await expect.poll(() => emailCode(email)).not.toBe(before)
    await p.getByLabel('Kod iz poruke').fill(await emailCode(email))
    await p.getByLabel(/^Nova lozinka/).fill('TrecaLozinka1')
    await p.getByRole('button', { name: 'Spremi i prijavi me' }).click()
    await expect(p.getByRole('heading', { name: 'Moji zahtjevi' })).toBeVisible()
    await other.context.close()

    await page.getByRole('button', { name: 'Odjava' }).click()
    await login(page, email, 'TrecaLozinka1')
  })

  test('PT-25 spora obnova sesije ne odjavljuje korisnika koji se upravo prijavio', async ({ page }) => {
    const email = await apiRegister('Client')
    let answered = 0
    await page.route('**/api/auth/refresh', async route => {
      await new Promise(ok => setTimeout(ok, 1500))
      await route.fulfill({ status: 401 })
      answered++
    })
    await login(page, email)
    await expect.poll(() => answered).toBe(2) // stigla su oba zakašnjela odgovora
    await expect(page.getByRole('heading', { name: 'Moji zahtjevi' })).toBeVisible()
  })

  test('PT-29 klijent i majstor u postavkama spremaju broj telefona', async ({ page, browser }) => {
    const settings = async (p: typeof page, phone: string) => {
      await p.getByRole('link', { name: 'Postavke' }).click()
      await p.getByLabel('Broj telefona').fill(phone)
      await p.getByRole('button', { name: 'Spremi' }).click()
    }
    await login(page, await apiRegister('Client'))
    await settings(page, '123')
    await expect(page.getByText('Upišite ispravan broj telefona')).toBeVisible()
    await settings(page, '091 234 5678')
    await expect(page.getByText('Podaci su spremljeni.')).toBeVisible()
    await page.reload()
    await expect(page.getByLabel('Broj telefona')).toHaveValue('091 234 5678')
    await settings(page, '')
    await expect(page.getByText('Podaci su spremljeni.')).toBeVisible()

    const contractor = await openAs(browser, await apiRegister('Contractor'))
    await settings(contractor.page, '+385 21 345 678')
    await expect(contractor.page.getByText('Podaci su spremljeni.')).toBeVisible()
    // profil nije u izborniku, nego se otvara klikom na ime
    await expect(contractor.page.getByRole('link', { name: 'Profil', exact: true })).toHaveCount(0)
    await contractor.page.getByRole('link', { name: /, moj profil$/ }).click()
    await expect(contractor.page).toHaveURL(/\/moj-profil$/)
    await contractor.page.getByRole('link', { name: 'Postavke' }).click()
    await expect(contractor.page.getByLabel('Broj telefona')).toHaveValue('+385 21 345 678')
    await contractor.context.close()
  })

  test('PT-30 korisnik mijenja osobne podatke i profilnu sliku koju vide drugi', async ({ page, browser }) => {
    const surname = `Slikić${Date.now().toString(36).replace(/\d/g, 'x')}`
    await login(page, await apiRegister('Contractor', 'Zagreb'))
    await page.getByRole('link', { name: 'Postavke' }).click()
    await page.getByLabel('Ime', { exact: true }).fill('Luka')
    await page.getByLabel('Prezime').fill(surname)
    await page.getByLabel('Grad').selectOption('Split')
    await page.getByRole('button', { name: 'Spremi' }).click()
    await expect(page.getByText('Podaci su spremljeni.')).toBeVisible()

    const input = page.locator('.photo-input input')
    await input.setInputFiles({ name: 'opis.txt', mimeType: 'text/plain', buffer: Buffer.from('nije slika') })
    await expect(page.getByRole('alert')).toContainText('ne može otvoriti kao sliku')
    await input.setInputFiles({ name: 'ja.jpg', mimeType: 'image/jpeg', buffer: await drawPhoto(page) })
    await expect(page.getByText('Slika je spremljena.')).toBeVisible()
    await page.reload()
    await expect(page.getByLabel('Prezime')).toHaveValue(surname)
    await expect(page.getByLabel('Grad')).toHaveValue('Split')
    await expect(page.locator('.profile-photo .avatar img')).toBeVisible()
    await expect(page.locator('.userbox .avatar img:visible')).toHaveCount(1) // ista slika stoji i uz ime u zaglavlju

    // klijent u Splitu vidi novo ime i učitanu, kvadratnu sliku
    const client = await openAs(browser, users.petra)
    await client.page.getByRole('link', { name: 'Majstori' }).click()
    await client.page.getByLabel('Ime majstora').fill(surname)
    const card = client.page.locator('a.card', { hasText: `Luka ${surname}` })
    await expect(card).toHaveCount(1)
    await expect.poll(() => card.locator('.avatar img').evaluate((i: HTMLImageElement) => i.naturalWidth > 0 && i.naturalWidth === i.naturalHeight)).toBe(true)

    await page.getByRole('button', { name: 'Ukloni sliku' }).click()
    await expect(page.getByText('Slika je uklonjena.')).toBeVisible()
    await client.page.reload()
    await expect(card.locator('.avatar')).toHaveText('LS')
    await client.context.close()
  })

  test('PT-44 stranica ima svoju ikonu', async ({ page }) => {
    await page.goto('/prijava')
    const links = await page.locator('link[rel="icon"], link[rel="apple-touch-icon"]').evaluateAll(all => all.map(l => (l as HTMLLinkElement).href))
    expect(links).toHaveLength(3)
    for (const link of links) expect((await page.request.get(link)).headers()['content-type']).toMatch(/^image\//)
  })

  test('PT-02 pogrešna lozinka ne prijavljuje korisnika', async ({ page }) => {
    await page.goto('/prijava')
    await page.getByLabel('E-mail').fill(await apiRegister('Client'))
    await page.getByLabel('Lozinka').fill('kriva-lozinka')
    await page.getByRole('button', { name: 'Prijavi se', exact: true }).click()
    await expect(page.getByText('Neispravan e-mail ili lozinka.')).toBeVisible()
    await expect(page).toHaveURL(/\/prijava$/)
  })
})

test.describe('Polje za lozinku', () => {
  test('PT-23 korisnik prikaže i sakrije lozinku pri prijavi', async ({ page }) => {
    const email = await apiRegister('Client')
    await page.goto('/prijava')
    await page.getByLabel('E-mail').fill(email)
    const password = page.getByLabel('Lozinka')
    await expect(password).toHaveAttribute('type', 'password')
    await password.pressSequentially(PASSWORD.slice(0, 4))

    await page.getByRole('button', { name: 'Prikaži lozinku' }).click()
    await expect(password).toHaveAttribute('type', 'text')
    // polje ostaje aktivno, pa korisnik nastavlja tipkati
    await expect(password).toBeFocused()
    await password.press('End')
    await page.keyboard.type(PASSWORD.slice(4))
    await expect(password).toHaveValue(PASSWORD)

    await page.getByRole('button', { name: 'Sakrij lozinku' }).click()
    await expect(password).toHaveAttribute('type', 'password')
    await expect(password).toHaveValue(PASSWORD)
    await expect(page).toHaveURL(/\/prijava$/)
    await page.getByRole('button', { name: 'Prijavi se', exact: true }).click()
    await expect(page.getByRole('heading', { name: 'Moji zahtjevi' })).toBeVisible()
  })
})

test.describe('Z2 Profil izvođača s opisom usluga i cjenikom', () => {
  test('PT-03 novi majstor ispunjava profil i cjenik, a klijent ga vidi', async ({ page, browser }) => {
    const email = await apiRegister('Contractor')
    const item = unique('Zamjena sifona')
    await login(page, email)
    await page.goto('/moj-profil')
    await page.getByLabel('O meni').fill('Vodoinstalater s deset godina iskustva.')
    await page.getByRole('button', { name: 'Vodoinstalater', exact: true }).click()
    await page.getByRole('button', { name: '+ Dodaj stavku' }).click()
    await page.getByLabel('Naziv stavke').fill(item)
    await page.getByLabel('Cijena u eurima').fill('30.50')
    await page.getByRole('button', { name: 'Spremi profil' }).click()
    await expect(page.getByText('Profil je spremljen.')).toBeInViewport()

    await page.reload()
    await expect(page.getByLabel('Naziv stavke')).toHaveValue(item)

    const me = await (await apiAs(email)).api.get('/api/contractors/me')
    const profileId = (await me.json()).id as number
    const ana = await openAs(browser, users.ana)
    await ana.page.goto(`/majstori/${profileId}`)
    await expect(ana.page.getByText('Vodoinstalater s deset godina iskustva.')).toBeVisible()
    await expect(ana.page.getByText(item)).toBeVisible()
    await expect(ana.page.getByText('30,50 €').first()).toBeVisible()
    await ana.page.getByRole('link', { name: 'Objavi zahtjev' }).click()
    await expect(ana.page).toHaveURL(/\/zahtjevi\/novi\?usluga=1$/)
    await expect(ana.page.getByRole('button', { name: 'Vodoinstalater', exact: true })).toHaveClass(/on/)
    await ana.context.close()
  })
})

test.describe('Z3 Objava i pretraga zahtjeva prema vrsti usluge i lokaciji', () => {
  test('PT-04 klijent objavljuje zahtjev i vidi uobičajeni raspon cijena', async ({ page }) => {
    const title = unique('Kapa slavina u kupaonici')
    await login(page, users.ana)
    await page.goto('/zahtjevi/novi')
    await page.getByRole('button', { name: 'Vodoinstalater', exact: true }).click()
    await page.getByLabel('Naslov').fill(title)
    await page.getByLabel('Opis problema').fill('Slavina kapa cijelu noć, brtva je stara.')
    await page.getByRole('button', { name: 'Dalje' }).click()
    await page.getByLabel('Lokacija').selectOption('Zagreb')
    await page.getByRole('button', { name: /^Hitno/ }).click()
    await page.getByLabel('Ulica i kućni broj').fill('Ulica slobode 5')
    await page.getByRole('button', { name: 'Dalje' }).click()
    await expect(page.getByText('Ulica slobode 5, Zagreb')).toBeVisible()
    await expect(page.getByText('Hitno', { exact: true })).toBeVisible()
    await page.getByRole('button', { name: 'Objavi zahtjev' }).click()

    await expect(page).toHaveURL(/\/zahtjevi\/\d+$/)
    await expect(page.getByRole('heading', { name: title })).toBeVisible()
    await expect(page.getByText('Uobičajena cijena')).toBeVisible()

    await page.goto('/zahtjevi')
    await expect(page.getByText(title)).toBeVisible()
    await expect(page.locator('.city-select')).toHaveValue('Split') // zahtjev za Zagreb ne mijenja zapamćeni grad
  })

  test('PT-43 koraci novog zahtjeva: natrag u pregledniku vraća korak, a upisano ostaje', async ({ page }) => {
    await login(page, users.ana)
    await page.goto('/zahtjevi/novi')
    await page.getByRole('button', { name: 'Stolar', exact: true }).click()
    await page.getByLabel('Naslov').fill('Zapinju vrata')
    await page.getByLabel('Opis problema').fill('Stružu po podu.')
    const next = page.getByRole('button', { name: 'Dalje' })
    await next.click()
    await page.getByLabel('Ulica i kućni broj').fill('   ')
    await next.click()
    await expect(page.getByRole('alert')).toHaveText('Upišite ulicu i kućni broj.')
    await page.getByLabel('Ulica i kućni broj').fill('Ulica slobode 5')

    await page.goBack()
    await expect(page.getByLabel('Naslov')).toHaveValue('Zapinju vrata')
    await page.goBack()
    await expect(page.getByRole('button', { name: 'Stolar', exact: true })).toHaveAttribute('aria-pressed', 'true')
    await next.click()
    await next.click()
    await expect(page.getByLabel('Ulica i kućni broj')).toHaveValue('Ulica slobode 5')

    // dvostruki klik ne preskače pregled i ne objavljuje zahtjev
    await next.dblclick()
    await expect(page.getByRole('heading', { name: 'Provjerite prije objave' })).toBeVisible()
    await page.getByRole('button', { name: 'Promijeni: Adresa' }).click()
    await expect(page.getByLabel('Ulica i kućni broj')).toHaveValue('Ulica slobode 5')
    await next.click()
    await expect(page.getByRole('button', { name: 'Objavi zahtjev' })).toBeVisible()

    await page.reload() // upisanog više nema, pa se kreće ispočetka
    await expect(page.getByRole('heading', { name: 'Što treba popraviti?' })).toBeVisible()
  })

  test('PT-28 način plaćanja vide klijent na zahtjevu i majstor', async ({ page, browser }) => {
    const title = unique('Plaćanje gotovinom')
    await login(page, users.ana)
    await page.goto('/zahtjevi/novi')
    await page.getByRole('button', { name: 'Vodoinstalater', exact: true }).click()
    await page.getByLabel('Naslov').fill(title)
    await page.getByLabel('Opis problema').fill('Zamjena sifona.')
    await page.getByRole('button', { name: 'Dalje' }).click()
    await page.getByLabel('Ulica i kućni broj').fill('Ulica slobode 5')
    await page.getByRole('button', { name: 'Dalje' }).click()
    await expect(page.getByText('Gotovinom, izravno majstoru')).toBeVisible()
    await page.getByRole('button', { name: 'Objavi zahtjev' }).click()
    await expect(page).toHaveURL(/\/zahtjevi\/\d+$/)
    await expect(page.getByText('Plaćanje: gotovina')).toBeVisible()
    const jobId = Number(page.url().split('/').pop())
    await page.goto('/zahtjevi')
    await expect(page.locator('article.card', { hasText: title })).toContainText('Plaćanje: gotovina')

    const ivan = await openAs(browser, users.ivan)
    await ivan.page.goto('/poslovi')
    await searchJobs(ivan.page, title)
    await expect(pane(ivan.page)).toContainText('Gotovina')
    await sendOffer(await apiAs(users.ivan), jobId, 35, 'Materijal uključen.')
    await ivan.page.goto('/moje-ponude')
    await expect(ivan.page.locator('article.card', { hasText: title })).toContainText('Plaćanje: gotovina')
    await ivan.context.close()
  })

  test('PT-05 majstor pronalazi zahtjev po vrsti usluge i lokaciji', async ({ page }) => {
    const ana = await apiAs(users.ana)
    const title = unique('Ne radi utičnica')
    await createJob(ana, { title, categoryId: category.elektricar, city: 'Zagreb' })

    await login(page, users.ivan)
    await page.goto('/poslovi')
    const card = page.locator('.job-row', { hasText: title })

    await page.getByLabel('Grad').selectOption('Zagreb')
    await page.getByLabel('Vrsta usluge').selectOption({ label: 'Električar' })
    await expect(card).toBeVisible()

    await page.getByLabel('Vrsta usluge').selectOption({ label: 'Stolar' })
    await expect(card).toHaveCount(0)

    await page.getByLabel('Vrsta usluge').selectOption({ label: 'Električar' })
    await page.getByLabel('Grad').selectOption('Split')
    await expect(card).toHaveCount(0)
  })

  test('PT-15 klijent prilaže fotografiju kvara, a majstor je vidi prije slanja ponude', async ({ page, browser }) => {
    const title = unique('Pukla cijev ispod sudopera')
    await login(page, users.ana)
    const photo = withExif(await drawPhoto(page))
    expect(photo.includes('GPS 45.81')).toBe(true)

    await page.goto('/zahtjevi/novi')
    await page.getByRole('button', { name: 'Vodoinstalater', exact: true }).click()
    await page.getByLabel('Naslov').fill(title)
    await page.getByLabel('Opis problema').fill('Voda curi na spoju, vidi sliku.')
    await page.getByLabel('Dodaj fotografije').setInputFiles({ name: 'kvar.jpg', mimeType: 'image/jpeg', buffer: photo })
    await expect(page.getByAltText('Odabrana fotografija 1')).toBeVisible()
    await page.getByRole('button', { name: 'Dalje' }).click()
    await page.getByLabel('Lokacija').selectOption('Split')
    await page.getByLabel('Ulica i kućni broj').fill('Ulica slobode 5')
    await page.getByRole('button', { name: 'Dalje' }).click()
    await expect(page.getByAltText('Odabrana fotografija 1')).toBeVisible()
    await page.getByRole('button', { name: 'Objavi zahtjev' }).click()
    await expect(page).toHaveURL(/\/zahtjevi\/\d+$/)
    await expect(page.getByAltText('Fotografija kvara 1')).toBeVisible()

    const ivan = await openAs(browser, users.ivan)
    await ivan.page.goto('/poslovi')
    await searchJobs(ivan.page, title)
    await pane(ivan.page).getByRole('button', { name: 'Povećaj: Fotografija kvara 1' }).click()
    const large = ivan.page.getByAltText('Uvećana fotografija kvara')
    await expect(large).toBeVisible()
    await expect.poll(() => large.evaluate((img: HTMLImageElement) => img.naturalWidth)).toBe(1600) // smanjeno s 2400 px
    await ivan.page.getByRole('button', { name: 'Zatvori', exact: true }).click()
    await expect(large).toBeHidden()
    await ivan.context.close()

    // Slika poslana izravno API-ju prolazi isto čišćenje, a drugi klijent je ne vidi.
    const jobId = Number(page.url().split('/').pop())
    const ana = await apiAs(users.ana)
    const sent = await ana.api.post(`/api/jobs/${jobId}/photos`, { multipart: { file: { name: 'kvar.jpg', mimeType: 'image/jpeg', buffer: photo } } })
    expect(sent.status()).toBe(201)
    const { id } = await sent.json()
    const stored = await (await ana.api.get(`/api/photos/${id}`)).body()
    expect(stored.length).toBeGreaterThan(1000)
    expect(stored.includes('GPS 45.81')).toBe(false)
    expect((await (await apiAs(users.petra)).api.get(`/api/photos/${id}`)).status()).toBe(403)

    await page.reload()
    page.once('dialog', d => d.accept())
    await page.getByRole('button', { name: 'Ukloni: Fotografija kvara 2' }).click()
    await expect(page.getByText('Fotografija je uklonjena.')).toBeVisible()
    await expect(page.getByAltText('Fotografija kvara 2')).toHaveCount(0)
  })
})

test.describe('Z4 Slanje ponuda i komunikacija', () => {
  test('PT-06 majstor šalje ponudu, klijent je uspoređuje s rasponom i prihvaća', async ({ page, browser }) => {
    const ana = await apiAs(users.ana)
    const title = unique('Curi vodokotlić')
    const job = await createJob(ana, { title })

    await login(page, users.ivan)
    await page.goto('/poslovi')
    await searchJobs(page, title)
    const card = pane(page)
    await card.getByLabel('Cijena (€)').fill('48')
    await card.getByLabel('Kada možete doći').fill(`${nextMonday()}T09:30`)
    await card.getByLabel('Napomena').fill('Mogu doći sutra ujutro.')
    await card.getByRole('button', { name: 'Pošalji ponudu' }).click()
    await expect(page.getByText('Ponuda od 48 € je poslana.')).toBeVisible()
    await expect(card.getByText('Ponuda poslana')).toBeVisible()
    await expect(page.locator('.job-row', { hasText: title })).toContainText('ponuda poslana')
    await expect(card.getByRole('button', { name: 'Pošalji ponudu' })).toHaveCount(0)

    const client = await openAs(browser, users.ana)
    await client.page.goto(`/zahtjevi/${job.id}`)
    const offer = client.page.locator('.card', { hasText: 'Mogu doći sutra ujutro.' })
    await expect(offer.getByText('Ivan Babić')).toBeVisible()
    await expect(offer.getByText('48 €')).toBeVisible()
    await expect(offer.getByText(/uobičajen/)).toBeVisible()
    client.page.once('dialog', d => d.dismiss()) // odustajanje ne mijenja ništa
    await offer.getByRole('button', { name: 'Prihvati' }).click()
    await expect(offer.getByRole('button', { name: 'Prihvati' })).toBeVisible()
    client.page.once('dialog', d => d.accept())
    await offer.getByRole('button', { name: 'Prihvati' }).click()
    await expect(client.page.getByText('Ponuda je prihvaćena, majstor je obaviješten.')).toBeVisible()
    client.page.once('dialog', d => d.accept())
    await client.page.getByRole('button', { name: 'Označi kao završeno' }).click()
    await expect(client.page.getByRole('group', { name: 'Koliko ste zadovoljni poslom?' })).toBeVisible()
    await client.context.close()

    await page.goto('/moje-ponude')
    await page.getByRole('button', { name: /Zatvorene/ }).click()
    const mine = page.locator('.card', { hasText: title })
    await expect(mine.getByText('Prihvaćena')).toBeVisible()
    await expect(mine.getByText('Opis kvara za prihvatni test.')).toBeVisible()
  })

  test('PT-35 adresu vidi tek prihvaćeni majstor, a novi termin vrijedi kad ga druga strana prihvati', async ({ page, browser }) => {
    const ana = await apiAs(users.ana)
    const title = unique('Zamjena sifona')
    const job = await createJob(ana, { title, address: 'Ulica slobode 5' })
    const day = nextMonday()
    await sendOffer(await apiAs(users.ivan), job.id, 60, '', zagrebTime(day, '09:30'))

    await login(page, users.ivan)
    await page.goto('/moje-ponude')
    const pending = page.locator('article.card', { hasText: title })
    await expect(pending).toContainText('u 09:30')
    await expect(pending).not.toContainText('Ulica slobode')

    const client = await openAs(browser, users.ana)
    await client.page.goto(`/zahtjevi/${job.id}`)
    await expect(client.page.getByText('Ulica slobode 5, Split')).toBeVisible()
    const label = await client.page.getByText('Adresa', { exact: true }).boundingBox()
    const address = await client.page.getByText('Ulica slobode 5, Split').boundingBox()
    expect(address!.y).toBeGreaterThanOrEqual(label!.y + label!.height - 1) // adresa je ispod natpisa, ne uz njega
    client.page.once('dialog', d => { expect(d.message()).toContain('u 09:30'); void d.accept() })
    await client.page.locator('article.card', { hasText: 'Ivan Babić' }).getByRole('button', { name: 'Prihvati' }).click()
    await expect(client.page.getByText('Dolazak majstora')).toBeVisible()

    await page.getByRole('link', { name: 'Termini', exact: true }).click()
    const visit = page.getByRole('article').filter({ hasText: title })
    await expect(visit.getByRole('link', { name: 'Ulica slobode 5, Split' })).toBeVisible()
    await visit.getByRole('button', { name: 'Predloži drugi termin' }).click()
    await visit.getByLabel('Novi termin').fill(`${day}T14:00`)
    await visit.getByRole('button', { name: 'Pošalji prijedlog' }).click()
    await expect(visit.getByText('Čeka se odgovor.')).toBeVisible()
    await expect(visit.getByText('Dolazak majstora')).toHaveCount(0) // dan i sat pišu samo jednom
    await expect(visit.locator('.price')).toHaveText('09:30') // do potvrde vrijedi stari termin

    // prijedlog i potvrda stižu bez osvježavanja stranice
    await client.page.getByRole('button', { name: 'Prihvati termin' }).click()
    await expect(client.page.locator('.visit').first()).toContainText('u 14:00')
    await expect(visit.locator('.price')).toHaveText('14:00')
    await client.context.close()
  })

  test('PT-36 zahtjev upućen jednom majstoru drugi vide tek kad ga klijent objavi svima', async ({ page, browser }) => {
    const title = unique('Zahtjev samo za Ivana')
    const ivan = await openAs(browser, users.ivan)
    await ivan.page.goto('/poslovi')
    await expect(ivan.page.locator('.userbox')).toHaveAttribute('data-live', 'true')

    const profileId = (await (await (await apiAs(users.ivan)).api.get('/api/contractors/me')).json()).id as number
    await login(page, users.ana)
    await page.goto(`/majstori/${profileId}`)
    await page.getByRole('link', { name: 'Pošalji zahtjev ovom majstoru' }).click()
    await expect(page.locator('.direct')).toContainText('Zahtjev vidi samo Ivan Babić.')
    await page.getByRole('button', { name: 'Vodoinstalater', exact: true }).click()
    await page.getByLabel('Naslov').fill(title)
    await page.getByLabel('Opis problema').fill('Treba mi baš ovaj majstor.')
    await page.getByRole('button', { name: 'Dalje' }).click()
    await page.getByLabel('Ulica i kućni broj').fill('Ulica slobode 5')
    await page.getByRole('button', { name: 'Dalje' }).click()
    await page.getByRole('button', { name: 'Pošalji zahtjev' }).click()
    await expect(page).toHaveURL(/\/zahtjevi\/\d+$/)
    await expect(page.locator('.direct')).toContainText('Zahtjev vidi samo Ivan Babić.')

    // obavijest i zahtjev stižu bez osvježavanja, a drugi majstor ga ne vidi
    await expect(ivan.page.locator('.toast', { hasText: title })).toContainText('šalje zahtjev samo vama')
    const marko = await openAs(browser, users.marko)
    await marko.page.goto('/poslovi')
    await searchJobs(marko.page, title)
    await expect(marko.page.getByText('Nema otvorenih poslova za odabrane filtre.')).toBeVisible()

    const card = ivan.page.locator('.job-row', { hasText: title })
    await expect(card).toContainText('Samo vama')
    await card.click()
    await expect(pane(ivan.page).getByRole('heading', { name: title })).toBeVisible()
    ivan.page.once('dialog', d => d.accept())
    await pane(ivan.page).getByRole('button', { name: 'Odbij' }).click()
    await expect(card).toHaveCount(0)

    await expect(page.locator('.direct')).toContainText('Ivan Babić ne može preuzeti ovaj posao.')
    await page.getByRole('button', { name: 'Objavi svima' }).click()
    await expect(page.getByText('Zahtjev sada vide svi majstori.')).toBeVisible()
    await expect(marko.page.locator('.job-row', { hasText: title })).toBeVisible()
    await ivan.context.close()
    await marko.context.close()
  })

  test('PT-37 majstor u postavkama isključuje e-mail o novim poslovima', async ({ page }) => {
    await login(page, await apiRegister('Contractor'))
    await page.goto('/postavke')
    const emails = page.getByLabel('Šalji mi e-mail o novim poslovima')
    const save = page.locator('form.card').getByRole('button', { name: 'Spremi' }).first()
    await expect(emails).toBeChecked()
    await expect(save).toBeDisabled()
    await emails.uncheck()
    await save.click()
    await expect(page.getByText('Podaci su spremljeni.')).toBeVisible()
    await page.reload()
    await expect(emails).not.toBeChecked()
  })

  test('PT-38 klijent dobiva e-mail o ponudi, a u postavkama ga može isključiti', async ({ page }) => {
    const email = await apiRegister('Client', 'Split')
    const title = unique('Ponuda e-mailom')
    const job = await createJob(await apiAs(email), { title })
    const ivan = await apiAs(users.ivan)
    expect((await ivan.api.post(`/api/jobs/${job.id}/offers`, { data: { price: 48, note: '' } })).status()).toBe(201)
    await expect.poll(() => lastSubject(email)).toBe(`Nova ponuda: ${title}`)

    await login(page, email)
    await page.goto('/postavke')
    const emails = page.getByLabel('Šalji mi e-mail o novim ponudama')
    await expect(emails).toBeChecked()
    await emails.uncheck()
    await page.locator('form.card').getByRole('button', { name: 'Spremi' }).first().click()
    await expect(page.getByText('Podaci su spremljeni.')).toBeVisible()
    await page.reload()
    await expect(emails).not.toBeChecked()
  })

  test('PT-39 klijent uređuje otvoren zahtjev, a majstor s ponudom dobiva obavijest', async ({ page, browser }) => {
    const title = unique('Curi pipa')
    const job = await createJob(await apiAs(users.ana), { title })
    await sendOffer(await apiAs(users.ivan), job.id, 60)
    const ivan = await openAs(browser, users.ivan)
    await ivan.page.goto('/moje-ponude')
    await expect(ivan.page.locator('.userbox')).toHaveAttribute('data-live', 'true')

    await login(page, users.ana)
    await page.goto('/zahtjevi')
    await page.getByRole('link', { name: `Uredi zahtjev ${title}` }).click() // olovka odmah otvara uređivanje
    const save = page.getByRole('button', { name: 'Spremi' })
    await expect(save).toBeDisabled()
    await page.getByLabel('Naslov').fill(`${title} novo`)
    await page.getByLabel('Opis problema').fill('Zapravo curi bojler.')
    await page.getByRole('button', { name: 'Hitno' }).click()
    await save.click()
    await expect(page.getByText('Zahtjev je spremljen.')).toBeVisible()
    await expect(page.getByRole('heading', { name: `${title} novo` })).toBeVisible()
    await expect(page.getByText('Split · Hitno')).toBeVisible()
    await page.reload()
    await expect(page.getByRole('button', { name: 'Uredi' })).toBeVisible() // obrazac se ne otvara ponovno

    await expect(ivan.page.locator('.toast', { hasText: `${title} novo` })).toContainText('Klijent je promijenio zahtjev')
    await expect(ivan.page.locator('article.card', { hasText: `${title} novo` })).toContainText('Zapravo curi bojler.')
    await ivan.context.close()
  })

  test('PT-07 poruka klijenta stiže majstoru bez osvježavanja stranice', async ({ page, browser }) => {
    const ana = await apiAs(users.ana)
    const ivan = await apiAs(users.ivan)
    const job = await createJob(ana, { title: unique('Zamjena bojlera') })
    await agree(ana, ivan, job.id, 120)
    const text = unique('Možete li doći u četvrtak?')

    await login(page, users.ivan)
    await page.goto(`/poruke/${job.id}/${ana.id}`)
    await expect(page.locator('.userbox')).toHaveAttribute('data-live', 'true')

    const client = await openAs(browser, users.ana)
    await client.page.goto(`/poruke/${job.id}/${ivan.id}`)
    const system = client.page.locator('.bubble.system')
    await expect(system).toContainText('Broj telefona šaljete na vlastitu odgovornost.')
    await client.page.getByLabel('Poruka').fill(text)
    await client.page.getByRole('button', { name: 'Pošalji' }).click()
    await expect(client.page.locator('.bubble', { hasText: text })).toBeVisible()
    await expect(system).toHaveCount(1)

    await expect(page.locator('.bubble', { hasText: text })).toBeVisible({ timeout: 4_000 })
    await client.context.close()
  })

  test('PT-41 slika poslana iz mobilne aplikacije vidi se u razgovoru na webu', async ({ page }) => {
    const ana = await apiAs(users.ana)
    const ivan = await apiAs(users.ivan)
    const job = await createJob(ana, { title: unique('Slika u razgovoru') })
    await agree(ana, ivan, job.id)
    await login(page, users.ana)
    const sent = await ivan.api.post(`/api/jobs/${job.id}/messages/photos`, {
      multipart: { recipientId: String(ana.id), content: '', files: { name: 'slika.jpg', mimeType: 'image/jpeg', buffer: await drawPhoto(page) } },
    })
    expect(sent.status()).toBe(201)

    await page.goto('/poruke')
    const row = page.locator('.conversation').filter({ hasText: job.title })
    await expect(row.locator('.desc')).toHaveText('Slika')
    await row.click()
    await page.getByRole('button', { name: 'Povećaj: Slika 1' }).click()
    await expect(page.getByRole('dialog', { name: 'Slika' }).getByRole('img')).toBeVisible()
    await page.getByRole('button', { name: 'Zatvori' }).click()
    // na webu se slike samo gledaju
    await expect(page.locator('.chat input[type=file]')).toHaveCount(0)
  })

  test('PT-45 popis i razgovor stoje jedan do drugoga, a na uskom zaslonu jedan po jedan', async ({ page }) => {
    const client = await apiAs(await apiRegister('Client'))
    const ivan = await apiAs(users.ivan)
    const titles = [unique('Prvi razgovor'), unique('Drugi razgovor')]
    for (const title of titles) {
      const job = await createJob(client, { title })
      await agree(client, ivan, job.id)
      expect((await ivan.api.post(`/api/jobs/${job.id}/messages`, { data: { recipientId: client.id, content: `Pitanje: ${title}` } })).ok()).toBeTruthy()
    }
    await login(page, client.email)
    await page.goto('/poruke')
    const row = (title: string) => page.locator('a.conversation', { hasText: title })
    // dok korisnik ne odabere razgovor, nijedan se ne otvara ni ne označava pročitanim
    await expect(page.getByText('Odaberite razgovor s popisa.')).toBeVisible()
    await expect(page.locator('a.conversation .badge')).toHaveCount(2)

    await row(titles[0]).click()
    await expect(page.locator('.bubble', { hasText: titles[0] })).toBeVisible()
    await page.getByLabel('Poruka', { exact: true }).fill('Nedovršena poruka')
    await row(titles[1]).click()
    await expect(page.locator('.bubble', { hasText: titles[1] })).toBeVisible()
    await expect(page.getByLabel('Poruka', { exact: true })).toHaveValue('') // nedovršena poruka ne smije otići drugome

    await page.setViewportSize({ width: 390, height: 844 })
    await expect(row(titles[0])).toBeHidden()
    await page.getByRole('link', { name: '← Poruke' }).click()
    await expect(row(titles[0])).toBeVisible()
    await expect(page.locator('.chat')).toHaveCount(0)
  })

  test('PT-46 novi majstor na webu dobiva popis onoga što mu nedostaje na profilu', async ({ page }) => {
    const email = await apiRegister('Contractor', 'Split')
    await login(page, email)
    await page.goto('/poslovi')
    await page.getByRole('link', { name: 'Odaberi usluge' }).click()
    await expect(page.locator('#usluge')).toBeInViewport()
    const setup = page.getByRole('region', { name: 'Dovršite profil' })
    await expect(setup).toContainText('0 od 4 gotovo')

    // pregled ne briše izmjene koje još nisu spremljene
    await page.getByRole('button', { name: 'Vodoinstalater', exact: true }).click()
    await page.getByRole('link', { name: 'Pregled i recenzije' }).click()
    await expect(page.getByRole('heading', { name: 'Recenzije' })).toBeVisible()
    await expect(page.getByRole('button', { name: 'Spremi profil' })).toBeHidden()
    await page.getByRole('link', { name: 'Uređivanje' }).click()
    await page.getByLabel('Cijena od za Vodoinstalater').fill('40')
    await page.getByRole('button', { name: 'Spremi profil' }).click()
    await expect(setup).toContainText('1 od 4 gotovo')

    await setup.getByRole('link', { name: /Cjenik/ }).click()
    await expect(page.locator('#cjenik')).toBeInViewport()
    // popis se ne može sakriti i ostaje dok sve nije gotovo
    await expect(setup.getByRole('button')).toHaveCount(0)
    await page.reload()
    await expect(page.getByLabel('Cijena od za Vodoinstalater')).toHaveValue('40')
    await expect(setup).toContainText('1 od 4 gotovo')
    const headers = { Authorization: `Bearer ${(await (await page.request.post('/api/auth/login', { data: { email, password: PASSWORD } })).json()).token}` }
    const me = await (await page.request.get('/api/contractors/me', { headers })).json()
    expect((await page.request.put('/api/contractors/me', { headers, data: { ...me, services: [{ categoryId: 1, priceFrom: 40, otherService: null }], priceList: [{ categoryId: 1, name: 'Zamjena sifona', unit: 'Fixed', price: 40 }] } })).ok()).toBeTruthy()
    await page.goto('/postavke')
    await page.locator('.photo-input input').setInputFiles({ name: 'ja.jpg', mimeType: 'image/jpeg', buffer: await drawPhoto(page) })
    await expect(page.getByText('Slika je spremljena.')).toBeVisible()
    await page.goto('/moj-profil')
    await expect(setup).toContainText('3 od 4 gotovo')
    await page.locator('#provjera').getByLabel(/Naziv/).fill('Obrt Test')
    await page.locator('#provjera').getByLabel(/OIB/).fill(testOib())
    await page.locator('#provjera').getByRole('button', { name: 'Zatraži provjeru' }).click()
    await expect(setup).toHaveCount(0)
    await page.goto('/poslovi')
    await expect(page.getByRole('heading', { name: 'Poslovi', exact: true })).toBeVisible()
    await expect(page.getByRole('link', { name: 'Odaberi usluge' })).toHaveCount(0)
  })

  test('PT-47 klijentu su majstor, termin i završetak posla prvi na stranici prihvaćenog posla', async ({ page }) => {
    const ana = await apiAs(users.ana)
    const job = await createJob(ana, { title: unique('Curi bojler') })
    await sendOffer(await apiAs(users.marko), job.id, 90)
    const offer = await sendOffer(await apiAs(users.ivan), job.id, 70, '', zagrebTime(nextMonday(), '11:00'))
    expect((await ana.api.post(`/api/offers/${offer.id}/accept`)).ok()).toBeTruthy()

    await login(page, users.ana)
    await page.goto(`/zahtjevi/${job.id}`)
    const agreed = page.getByRole('region', { name: 'Dogovoren posao' })
    await expect(agreed).toContainText('Ivan Babić')
    await expect(agreed).toContainText('70 €')
    await expect(agreed).toContainText('u 11:00')
    await expect(agreed.getByRole('button', { name: 'Označi kao završeno' })).toBeInViewport()
    await expect(page.getByRole('heading', { name: 'Ostale ponude (1)' })).toBeVisible()
    await expect(page.locator('article.card')).toContainText('Marko Kovač')
  })

  test('PT-48 izbornik je u jednom redu, a na uskom zaslonu traka na dnu', async ({ page }) => {
    await page.route('**/api/messages/unread', r => r.fulfill({ json: { count: 120 } }))
    await login(page, users.ana)
    const nav = page.getByRole('navigation', { name: 'Glavna navigacija' })
    await expect(nav.getByLabel('Nepročitano: 120')).toHaveText('99+')
    const rows = () => nav.getByRole('link').evaluateAll(links => new Set(links.map(l => Math.round(l.getBoundingClientRect().top))).size)
    const overflow = () => page.evaluate(() => document.documentElement.scrollWidth - window.innerWidth)
    for (const width of [1280, 1024, 1023, 390, 360]) {
      await page.setViewportSize({ width, height: 780 })
      expect(await rows(), `širina ${width}`).toBe(1)
      expect(await overflow(), `širina ${width}`).toBeLessThanOrEqual(0)
    }
    const bar = (await nav.boundingBox())!
    expect(Math.round(bar.y + bar.height)).toBe(780)
    await nav.getByRole('link', { name: 'Majstori' }).click()
    await expect(page).toHaveURL(/\/majstori/)
    await nav.getByRole('link', { name: 'Zahtjevi', exact: true }).click()
    await expect(page.getByRole('heading', { name: 'Moji zahtjevi' })).toBeVisible()
    await page.getByRole('link', { name: 'Postavke' }).click()
    // traka ne prekriva kraj stranice
    await page.getByRole('button', { name: 'Izbriši račun' }).scrollIntoViewIfNeeded()
    await page.evaluate(() => window.scrollTo(0, document.documentElement.scrollHeight))
    const last = (await page.getByRole('button', { name: 'Izbriši račun' }).boundingBox())!
    expect(last.y + last.height).toBeLessThan(bar.y)
  })

  test('PT-49 kartice ističu hitan zahtjev i cijenu majstora za odabranu uslugu', async ({ page }) => {
    const ana = await apiAs(users.ana)
    const urgent = await createJob(ana, { title: unique('Hitan kvar'), urgency: 'Urgent' })
    const calm = await createJob(ana, { title: unique('Običan kvar'), urgency: 'Flexible' })
    await login(page, users.ana)
    const card = (title: string) => page.locator('article.card', { hasText: title })
    await expect(card(urgent.title).getByText('Hitno', { exact: true })).toBeVisible()
    await expect(card(calm.title)).toContainText('po dogovoru')
    await expect(card(calm.title).getByText('Hitno', { exact: true })).toHaveCount(0)

    await page.goto('/majstori')
    const ivan = page.locator('a.card', { hasText: 'Ivan Babić' })
    await expect(ivan).toContainText('od 40 €') // najniža od svih usluga
    await expect(ivan.getByLabel(/^Ocjena 4\.\d od 5/)).toBeVisible()
    await page.getByLabel('Vrsta usluge').selectOption({ label: 'Električar' })
    await expect(ivan).toContainText('od 45 €')
  })

  test('PT-50 prazne stranice nude sljedeći korak, a dok se popis učitava vide se obrisi', async ({ page, browser }) => {
    await login(page, await apiRegister('Client', 'Split'))
    await expect(page.getByRole('heading', { name: 'Nemate aktivnih zahtjeva' })).toBeVisible()
    await page.getByRole('button', { name: 'Završeni (0)' }).click()
    await expect(page.getByRole('heading', { name: 'Još nema završenih zahtjeva' })).toBeVisible()

    // dok odgovor ne stigne, broj se ne prikazuje kao nula
    let answer = () => {}
    const held = new Promise<void>(done => { answer = done })
    await page.route('**/api/jobs/mine', async r => { await held; await r.continue() })
    await page.reload()
    await expect(page.locator('.skeleton .card').first()).toBeVisible()
    await expect(page.getByRole('button', { name: 'Aktivni', exact: true })).toBeVisible()
    answer()
    await expect(page.getByRole('button', { name: 'Aktivni (0)' })).toBeVisible()
    await expect(page.locator('.skeleton')).toHaveCount(0)

    await page.getByRole('link', { name: 'Poruke' }).click()
    await expect(page.getByRole('heading', { name: 'Još nemate poruka' })).toBeVisible()
    await page.getByRole('link', { name: 'Objavi zahtjev' }).click()
    await expect(page).toHaveURL(/\/zahtjevi\/novi/)

    await page.goto('/majstori?ime=Nepostojeći&hitno=1')
    await expect(page.getByRole('heading', { name: 'Nema takvih majstora' })).toBeVisible()
    await page.getByRole('button', { name: 'Ukloni filtre' }).click()
    await expect(page.locator('a.card', { hasText: 'Ivan Babić' })).toBeVisible()
    await expect(page).toHaveURL(/\/majstori$/)

    const contractor = await openAs(browser, await apiRegister('Contractor', 'Split'))
    await contractor.page.getByRole('link', { name: 'Termini' }).click()
    await expect(contractor.page.getByRole('heading', { name: 'Nemate dogovorenih termina' })).toBeVisible()
    await contractor.page.getByRole('link', { name: 'Pogledaj ponude' }).click()
    await contractor.page.getByRole('link', { name: 'Pogledaj poslove' }).click()
    await expect(contractor.page).toHaveURL(/\/poslovi/)
    await contractor.context.close()
  })

  test('PT-51 na uskom zaslonu slika u zaglavlju vodi u Postavke', async ({ page }) => {
    await page.setViewportSize({ width: 360, height: 780 })
    await login(page, await apiRegister('Client', 'Split'))
    const me = page.getByRole('link', { name: 'Postavke' })
    await expect(me.locator('.avatar')).toBeVisible()
    await expect(page.locator('.userbox .avatar:visible')).toHaveCount(1)
    await me.click()
    await expect(page.getByRole('heading', { name: 'Postavke' })).toBeVisible()
    await page.locator('.photo-input input').setInputFiles({ name: 'ja.jpg', mimeType: 'image/jpeg', buffer: await drawPhoto(page) })
    await expect(me.locator('.avatar img')).toBeVisible() // nova slika odmah je i u zaglavlju
    expect(await page.evaluate(() => document.documentElement.scrollWidth - window.innerWidth)).toBeLessThanOrEqual(0)
    await page.setViewportSize({ width: 1280, height: 780 })
    await expect(page.locator('.userbox .avatar:visible')).toHaveCount(1)
  })

  test('PT-62 na uskom zaslonu majstor profil otvara sa slike u zaglavlju, a postavke s profila', async ({ page }) => {
    await page.setViewportSize({ width: 360, height: 780 })
    await login(page, await apiRegister('Contractor', 'Split'))
    const nav = page.getByRole('navigation', { name: 'Glavna navigacija' })
    await expect(nav.getByRole('link')).toHaveText(['Poslovi', 'Ponude', 'Termini', 'Poruke'])
    await nav.getByRole('link', { name: 'Termini' }).click()
    await expect(page).toHaveURL(/\/moji-termini$/)
    await expect(page.locator('.userbox .avatar:visible')).toHaveCount(1)
    await page.getByRole('link', { name: /, moj profil$/ }).click()
    await expect(page.getByRole('heading', { name: 'Moj profil' })).toBeVisible()
    expect(await page.evaluate(() => document.documentElement.scrollWidth - window.innerWidth)).toBeLessThanOrEqual(0)
    await page.getByRole('link', { name: 'Pregled i recenzije' }).click()
    await page.getByRole('link', { name: 'Postavke' }).click()
    await expect(page.getByRole('heading', { name: 'Postavke' })).toBeVisible()
    await page.getByRole('link', { name: 'Natrag na profil' }).click()
    await expect(page.getByRole('heading', { name: 'Moj profil' })).toBeVisible()
    await page.getByRole('link', { name: 'Natrag', exact: true }).click()
    await expect(page).toHaveURL(/\/moji-termini$/) // vraća na stranicu s koje je otvoren

    await page.setViewportSize({ width: 1280, height: 780 })
    await page.getByRole('link', { name: /, moj profil$/ }).click()
    await expect(page.getByRole('heading', { name: 'Moj profil' })).toBeVisible()
    await expect(page.getByRole('link', { name: 'Natrag', exact: true })).toHaveCount(0)
    await expect(page.getByRole('link', { name: 'Postavke' })).toHaveCount(1)
  })

  test('PT-42 uz „Ostalo” majstor i klijent upisuju uslugu, a druga strana je vidi', async ({ page, browser }) => {
    const contractor = await apiRegister('Contractor', 'Split')
    await login(page, contractor)
    await page.goto('/moj-profil')
    await page.getByRole('button', { name: 'Ostalo', exact: true }).click()
    await page.getByLabel('Što radite pod „Ostalo”').fill('Bravar')
    await page.getByRole('button', { name: 'Spremi profil' }).click()
    await expect(page.getByText('Profil je spremljen.')).toBeVisible()
    await page.getByRole('link', { name: 'Pregled i recenzije' }).click()
    await expect(page.getByText('Ostalo: Bravar').first()).toBeVisible()

    const ana = await openAs(browser, users.ana)
    const title = unique('Zapinje brava')
    await ana.page.goto('/zahtjevi/novi')
    await expect(ana.page.getByLabel('Koja usluga vam treba')).toHaveCount(0)
    await ana.page.getByRole('button', { name: 'Ostalo', exact: true }).click()
    await ana.page.getByLabel('Koja usluga vam treba').fill('Zamjena brave')
    await ana.page.getByRole('button', { name: 'Dalje' }).click()
    await ana.page.getByLabel('Naslov').fill(title)
    await ana.page.getByLabel('Opis problema').fill('Ključ se teško okreće.')
    await ana.page.getByRole('button', { name: 'Dalje' }).click()
    await ana.page.getByLabel('Lokacija').selectOption('Split')
    await ana.page.getByLabel('Ulica i kućni broj').fill('Ulica slobode 5')
    await ana.page.getByRole('button', { name: 'Dalje' }).click()
    await expect(ana.page.getByText('Ostalo: Zamjena brave')).toBeVisible()
    await ana.page.getByRole('button', { name: 'Objavi zahtjev' }).click()
    await expect(ana.page).toHaveURL(/\/zahtjevi\/\d+$/)
    await ana.context.close()

    await page.goto('/poslovi')
    await searchJobs(page, title)
    await expect(page.locator('.job-row', { hasText: title })).toContainText('Ostalo: Zamjena brave')
  })

  test('PT-08 majstor povlači ponudu, a klijent otkazuje zahtjev', async ({ page, browser }) => {
    const ana = await apiAs(users.ana)
    const title = unique('Zamjena kartuše')
    const job = await createJob(ana, { title })
    await sendOffer(await apiAs(users.ivan), job.id, 40)
    await sendOffer(await apiAs(users.marko), job.id, 45)

    await login(page, users.ivan)
    await page.goto('/moje-ponude')
    const mine = page.locator('.card', { hasText: title })
    await expect(mine.getByRole('link', { name: 'Poruke' })).toHaveCount(0)
    page.once('dialog', d => d.accept())
    await mine.getByRole('button', { name: 'Povuci ponudu' }).click()
    await expect(page.getByText('Ponuda je povučena.', { exact: false })).toBeVisible()

    const client = await openAs(browser, users.ana)
    await client.page.goto(`/zahtjevi/${job.id}`)
    await expect(client.page.getByText('Ivan Babić')).toHaveCount(0)
    await client.page.getByRole('button', { name: 'Otkaži zahtjev' }).click()
    await client.page.getByLabel(/Razlog otkazivanja/).fill('Kvar je riješen.')
    await client.page.getByRole('button', { name: 'Otkaži zahtjev' }).click()
    await expect(client.page.getByText('Zahtjev je otkazan. Majstori su obaviješteni.')).toBeVisible()
    await client.context.close()
  })
})

test.describe('Z4 Poruke nakon prihvaćene ponude', () => {
  test('PT-61 majstor uređuje ponudu, a klijent ne može prihvatiti cijenu koju nije vidio', async ({ page, browser }) => {
    const ana = await apiAs(users.ana)
    const ivan = await apiAs(users.ivan)
    const title = unique('Nova brava')
    const job = await createJob(ana, { title })
    await sendOffer(ivan, job.id, 45.5, 'Samo rad.', `${nextMonday()}T08:00:00Z`)

    // klijentova stranica bez veze uživo ostaje na staroj cijeni
    const client = await openAs(browser, users.ana)
    await client.page.goto('/zahtjevi')
    await expect(client.page.locator('.userbox')).toHaveAttribute('data-live', 'true')

    const stale = await client.context.newPage()
    await stale.route('**/hubs/**', r => r.abort())
    await stale.goto(`/zahtjevi/${job.id}`)
    const old = stale.locator('article.card', { hasText: 'Ivan Babić' })
    await expect(old.getByText('45,50 €')).toBeVisible()
    await expect(old.getByText(/Ponuda promijenjena/)).toHaveCount(0)

    await login(page, users.ivan)
    await page.goto('/moje-ponude')
    const card = page.locator('article.card', { hasText: title })
    await card.getByRole('button', { name: 'Uredi ponudu' }).click()
    await expect(card.getByLabel('Cijena (€)')).toHaveValue('45.5')
    await expect(card.getByLabel('Napomena')).toHaveValue('Samo rad.')
    await expect(card.getByLabel('Kada možete doći')).toHaveValue(new RegExp(`^${nextMonday()}T`))
    await card.getByLabel('Cijena (€)').fill('999')
    await card.getByRole('button', { name: 'Odustani' }).click()
    await expect(card.locator('.price')).toHaveText('45,50 €')
    await card.getByRole('button', { name: 'Uredi ponudu' }).click()
    await card.getByLabel('Cijena (€)').fill('60')
    await card.getByLabel('Napomena').fill('Rad i nova brava.')
    await card.getByRole('button', { name: 'Spremi izmjene' }).click()
    await expect(page.getByText('Ponuda je promijenjena, klijent je obaviješten.')).toBeVisible()
    await expect(card.locator('.price')).toHaveText('60 €')

    await expect(client.page.locator('.toast', { hasText: title })).toContainText('60 €')
    await expect(old.getByText('45,50 €')).toBeVisible()
    stale.once('dialog', d => d.accept())
    await old.getByRole('button', { name: 'Prihvati' }).click()
    await expect(stale.getByRole('alert')).toContainText('Majstor je u međuvremenu promijenio ponudu.')
    await expect(old.getByText('60 €')).toBeVisible()
    await expect(old.getByText('Rad i nova brava.')).toBeVisible()
    await expect(old.getByText(/Ponuda promijenjena prije \d+ min/)).toBeVisible()
    stale.once('dialog', d => d.accept())
    await old.getByRole('button', { name: 'Prihvati' }).click()
    await expect(stale.getByText('Ponuda je prihvaćena, majstor je obaviješten.')).toBeVisible()

    await expect(card.getByText('Prihvaćena')).toBeVisible()
    await expect(card.getByRole('button', { name: 'Uredi ponudu' })).toHaveCount(0)
    await expect(card.getByRole('link', { name: 'Poruke' })).toBeVisible()
    await client.context.close()
  })

  test('PT-17 razgovor se otvara prihvaćanjem ponude, s nazivom posla i cijenom', async ({ page, browser }) => {
    const ana = await apiAs(await apiRegister('Client'))
    const title = unique('Ne grije bojler')
    const job = await createJob(ana, { title })
    const ivan = await apiAs(users.ivan)
    const question = unique('Koliko je star bojler?')
    const locked = 'Poruke su moguće tek kad klijent prihvati ponudu.'

    await login(page, users.ivan)
    await page.goto('/poslovi')
    await searchJobs(page, title)
    await expect(pane(page).getByRole('heading', { name: title })).toBeVisible()
    await expect(pane(page).getByRole('link', { name: 'Poruke' })).toHaveCount(0)
    await sendOffer(ivan, job.id, 60)
    await page.goto(`/poruke/${job.id}/${ana.id}`)
    await expect(page.getByText(locked)).toBeVisible()
    await expect(page.getByLabel('Poruka', { exact: true })).toHaveCount(0)
    await page.goto('/poruke')
    await expect(page.locator('.userbox')).toHaveAttribute('data-live', 'true')
    const row = page.locator('a.conversation', { hasText: title })
    await expect(row).toHaveCount(0)

    const accepting = await openAs(browser, ana.email)
    await accepting.page.goto(`/zahtjevi/${job.id}`)
    const offer = accepting.page.locator('article.card', { hasText: 'Ivan Babić' })
    await expect(offer.getByRole('button', { name: 'Prihvati' })).toBeVisible()
    await expect(offer.getByRole('link', { name: 'Poruka' })).toHaveCount(0)
    accepting.page.once('dialog', d => d.accept())
    await offer.getByRole('button', { name: 'Prihvati' }).click()
    await expect(accepting.page.getByText('Ponuda je prihvaćena, majstor je obaviješten.')).toBeVisible()
    await accepting.page.getByRole('link', { name: 'Poruke', exact: true }).click()
    await expect(accepting.page.locator('a.conversation', { hasText: title })).toContainText('Ponuda je prihvaćena, možete se dogovoriti')
    await accepting.context.close()

    // majstoru se razgovor pojavi bez osvježavanja stranice
    await expect(row).toContainText('Ponuda je prihvaćena, možete se dogovoriti')
    await row.click()
    await expect(page.locator('.chat-job')).toContainText(title)
    await expect(page.locator('.chat-job')).toContainText('Prihvaćena ponuda, 60 €')
    await page.getByLabel('Poruka', { exact: true }).fill(question)
    await page.getByRole('button', { name: 'Pošalji' }).click()
    await expect(page.locator('.bubble', { hasText: question })).toBeVisible()

    // klijent se prijavljuje tek poslije, pa obavijest uživo nije mogao vidjeti
    const client = await openAs(browser, ana.email)
    await client.page.setViewportSize({ width: 375, height: 740 })
    const nav = client.page.getByRole('navigation', { name: 'Glavna navigacija' })
    await expect(nav.getByLabel('Nepročitano: 1')).toBeVisible()
    await nav.getByRole('link', { name: /Poruke/ }).click()
    await client.page.getByRole('link', { name: new RegExp(title) }).click()
    await expect(client.page.getByRole('heading', { name: 'Ivan Babić' })).toBeVisible()
    await expect(client.page.locator('.chat-job').getByRole('link', { name: title })).toBeVisible()
    await expect(client.page.locator('.bubble', { hasText: question })).toBeVisible()
    await expect(nav.getByLabel(/Nepročitano/)).toHaveCount(0)
    expect(await client.page.evaluate(() => document.documentElement.scrollWidth - window.innerWidth)).toBeLessThanOrEqual(0)

    await client.page.getByLabel('Poruka', { exact: true }).fill('Deset godina.')
    await client.page.getByRole('button', { name: 'Pošalji' }).click()
    await expect(page.locator('.bubble', { hasText: 'Deset godina.' })).toBeVisible({ timeout: 4_000 })
    await client.context.close()
  })
})

test.describe('Straničenje dugih popisa', () => {
  test('PT-20 majstor lista stranice popisa poslova', async ({ page }) => {
    const client = await apiAs(await apiRegister('Client'))
    const title = unique('Dug popis')
    for (let i = 1; i <= 25; i++) await createJob(client, { title: `${title} br. ${i}.` })

    await login(page, users.ivan)
    await page.goto('/poslovi')
    await searchJobs(page, title)
    const cards = page.locator('.job-row', { hasText: title })
    await expect(page.getByText('25 poslova, stranica 1 od 3')).toBeVisible()
    await expect(cards).toHaveCount(12)
    await expect(cards.first()).toContainText('br. 25.')
    await expect(page.getByRole('button', { name: 'Prethodna' })).toBeDisabled()

    await page.getByRole('button', { name: 'Sljedeća' }).click()
    await expect(cards.first()).toContainText('br. 13.')
    await page.getByRole('button', { name: 'Stranica 3' }).click()
    await expect(cards).toHaveCount(1)
    await expect(cards).toContainText('br. 1.')
    await expect(page.getByText('Prikazano 25–25 od 25')).toBeVisible()
    await expect(page.getByRole('button', { name: 'Sljedeća' })).toBeDisabled()

    // promjena filtra vraća na prvu stranicu
    const searches: string[] = []
    page.on('request', r => { if (r.url().includes('/api/jobs?')) searches.push(new URL(r.url()).searchParams.get('q') ?? '') })
    await page.getByLabel('Pretraga').fill('')
    await page.getByLabel('Pretraga').pressSequentially(`${title} br. 2`, { delay: 20 })
    await expect(cards).toHaveCount(7)
    // upit se šalje nakon stanke u pisanju, a ne za svako slovo
    expect(searches).toEqual([`${title} br. 2`])
    await expect(page.getByRole('navigation', { name: 'Stranice' })).toHaveCount(0)
  })

  test('PT-26 klijent lista stranice majstora i vraća se s profila na istu stranicu', async ({ page }) => {
    for (let i = 0; i < 13; i++) await apiRegister('Contractor', 'Split')
    await login(page, users.petra)
    await page.getByRole('link', { name: 'Majstori' }).click()
    const cards = page.locator('a.card')
    await expect(cards).toHaveCount(12)
    await page.getByRole('button', { name: 'Stranica 2' }).click()
    await expect(page).toHaveURL(/stranica=2/)
    await expect(page.getByText(/Prikazano 13–/)).toBeVisible()
    await expect(cards.filter({ hasText: 'Marko Kovač' })).toHaveCount(0)

    await cards.first().click()
    await expect(page).toHaveURL(/\/majstori\/\d+$/)
    await page.goBack()
    await expect(page.getByRole('button', { name: 'Stranica 2' })).toHaveAttribute('aria-current', 'page')

    await page.getByLabel('Grad').selectOption('Zagreb')
    await expect(page.getByRole('heading', { name: 'Majstori u Zagrebu' })).toBeVisible()
    await expect(page).not.toHaveURL(/stranica=/)
    await expect(cards.filter({ hasText: 'Hrvoje Novak' })).toBeVisible()
  })

  test('PT-21 razgovor prikazuje najnovije poruke, a starije na zahtjev', async ({ page }) => {
    const client = await apiAs(await apiRegister('Client'))
    const ivan = await apiAs(users.ivan)
    const job = await createJob(client, { title: unique('Dug razgovor') })
    await agree(client, ivan, job.id)
    for (let i = 1; i <= 25; i++) {
      const res = await ivan.api.post(`/api/jobs/${job.id}/messages`, { data: { recipientId: client.id, content: `Poruka br. ${i}.` } })
      expect(res.ok()).toBeTruthy()
    }

    await login(page, client.email)
    await page.goto(`/poruke/${job.id}/${ivan.id}`)
    const bubbles = page.locator('.bubble:not(.system)')
    const system = page.locator('.bubble.system')
    await expect(bubbles).toHaveCount(20)
    await expect(bubbles.last()).toContainText('br. 25.')
    await expect(bubbles.last()).toBeInViewport()
    await expect(system).toHaveCount(0) // stoji na početku razgovora, koji još nije učitan

    await page.getByRole('button', { name: 'Starije poruke' }).click()
    await expect(bubbles).toHaveCount(25)
    await expect(bubbles.first()).toContainText('br. 1.')
    await expect(system).toHaveCount(1)
    // pogled ostaje na poruci koja je prije bila prva
    await expect(page.locator('.bubble', { hasText: 'br. 6.' })).toBeInViewport()
    await expect(page.getByRole('button', { name: 'Starije poruke' })).toHaveCount(0)

    await page.getByLabel('Poruka', { exact: true }).fill('Hvala na svemu.')
    await page.getByRole('button', { name: 'Pošalji' }).click()
    await expect(page.locator('.bubble', { hasText: 'Hvala na svemu.' })).toBeInViewport()
    await expect(bubbles).toHaveCount(26)
  })
})

test.describe('Straničenje razgovora', () => {
  test('PT-22 klijent lista stranice razgovora', async ({ page }) => {
    const client = await apiAs(await apiRegister('Client'))
    const ivan = await apiAs(users.ivan)
    const title = unique('Razgovor')
    let firstJob = 0
    for (let i = 1; i <= 22; i++) {
      const job = await createJob(client, { title: `${title} br. ${i}.` })
      if (i === 1) firstJob = job.id
      await agree(client, ivan, job.id)
      const res = await ivan.api.post(`/api/jobs/${job.id}/messages`, { data: { recipientId: client.id, content: `Pitanje ${i}.` } })
      expect(res.ok()).toBeTruthy()
    }

    await login(page, client.email)
    const nav = page.getByRole('navigation', { name: 'Glavna navigacija' })
    // broj nepročitanih obuhvaća i razgovore na drugoj stranici
    await expect(nav.getByLabel('Nepročitano: 22')).toBeVisible()
    await page.goto('/poruke')
    const list = page.locator('a.conversation')
    await expect(page.getByText('22 razgovora, stranica 1 od 2')).toBeVisible()
    await expect(list).toHaveCount(12)
    await expect(list.first()).toContainText('br. 22.')
    await page.getByRole('button', { name: 'Stranica 2' }).click()
    await expect(list).toHaveCount(10)
    await expect(list.first()).toContainText('br. 10.')
    await expect(page).toHaveURL(/stranica=2/)

    await list.last().click()
    await expect(page).toHaveURL(/\/poruke\/\d+\/\d+$/)
    // na širokom zaslonu popis ostaje na istoj stranici, a otvoreni razgovor je označen
    await expect(list).toHaveCount(10)
    await expect(page.locator('a.conversation[aria-current]')).toContainText('br. 1.')
    await expect(page.locator('.chat').getByRole('heading', { name: 'Ivan Babić' })).toBeVisible()
    await expect(page.locator('.bubble:not(.system)')).toContainText('Pitanje 1.')
    await expect(nav.getByLabel('Nepročitano: 21')).toBeVisible()

    await page.goBack()
    await expect(page.getByRole('button', { name: 'Stranica 2' })).toHaveAttribute('aria-current', 'page')
    await expect(list).toHaveCount(10)

    // nova poruka stiže uživo i njezin razgovor dolazi na vrh prve stranice
    await page.getByRole('button', { name: 'Stranica 1' }).click()
    await expect(list.first()).toContainText('br. 22.')
    const sent = await ivan.api.post(`/api/jobs/${firstJob}/messages`, { data: { recipientId: client.id, content: 'Jeste li još zainteresirani?' } })
    expect(sent.ok()).toBeTruthy()
    await expect(list.first()).toContainText('br. 1.')
    await expect(list).toHaveCount(12)
  })
})

test.describe('Z5 Ocjenjivanje i recenzije', () => {
  test('PT-09 klijent ocjenjuje majstora nakon završenog posla', async ({ page }) => {
    const ana = await apiAs(users.ana)
    const ivan = await apiAs(users.ivan)
    const job = await createJob(ana, { title: unique('Zamjena utičnice') , categoryId: category.elektricar })
    const offer = await sendOffer(ivan, job.id, 25)
    expect((await ana.api.post(`/api/offers/${offer.id}/accept`)).ok()).toBeTruthy()
    expect((await ana.api.post(`/api/jobs/${job.id}/complete`)).ok()).toBeTruthy()
    const comment = unique('Brz i uredan rad')

    await login(page, users.ana)
    await page.goto(`/zahtjevi/${job.id}`)
    await page.getByRole('radio', { name: '4 od 5' }).check()
    await page.getByLabel('Komentar').fill(comment)
    await page.getByRole('button', { name: 'Pošalji recenziju' }).click()
    await expect(page.getByText('Hvala na recenziji.')).toBeVisible()
    await page.reload()
    await expect(page.getByText('Ocijenili ste majstora za ovaj posao.')).toBeVisible()
    await expect(page.getByRole('button', { name: 'Pošalji recenziju' })).toHaveCount(0)

    await page.goto(`/majstori/${offer.contractorProfileId}`)
    await expect(page.getByText(comment)).toBeVisible()
  })

  test('PT-52 nakon završetka posla ocjenjivanje je na vrhu i traži odabir zvjezdica', async ({ page }) => {
    const ana = await apiAs(users.ana)
    const job = await createJob(ana, { title: unique('Zamjena brtve') })
    await sendOffer(await apiAs(users.marko), job.id, 70)
    const offer = await sendOffer(await apiAs(users.ivan), job.id, 30)
    expect((await ana.api.post(`/api/offers/${offer.id}/accept`)).ok()).toBeTruthy()

    await page.setViewportSize({ width: 390, height: 844 })
    await login(page, users.ana)
    await page.goto(`/zahtjevi/${job.id}`)
    page.on('dialog', d => d.accept())
    await page.getByRole('button', { name: 'Označi kao završeno' }).click()
    const done = page.getByRole('region', { name: 'Završen posao' })
    await expect(done).toContainText('Ivan Babić')
    await expect(page.getByRole('heading', { name: 'Ostale ponude (1)' })).toBeVisible()
    const send = done.getByRole('button', { name: 'Pošalji recenziju' })
    await expect(send).toBeInViewport()
    await expect(send).toBeDisabled() // nijedna ocjena nije unaprijed odabrana
    await expect(done.getByRole('radio', { checked: true })).toHaveCount(0)

    // tipkovnicom, bez komentara
    await done.getByRole('radio', { name: '4 od 5' }).focus()
    await page.keyboard.press('Space')
    await page.keyboard.press('ArrowRight')
    await expect(done.getByText('Izvrsno', { exact: true })).toBeVisible()
    await send.click()
    await expect(page.getByText('Hvala na recenziji.')).toBeVisible()
    await expect(done).toContainText('Ocijenili ste majstora za ovaj posao.')
    const { reviews } = await (await ana.api.get(`/api/contractors/${offer.contractorProfileId}`)).json()
    expect(reviews).toContainEqual(expect.objectContaining({ rating: 5, comment: '' }))
  })

  test('PT-40 majstor javno odgovara na recenziju, a klijent vidi odgovor', async ({ page, browser }) => {
    const ana = await apiAs(users.ana)
    const job = await createJob(ana, { title: unique('Zamjena sklopke'), categoryId: category.elektricar })
    const offer = await sendOffer(await apiAs(users.ivan), job.id, 25)
    expect((await ana.api.post(`/api/offers/${offer.id}/accept`)).ok()).toBeTruthy()
    expect((await ana.api.post(`/api/jobs/${job.id}/complete`)).ok()).toBeTruthy()
    const [comment, answer] = [unique('Malo je kasnio'), unique('Hvala, isprike na kašnjenju')]

    await login(page, users.ivan)
    await expect(page.locator('.userbox')).toHaveAttribute('data-live', 'true')
    expect((await ana.api.post('/api/contractors/reviews', { data: { jobRequestId: job.id, rating: 4, comment } })).ok()).toBeTruthy()
    await page.locator('.toast', { hasText: 'Nova recenzija' }).getByRole('link').click() // obavijest vodi na recenzije
    const review = page.locator('.card', { hasText: comment }).last()
    await expect(review).toBeInViewport()
    await review.getByRole('button', { name: 'Odgovori' }).click()
    await expect(review.getByRole('button', { name: 'Objavi odgovor' })).toBeDisabled()
    await review.getByLabel('Vaš odgovor').fill(answer)
    await review.getByRole('button', { name: 'Objavi odgovor' }).click()
    await expect(review.locator('.reply')).toContainText(answer)
    await expect(review.getByRole('button', { name: 'Odgovori' })).toHaveCount(0) // samo jedan odgovor

    const client = await openAs(browser, users.ana)
    await client.page.goto(`/zahtjevi/${job.id}`)
    await expect(client.page.locator('.reply')).toContainText(answer)
    await client.page.goto(`/majstori/${offer.contractorProfileId}`)
    const seen = client.page.locator('.card', { hasText: comment }).last()
    await expect(seen.locator('.reply')).toContainText(answer)
    await expect(seen.getByRole('button')).toHaveCount(0)

    page.once('dialog', d => d.accept())
    await review.getByRole('button', { name: 'Izbriši' }).click()
    await expect(review.getByRole('button', { name: 'Odgovori' })).toBeVisible()
    await client.page.reload()
    await expect(seen).toBeVisible()
    await expect(seen.locator('.reply')).toHaveCount(0)
    await client.context.close()
  })
})

test.describe('Slike radova', () => {
  const file = (name: string, buffer: Buffer) => ({ name, mimeType: 'image/jpeg', buffer })

  test('PT-66 majstor dodaje slike radova, a klijent ih vidi na profilu', async ({ page, browser }) => {
    const email = await apiRegister('Contractor', 'Split')
    const me = await apiAs(email)
    const profileId = (await (await me.api.get('/api/contractors/me')).json()).id as number
    const client = await openAs(browser, users.ana)
    await client.page.goto(`/majstori/${profileId}`)
    await expect(client.page.getByRole('heading', { name: 'O meni' })).toBeVisible()
    await expect(client.page.getByRole('heading', { name: 'Radovi' })).toHaveCount(0) // bez slika nema ni odjeljka

    await login(page, email)
    await page.goto('/moj-profil')
    const card = page.getByRole('region', { name: 'Slike radova' })
    await expect(card).toContainText('0 od 12')
    await page.getByLabel('O meni').fill('Još nespremljeno')
    const photo = await drawPhoto(page)
    const input = card.locator('input[type=file]')
    await input.setInputFiles({ name: 'opis.txt', mimeType: 'text/plain', buffer: Buffer.from('nije slika') })
    await expect(card.getByRole('alert')).toContainText('ne može otvoriti kao sliku')
    await input.setInputFiles(Array.from({ length: 5 }, (_, i) => file(`${i}.jpg`, withExif(photo))))
    await expect(card).toContainText('5 od 12')
    await expect(card.locator('.photo img')).toHaveCount(5)
    const saved = page.waitForResponse(r => r.request().method() === 'PUT' && r.url().includes('/me/works/'))
    await card.getByLabel('Opis slike 1').fill('Zamjena bojlera')
    await card.getByLabel('Opis slike 1').press('Enter')
    expect((await saved).ok()).toBeTruthy()
    await expect(page.getByText('Profil je spremljen.')).toHaveCount(0) // Enter sprema samo opis
    await expect(page.getByLabel('O meni')).toHaveValue('Još nespremljeno')

    await client.page.reload()
    const works = client.page.getByRole('region', { name: 'Radovi' })
    await expect(works.locator('.photo img')).toHaveCount(4)
    await works.getByRole('button', { name: 'Prikaži svih 5' }).click()
    await expect(works.locator('.photo img')).toHaveCount(5)
    await works.getByRole('button', { name: 'Povećaj: Zamjena bojlera' }).click()
    const large = client.page.getByRole('dialog', { name: 'Slika rada' })
    await expect(large).toContainText('Zamjena bojlera')
    await expect.poll(() => large.locator('img').evaluate((img: HTMLImageElement) => img.naturalWidth)).toBe(1600)
    await large.getByRole('button', { name: 'Zatvori' }).click()
    await expect(works.getByRole('button', { name: /^Ukloni/ })).toHaveCount(0)
    await client.page.setViewportSize({ width: 360, height: 780 })
    expect(await client.page.evaluate(() => document.documentElement.scrollWidth - window.innerWidth)).toBeLessThanOrEqual(0)

    page.once('dialog', d => d.accept())
    await card.getByRole('button', { name: 'Ukloni: Zamjena bojlera' }).click()
    await expect(card).toContainText('4 od 12')
    await client.page.reload()
    await expect(works.locator('.photo img')).toHaveCount(4)
    await expect(works).not.toContainText('Zamjena bojlera')
    await client.context.close()
  })

  test('PT-67 klijent uz recenziju dodaje slike, a skrivena recenzija skriva i njih', async ({ page, browser }) => {
    const ana = await apiAs(users.ana)
    const job = await createJob(ana, { title: unique('Slika uz recenziju') })
    const offer = await sendOffer(await apiAs(users.ivan), job.id, 30)
    expect((await ana.api.post(`/api/offers/${offer.id}/accept`)).ok()).toBeTruthy()
    expect((await ana.api.post(`/api/jobs/${job.id}/complete`)).ok()).toBeTruthy()
    const comment = unique('Uredno napravljeno')

    await login(page, users.ana)
    await page.goto(`/zahtjevi/${job.id}`)
    const box = page.getByRole('region', { name: 'Završen posao' })
    await expect(box.getByText('Slike završenog rada')).toHaveCount(0) // nudi se tek nakon ocjene
    await box.locator('.rate-stars label').nth(4).click()
    await expect(box).toContainText('Vide ih svi koji otvore profil majstora.')
    await box.getByLabel('Komentar (nije obavezno)').fill(comment)
    const photo = await drawPhoto(page)
    const picked = box.getByAltText(/^Odabrana fotografija/)
    await box.locator('input[type=file]').setInputFiles([1, 2, 3, 4].map(i => file(`${i}.jpg`, photo)))
    await expect(picked).toHaveCount(3)
    await expect(box.getByRole('alert')).toContainText('najviše 3 slike')
    await box.getByRole('button', { name: 'Ukloni fotografiju 3' }).click()
    await expect(picked).toHaveCount(2)
    await box.getByRole('button', { name: 'Pošalji recenziju' }).click()
    await expect(page.getByText('Hvala na recenziji.')).toBeVisible()

    await page.goto(`/majstori/${offer.contractorProfileId}`)
    const review = page.locator('.card', { hasText: comment }).last()
    await expect(review.locator('.photo img')).toHaveCount(2)
    await review.getByRole('button', { name: 'Povećaj: Slika završenog rada 1' }).click()
    await expect(page.getByRole('dialog', { name: 'Slika završenog rada' }).locator('img')).toBeVisible()

    const { reviews } = await (await ana.api.get(`/api/contractors/${offer.contractorProfileId}`)).json() as { reviews: { comment: string; photoIds: number[] }[] }
    const url = `/api/reviews/photos/${reviews.find(r => r.comment === comment)!.photoIds[0]}`
    expect((await page.request.get(url)).status()).toBe(200) // javno kao i profil
    const admin = await openAs(browser, users.admin)
    await admin.page.goto('/admin/recenzije')
    const row = admin.page.locator('article', { hasText: comment })
    await expect(row.locator('.photo img')).toHaveCount(2)
    await row.getByRole('button', { name: 'Sakrij recenziju' }).click()
    await row.getByLabel('Razlog skrivanja').fill('Osobni podaci na slici')
    await row.getByRole('button', { name: 'Sakrij', exact: true }).click()
    await expect(row).toContainText('Skrivena: Osobni podaci na slici')
    expect((await page.request.get(url)).status()).toBe(404)
    await admin.context.close()
  })
})

test.describe('Z6 Pretraga izvođača prema dostupnosti i provjerenosti', () => {
  test('PT-10 klijent filtrira majstore po danu, hitnosti i provjeri', async ({ page }) => {
    await login(page, users.ana)
    await page.goto('/majstori')
    const card = (name: string) => page.locator('a.card', { hasText: name })
    await expect(card('Ivan Babić')).toBeVisible()

    // Marko radi radnim danom i subotom, Ivan radnim danom, Tomislav od petka do nedjelje
    await page.getByLabel('Dostupan na dan').fill(nextMonday())
    await expect(card('Marko Kovač')).toBeVisible()
    await expect(card('Ivan Babić')).toBeVisible()
    await expect(card('Tomislav Perić')).toHaveCount(0)
    await page.getByLabel('Dostupan na dan').fill('')

    await page.getByRole('button', { name: 'Prima hitne intervencije' }).click()
    await expect(card('Marko Kovač')).toBeVisible()
    await expect(card('Ivan Babić')).toHaveCount(0)
    await page.getByRole('button', { name: 'Prima hitne intervencije' }).click()

    await page.getByRole('button', { name: 'Samo provjereni' }).click()
    await expect(card('Marko Kovač')).toBeVisible()
    await expect(card('Ivan Babić')).toHaveCount(0)
  })

  test('PT-27 klijent traži majstora po imenu', async ({ page }) => {
    await login(page, users.petra)
    await page.getByRole('link', { name: 'Majstori' }).click()
    const cards = page.locator('a.card')
    await page.getByLabel('Ime majstora').fill('kovac marko') // bez kvačica i obrnutim redom
    await expect(cards).toHaveCount(1)
    await expect(cards).toContainText('Marko Kovač')

    await cards.click()
    await expect(page).toHaveURL(/\/majstori\/\d+$/)
    await page.goBack()
    await expect(page.getByLabel('Ime majstora')).toHaveValue('kovac marko')
    await expect(cards).toHaveCount(1)

    // Hrvoje radi u Zagrebu, a klijent je odabrao Split
    await page.getByLabel('Ime majstora').fill('Hrvoje')
    await expect(page.getByText('Nema majstora s imenom „Hrvoje” u Splitu za odabrane filtre.')).toBeVisible()
    await page.getByLabel('Grad').selectOption('Zagreb')
    await expect(cards).toContainText('Hrvoje Novak')
    await page.getByLabel('Ime majstora').fill('')
    await expect(cards.nth(1)).toBeVisible()
  })

  test('PT-24 klijent bira grad i vidi njegove majstore, a administrator sve', async ({ page, browser }) => {
    const card = (p: typeof page, name: string) => p.locator('a.card', { hasText: name })
    await login(page, await apiRegister('Client'), PASSWORD, 'Zagreb')
    await page.goto('/majstori') // odabir ostaje i nakon ponovnog učitavanja
    await expect(page.getByRole('heading', { name: 'Majstori u Zagrebu' })).toBeVisible()
    await expect(card(page, 'Hrvoje Novak')).toBeVisible()
    await expect(card(page, 'Marko Kovač')).toHaveCount(0)

    await page.getByLabel('Grad').selectOption('Split')
    await expect(card(page, 'Marko Kovač')).toBeVisible()
    await expect(card(page, 'Hrvoje Novak')).toHaveCount(0)
    await page.goto('/zahtjevi/novi')
    await page.getByRole('button', { name: 'Stolar', exact: true }).click()
    await page.getByLabel('Naslov').fill('Vrata')
    await page.getByLabel('Opis problema').fill('Zapinju o pod.')
    await page.getByRole('button', { name: 'Dalje' }).click()
    await expect(page.getByLabel('Lokacija')).toHaveValue('Split')

    const admin = await openAs(browser, users.admin)
    await admin.page.goto('/majstori')
    await expect(card(admin.page, 'Marko Kovač')).toBeVisible()
    await expect(card(admin.page, 'Hrvoje Novak')).toBeVisible()
    await admin.page.getByLabel('Grad').selectOption('Zagreb')
    await expect(card(admin.page, 'Marko Kovač')).toHaveCount(0)
    await expect(card(admin.page, 'Hrvoje Novak')).toBeVisible()
    await admin.context.close()
  })

  test('PT-11 administrator provjerava novog majstora', async ({ page, browser }) => {
    const email = await apiRegister('Contractor')
    const business = unique('Obrt za popravke')
    await login(page, email)
    await page.goto('/moj-profil')
    await page.getByLabel('Naziv obrta ili tvrtke').fill(business)
    await page.getByLabel('OIB').fill(testOib())
    await page.getByRole('button', { name: 'Zatraži provjeru' }).click()
    await expect(page.getByText('Zahtjev čeka obradu')).toBeVisible()

    const admin = await openAs(browser, users.admin)
    await admin.page.goto('/admin/provjere')
    await admin.page.locator('.card', { hasText: business }).getByRole('button', { name: 'Odobri' }).click()
    await expect(admin.page.getByText('je sada provjeren majstor.')).toBeVisible()

    await page.reload()
    await expect(page.locator('#provjera').getByText('Profil je provjeren')).toBeVisible()

    const card = admin.page.locator('.card', { hasText: business })
    await admin.page.getByRole('button', { name: 'Odobreni' }).click()
    await card.getByRole('button', { name: 'Ukloni oznaku' }).click()
    await expect(admin.page.getByText('Oznaka provjere je uklonjena')).toBeVisible()
    await expect(page.getByText('Administrator je uklonio oznaku', { exact: false })).toBeVisible() // obavijest uživo
    await expect(card).toHaveCount(0)
    await admin.page.getByRole('button', { name: 'Ukinuti' }).click()
    await expect(card).toBeVisible()
    await admin.context.close()
    await page.reload()
    await expect(page.getByText('Administrator je ukinuo oznaku provjere.', { exact: false })).toBeVisible()
  })
})

test.describe('Z7 Sigurnost', () => {
  test('PT-12 sesija je zaštićena: HTTPS, HttpOnly kolačić, bez tokena u pregledniku', async ({ page, context, baseURL }) => {
    await login(page, users.ana)
    if (baseURL?.startsWith('https')) expect(page.url()).toMatch(/^https:/)

    const cookie = (await context.cookies()).find(c => c.name === 'erez_refresh')
    expect(cookie, 'refresh kolačić postoji').toBeTruthy()
    expect(cookie!.httpOnly).toBe(true)
    expect(cookie!.sameSite).toBe('Strict')
    if (baseURL?.startsWith('https')) expect(cookie!.secure).toBe(true)

    const visibleToScript = await page.evaluate(() => ({ cookies: document.cookie, storage: JSON.stringify(localStorage) + JSON.stringify(sessionStorage) }))
    expect(visibleToScript.cookies).not.toContain('erez_refresh')
    expect(visibleToScript.storage).not.toMatch(/eyJ[\w-]+\.[\w-]+/) // nema JWT-a u pohrani preglednika

    // sesija preživi osvježavanje stranice (obnova preko kolačića)
    await page.reload()
    await expect(page.getByRole('heading', { name: 'Moji zahtjevi' })).toBeVisible()
  })

  test('PT-13 zaštićene stranice i API traže prijavu i odgovarajuću ulogu', async ({ page, request }) => {
    await page.goto('/zahtjevi')
    await expect(page).toHaveURL(/\/prijava$/)

    expect((await request.get('/api/jobs/mine')).status()).toBe(401)

    await login(page, users.ana)
    await page.goto('/poslovi') // stranica za majstore
    await expect(page).not.toHaveURL(/\/poslovi$/)
    await page.goto('/admin/provjere')
    await expect(page).not.toHaveURL(/\/admin/)
  })

  test('PT-18 tuđi zahtjev i ponude nisu dostupni drugom klijentu ni konkurenciji', async ({ page }) => {
    const job = await createJob(await apiAs(users.ana), { title: unique('Privatni zahtjev') })
    await sendOffer(await apiAs(users.ivan), job.id, 77, 'Napomena za klijenta.')

    await login(page, users.petra)
    await page.goto(`/zahtjevi/${job.id}`)
    await expect(page.getByText('Nemate pristup ovom zahtjevu.')).toBeVisible()
    await expect(page.getByText('77 €')).toHaveCount(0)

    const marko = await apiAs(users.marko)
    const offers = await marko.api.get(`/api/jobs/${job.id}/offers`)
    expect(offers.status()).toBe(200)
    expect(await offers.json()).toEqual([])
  })

  test('PT-19 pogreška poslužitelja ne prikazuje se kao prazan popis', async ({ page }) => {
    await login(page, users.ivan)
    await page.route('**/api/jobs?*', r => r.fulfill({ status: 500, body: '' }))
    await page.goto('/poslovi')
    await expect(page.getByText('Došlo je do pogreške.')).toBeVisible()
    await expect(page.getByText('Trenutačno nema poslova')).toHaveCount(0)
  })

  test('PT-34 klijent briše račun i može se ponovno registrirati', async ({ page, request }) => {
    const email = await apiRegister('Client')
    const client = await apiAs(email)
    await createJob(client, { title: unique('Za brisanje') })
    await login(page, email)
    await page.goto('/postavke')
    await page.getByRole('button', { name: 'Izbriši račun' }).click()
    const dialog = page.getByRole('dialog')
    await expect(dialog.getByRole('heading', { name: 'Jeste li sigurni?' })).toBeVisible()
    await dialog.getByRole('button', { name: 'Odustani' }).click()
    await expect(dialog).toBeHidden()

    await page.getByRole('button', { name: 'Izbriši račun' }).click()
    await dialog.getByRole('button', { name: 'Da, izbriši' }).click()
    await expect(dialog.getByRole('heading', { name: 'Račun je izbrisan' })).toBeVisible()
    await dialog.getByRole('button', { name: 'U redu' }).click()
    await expect(page).toHaveURL(/\/prijava/)
    expect((await page.context().cookies()).filter(c => c.name === 'erez_refresh')).toHaveLength(0)
    expect(await page.evaluate(() => localStorage.length + sessionStorage.length)).toBe(0)

    const data = { email, password: PASSWORD, firstName: 'Test', lastName: 'Klijent', city: 'Split', phone: null, role: 'Client' }
    expect((await request.post('/api/auth/login', { data: { email, password: PASSWORD } })).status()).toBe(401)
    expect((await request.post('/api/auth/register', { data })).ok()).toBeTruthy()
    const again = await apiAs(email)
    expect(await (await again.api.get('/api/jobs/mine')).json()).toHaveLength(0)
  })

  test('PT-14 pogrešne lozinke ne zaključavaju račun', async ({ page }) => {
    const email = await apiRegister('Client')
    await page.goto('/prijava')
    await page.getByLabel('E-mail').fill(email)
    for (let i = 0; i < 12; i++) {
      await page.getByLabel('Lozinka').fill(`kriva-${i}`)
      const answer = page.waitForResponse('**/api/auth/login')
      await page.getByRole('button', { name: 'Prijavi se', exact: true }).click()
      expect((await answer).status()).toBe(401)
    }
    await expect(page.getByText('Neispravan e-mail ili lozinka.')).toBeVisible()
    await login(page, email)
  })
})

test.describe('Dodatno: administracija', () => {
  test('PT-16 administrator vidi statistiku za odabrano razdoblje', async ({ page }) => {
    const tile = (label: string) => page.locator('.stat', { hasText: label }).locator('b')
    await login(page, users.admin)
    await page.getByRole('link', { name: 'Statistika' }).click()
    await expect(page.getByRole('img', { name: /Broj zahtjeva po danima/ })).toBeVisible()
    const month = Number(await tile('Objavljeni zahtjevi').innerText())

    await page.getByRole('button', { name: '7 dana', exact: true }).click()
    await expect(page.getByRole('button', { name: '7 dana', exact: true })).toHaveAttribute('aria-pressed', 'true')
    await expect(tile('Objavljeni zahtjevi')).not.toHaveText(String(month)) // demo podaci imaju i starije zahtjeve
    const jobs = Number(await tile('Objavljeni zahtjevi').innerText())
    const offers = Number(await tile('Poslane ponude').innerText())

    const job = await createJob(await apiAs(users.ana), { title: unique('Zahtjev za statistiku') })
    await sendOffer(await apiAs(users.ivan), job.id, 50)
    await page.reload()
    await page.getByRole('button', { name: '7 dana', exact: true }).click()
    await expect(tile('Objavljeni zahtjevi')).toHaveText(String(jobs + 1))
    await expect(tile('Poslane ponude')).toHaveText(String(offers + 1))

    await page.goto('/admin/statistika')
    await page.getByRole('button', { name: 'Odjava' }).click()
    await login(page, users.ana)
    await page.goto('/admin/statistika')
    await expect(page).not.toHaveURL(/\/admin/)
  })
})

test.describe('Dodatno: prekidi veze i istodobne radnje', () => {
  test('PT-53 upisano u jedan zahtjev ne prelazi na drugi otvoren iz obavijesti', async ({ page }) => {
    const ana = await apiAs(users.ana)
    const [first, second] = [await createJob(ana, { title: unique('Prvi zahtjev') }), await createJob(ana, { title: unique('Drugi zahtjev') })]
    await login(page, users.ana)
    await expect(page.locator('.userbox')).toHaveAttribute('data-live', 'true')
    await page.goto(`/zahtjevi/${second.id}`)
    await expect(page.getByRole('heading', { name: second.title })).toBeVisible()
    await page.getByRole('main').getByRole('link', { name: 'Moji zahtjevi' }).click()
    await page.getByLabel(`Uredi zahtjev ${first.title}`).click()
    await page.getByLabel('Naslov').fill('Izmijenjen naslov prvoga')
    await expect(page.locator('.userbox')).toHaveAttribute('data-live', 'true')
    await sendOffer(await apiAs(users.marko), second.id, 44)
    await page.locator('.toast', { hasText: second.title }).getByRole('link', { name: 'Otvori' }).click()
    await expect(page.getByRole('heading', { name: second.title })).toBeVisible()
    await expect(page.getByLabel('Naslov')).toHaveCount(0)
  })

  test('PT-54 prekid veze ne odjavljuje korisnika, a obavijesti uživo se vrate same', async ({ page, context }) => {
    let hubDown = true
    await context.route('**/hubs/**', r => hubDown ? r.abort() : r.continue())
    await login(page, users.petra)
    await expect(page.locator('.userbox')).toHaveAttribute('data-live', 'false')
    hubDown = false
    await expect(page.locator('.userbox')).toHaveAttribute('data-live', 'true', { timeout: 20_000 })

    let down = true
    await context.route('**/api/auth/refresh', r => down ? r.fulfill({ status: 502, body: '' }) : r.continue())
    await page.goto('/zahtjevi')
    await expect(page.getByRole('heading', { name: 'Nema veze s poslužiteljem' })).toBeVisible()
    await expect(page).toHaveURL(/\/zahtjevi$/)
    down = false
    await expect(page.getByRole('heading', { name: 'Moji zahtjevi' })).toBeVisible({ timeout: 10_000 })
  })

  test('PT-55 prijava drugog računa u drugoj kartici vidi se i u prvoj', async ({ context }) => {
    const page = await context.newPage()
    await page.clock.install()
    await login(page, users.ana)
    await expect(page.locator('.username')).toHaveText('Ana Horvat')
    const other = await context.newPage()
    await other.goto('/')
    await other.getByRole('button', { name: 'Odjava' }).click()
    await login(other, users.ivan)
    await page.clock.fastForward('16:00') // pristupni token je istekao
    await page.getByRole('link', { name: 'Majstori' }).first().click()
    await expect(page.locator('.username')).toHaveText('Ivan Babić')
    await expect(page.getByRole('link', { name: 'Poslovi' }).first()).toBeVisible()
  })

  test('PT-56 dvostruki Enter šalje jednu poruku, a poruka o ponudi stoji uz posao', async ({ page, browser }) => {
    const ana = await apiAs(users.ana)
    const marko = await apiAs(users.marko)
    const jobs = [await createJob(ana, { title: unique('Posao jedan') }), await createJob(ana, { title: unique('Posao dva') })]
    const agreed = await createJob(ana, { title: unique('Dogovoren posao') })
    await agree(ana, marko, agreed.id)
    await login(page, users.ana)
    await page.goto(`/poruke/${agreed.id}/${marko.id}`)
    await page.route('**/messages', async r => { if (r.request().method() === 'POST') await new Promise(done => setTimeout(done, 400)); await r.continue() })
    const field = page.getByLabel('Poruka', { exact: true })
    await field.fill('Dobar dan')
    await field.press('Enter')
    await field.press('Enter')
    await field.pressSequentially('Još nešto')
    await expect(page.locator('.bubble.mine')).toHaveCount(1)
    await expect(field).toHaveValue('Još nešto')

    const { context, page: contractor } = await openAs(browser, users.tomislav)
    await contractor.goto('/poslovi')
    const row = (title: string) => contractor.locator('.job-row', { hasText: title })
    await row(jobs[1].title).click()
    await contractor.getByLabel('Cijena (€)').fill('77')
    await row(jobs[0].title).click()
    await expect(pane(contractor).getByRole('heading', { name: jobs[0].title })).toBeVisible()
    await expect(contractor.getByLabel('Cijena (€)')).toHaveValue('')
    await contractor.getByLabel('Cijena (€)').fill('55')
    await contractor.getByLabel('Kada možete doći').fill(`${nextMonday()}T10:00`)
    await pane(contractor).getByRole('button', { name: 'Pošalji ponudu' }).click()
    await expect(pane(contractor).getByText('Ponuda od 55 € je poslana.')).toBeInViewport()
    await expect(row(jobs[1].title)).not.toContainText('ponuda poslana')
    await context.close()
  })

  test('PT-57 otkazan izravni zahtjev odmah nestaje majstoru s popisa', async ({ page }) => {
    const ana = await apiAs(users.ana)
    const marko = await apiAs(users.marko)
    const profile = await (await marko.api.get('/api/contractors/me')).json()
    const title = unique('Samo za vas')
    const res = await ana.api.post('/api/jobs', { data: { serviceCategoryId: profile.services[0].categoryId, title, description: 'Opis', city: 'Split', urgency: 'ThisWeek', contractorProfileId: profile.id } })
    await login(page, users.marko)
    await page.locator('.job-row', { hasText: title }).click()
    await expect(page.getByRole('heading', { name: title })).toBeVisible()
    await expect(page.locator('.userbox')).toHaveAttribute('data-live', 'true')
    await ana.api.post(`/api/jobs/${(await res.json()).id}/cancel`, { data: {} })
    await expect(page.getByRole('heading', { name: title })).toHaveCount(0)
    await expect(page.locator('.job-row', { hasText: title })).toHaveCount(0)
    await expect(page.getByText('Ovaj zahtjev više nije otvoren.')).toBeVisible()
    await expect(page.locator('.toast', { hasText: title })).toBeVisible()
  })

  test('PT-58 majstor vidi sve fotografije posla, a novi posao ne prekida upisivanje ponude', async ({ page }) => {
    const ana = await apiAs(users.ana)
    const title = unique('Posao s fotografijama')
    const job = await createJob(ana, { title })
    await login(page, users.ivan)
    const photo = await drawPhoto(page)
    for (let i = 0; i < 3; i++)
      expect((await ana.api.post(`/api/jobs/${job.id}/photos`, { multipart: { file: { name: 'kvar.jpg', mimeType: 'image/jpeg', buffer: photo } } })).ok()).toBeTruthy()
    await page.goto('/poslovi')
    await searchJobs(page, title)
    const row = page.locator('.job-row', { hasText: title })
    await expect(row.getByLabel('Broj fotografija: 3')).toBeVisible()
    await pane(page).getByRole('button', { name: 'Prikaži: Fotografija kvara 2' }).click()
    await expect(pane(page).getByRole('button', { name: 'Povećaj: Fotografija kvara 2' })).toBeVisible()
    await expect(pane(page).getByRole('button', { name: /^Prikaži/ })).toHaveCount(2)

    // noviji posao dolazi na vrh, a otvoreni s upisanom cijenom ostaje
    await pane(page).getByLabel('Cijena (€)').fill('65')
    await expect(page.locator('.userbox')).toHaveAttribute('data-live', 'true')
    await createJob(ana, { title: `${title} noviji` })
    await expect(page.locator('.job-row')).toHaveCount(2, { timeout: 15_000 })
    await expect(page.locator('.job-row').first()).toContainText('noviji')
    await expect(pane(page).getByRole('heading', { name: title, exact: true })).toBeVisible()
    await expect(pane(page).getByLabel('Cijena (€)')).toHaveValue('65')

    // pomiče se samo stranica, a ne popis i posao zasebno
    expect(await page.evaluate(() => [...document.querySelectorAll('.jobs, .jobs-list, .jobs-pane')].filter(e => ['auto', 'scroll'].includes(getComputedStyle(e).overflowY)).length)).toBe(0)

    // na uskom zaslonu posao zamjenjuje popis
    await page.setViewportSize({ width: 375, height: 740 })
    await expect(pane(page)).toBeHidden()
    await row.last().click()
    await expect(pane(page).getByRole('heading', { name: title, exact: true })).toBeVisible()
    await expect(row.first()).toBeHidden()
    expect(await page.evaluate(() => document.documentElement.scrollWidth - window.innerWidth)).toBeLessThanOrEqual(0)
    await page.getByRole('link', { name: 'Svi poslovi' }).click()
    await expect(row).toHaveCount(2)
    await expect(row.first()).toBeVisible()
  })

  test('PT-59 završen zahtjev podsjeća klijenta da ocijeni majstora', async ({ page }) => {
    const ana = await apiAs(users.ana)
    const job = await createJob(ana, { title: unique('Čeka ocjenu') })
    const offer = await sendOffer(await apiAs(users.ivan), job.id, 45)
    expect((await ana.api.post(`/api/offers/${offer.id}/accept`)).ok()).toBeTruthy()
    expect((await ana.api.post(`/api/jobs/${job.id}/complete`)).ok()).toBeTruthy()
    const cancelled = await createJob(ana, { title: unique('Otkazan') })
    expect((await ana.api.post(`/api/jobs/${cancelled.id}/cancel`, { data: {} })).ok()).toBeTruthy()

    await login(page, users.ana)
    const finished = page.getByRole('button', { name: /^Završeni \(\d+\)/ })
    await expect(finished.getByLabel('čeka ocjenu')).toBeVisible() // vidi se i dok je otvorena kartica „Aktivni”
    await finished.click()
    const card = page.locator('.card', { hasText: job.title })
    await expect(page.locator('.card', { hasText: cancelled.title }).getByRole('link', { name: 'Pogledaj' })).toBeVisible()
    await card.getByRole('link', { name: 'Ocijenite majstora' }).click()
    await page.getByRole('radio', { name: '5 od 5' }).check()
    await page.getByRole('button', { name: 'Pošalji recenziju' }).click()
    await expect(page.getByText('Hvala na recenziji.')).toBeVisible()

    await page.getByRole('link', { name: 'Moji zahtjevi' }).first().click()
    await finished.click()
    await expect(card).toContainText('Završen, ocijenjen')
    await expect(card.getByRole('link', { name: 'Ocijenite majstora' })).toHaveCount(0)
  })

  test('PT-60 obavijest otvara baš taj posao ili razgovor, a u otvorenom razgovoru se ne pojavljuje', async ({ page }) => {
    const ana = await apiAs(users.ana)
    const ivan = await apiAs(users.ivan)
    const first = await createJob(ana, { title: unique('Prvi razgovor') })
    await login(page, users.ivan)
    await page.goto('/moje-ponude')
    await expect(page.locator('.userbox')).toHaveAttribute('data-live', 'true')

    const job = await createJob(ana, { title: unique('Iz obavijesti') })
    await createJob(ana, { title: unique('Noviji od njega') })
    await page.locator('.toast', { hasText: job.title }).getByRole('link', { name: 'Otvori' }).click()
    await expect(pane(page).getByRole('heading', { name: job.title })).toBeVisible()

    const write = async (jobId: number, content: string) =>
      expect((await ana.api.post(`/api/jobs/${jobId}/messages`, { data: { recipientId: ivan.id, content } })).ok()).toBeTruthy()
    for (const id of [first.id, job.id]) await agree(ana, ivan, id)
    const [one, two, three] = ['Prva', 'Druga', 'Treća'].map(unique)
    await write(first.id, one)
    await page.locator('.toast', { hasText: one }).getByRole('link', { name: 'Otvori' }).click()
    await expect(page.locator('.bubble', { hasText: one })).toBeVisible()
    await write(first.id, two)
    await write(job.id, three) // drugi razgovor se i dalje javlja
    await expect(page.locator('.toast', { hasText: three })).toBeVisible()
    await expect(page.locator('.bubble', { hasText: two })).toBeVisible()
    await expect(page.locator('.toast', { hasText: two })).toHaveCount(0)
  })
})

test.describe('Brzina', () => {
  test('PT-63 poruka se vidi odmah, a neuspjela se vraća u polje', async ({ page }) => {
    const ana = await apiAs(users.ana)
    const ivan = await apiAs(users.ivan)
    const job = await createJob(ana, { title: unique('Brza poruka') })
    await agree(ana, ivan, job.id)
    await login(page, users.ana)
    await page.goto(`/poruke/${job.id}/${ivan.id}`)
    const field = page.getByLabel('Poruka', { exact: true })
    const mine = page.locator('.bubble.mine')

    let answer = () => {}
    const held = new Promise<void>(done => { answer = done })
    await page.route('**/messages', async r => { if (r.request().method() === 'POST') await held; await r.continue() })
    await field.fill('Prva')
    await field.press('Enter')
    await field.fill('Druga')
    await field.press('Enter')
    await expect(mine).toHaveCount(2) // poslužitelj još nije odgovorio
    await expect(mine.first()).toContainText('Šalje se…')
    answer()
    await expect(page.locator('.bubble', { hasText: 'Šalje se…' })).toHaveCount(0)
    await expect(mine.last().locator('time')).toHaveText(/^\d\d:\d\d$/)
    await expect(mine).toHaveCount(2)
    await expect(mine.first()).toContainText('Prva')

    await page.unroute('**/messages')
    await page.route('**/messages', r => r.request().method() === 'POST' ? r.fulfill({ status: 500, body: '' }) : r.continue())
    await field.fill('Neuspjela')
    await field.press('Enter')
    await expect(page.locator('.chat .error')).toBeVisible()
    await expect(field).toHaveValue('Neuspjela')
    await expect(mine).toHaveCount(2)
  })

  test('PT-64 zadnji popis vidi se odmah pri otvaranju, a odjava ga briše', async ({ page }) => {
    const email = await apiRegister('Client', 'Split')
    const title = unique('Zapamćen zahtjev')
    await createJob(await apiAs(email), { title })
    await login(page, email)
    await page.goto('/zahtjevi')
    await expect(page.getByText(title)).toBeVisible()
    const stored = () => page.evaluate(() => localStorage.getItem('erez.zadnje'))
    await expect.poll(stored).toContain(title)

    let answer = () => {}
    const held = new Promise<void>(done => { answer = done })
    await page.route('**/api/auth/refresh', async r => { await held; await r.continue() })
    await page.reload()
    await expect(page.getByText(title)).toBeVisible() // prijava se još provjerava
    answer()
    await expect(page.locator('.userbox')).toHaveAttribute('data-live', 'true')

    await page.getByRole('button', { name: 'Odjava' }).click()
    await expect(page).toHaveURL(/\/prijava/)
    await page.waitForTimeout(1500) // ni odgođeno spremanje ne smije vratiti zapis
    expect(await stored()).toBeNull()

    // drugi račun u istom pregledniku ne vidi tuđe popise, ni kad je zapis ostao a kolačić pripada drugome
    await login(page, email)
    await page.goto('/zahtjevi')
    await expect.poll(stored).toContain(title)
    const left = await stored()
    await page.getByRole('button', { name: 'Odjava' }).click()
    await login(page, await apiRegister('Client', 'Split'))
    await expect(page.locator('.userbox')).toHaveAttribute('data-live', 'true')
    await page.evaluate(value => localStorage.setItem('erez.zadnje', value!), left)
    await page.goto('/zahtjevi')
    await expect(page.getByRole('button', { name: 'Aktivni (0)' })).toBeVisible()
    await expect(page.getByText(title)).toHaveCount(0)
    expect(await stored()).not.toContain(title)
  })

  test('PT-65 popis učitava male slike, a aplikacija se šalje sažeta i po stranicama', async ({ page }) => {
    const ana = await apiAs(users.ana)
    const title = unique('Mala slika')
    const job = await createJob(ana, { title })
    const files: { url: string; encoding?: string }[] = []
    page.on('response', r => files.push({ url: r.url(), encoding: r.headers()['content-encoding'] }))
    await page.goto('/prijava')
    await expect(page.getByLabel('E-mail')).toBeVisible()
    const scripts = files.filter(f => /\/assets\/index.*\.js$/.test(f.url))
    expect(scripts.length).toBe(1)
    expect(scripts[0].encoding).toBe('gzip')
    expect(files.some(f => f.url.includes('BrowseJobsPage'))).toBe(false)
    expect((await page.request.get('/assets/nema.js')).status()).toBe(404)

    await login(page, users.ivan)
    const photo = await drawPhoto(page)
    const { id } = await (await ana.api.post(`/api/jobs/${job.id}/photos`, { multipart: { file: { name: 'kvar.jpg', mimeType: 'image/jpeg', buffer: photo } } })).json()
    await page.goto('/poslovi')
    await searchJobs(page, title)
    const thumb = page.locator('.job-row', { hasText: title }).locator('.job-thumb img')
    await expect(thumb).toBeVisible()
    await expect.poll(() => thumb.evaluate((img: HTMLImageElement) => Math.min(img.naturalWidth, img.naturalHeight))).toBe(360)
    expect(files.some(f => f.url.endsWith(`/api/photos/${id}/small`))).toBe(true)
    const [small, full] = await Promise.all(['/small', ''].map(async size => (await (await ana.api.get(`/api/photos/${id}${size}`)).body()).length))
    expect(small).toBeLessThan(full / 3)
  })
})
