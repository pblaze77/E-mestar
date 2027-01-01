import { useEffect, useRef, useState, type ReactNode } from 'react'
import { Alert, FlatList, Pressable, ScrollView, Text, View } from 'react-native'
import { useSafeAreaInsets } from 'react-native-safe-area-context'
import { usePreventRemove } from '@react-navigation/native'
import type { NativeStackScreenProps } from '@react-navigation/native-stack'
import { useQuery, useQueryClient } from '@tanstack/react-query'
import {
  api, eur, offersText, OTHER_MAX, OTHER_SERVICE, paymentText, post, ratingText, statusLabel, timeAgo, urgencyLabel,
  type Category, type ContractorProfile, type Job, type Offer, type Urgency,
} from '../api'
import { useAuth } from '../auth'
import { cities, type City } from '../city'
import { EditJobBox } from '../EditJobBox'
import { successHaptic } from '../haptics'
import { Icon, ServiceIcon, serviceStyle } from '../icons'
import { useRootNavigation, type RootStackParamList } from '../navigation'
import { Picker } from '../Picker'
import { deletePhoto, LocalPhotos, MAX_PHOTOS, PhotoButtons, PhotoStrip, uploadPhoto } from '../photos'
import {
  Avatar, Button, Card, colors, Empty, EmptyScreen, Field, Loading, Meta, Notice, positionLabel, pricePosition,
  PriceRangeBox, s, Skeleton, Segments, Tag, usePriceRange,
} from '../ui'
import { RateBox } from '../RateBox'
import { ReplyText } from '../ReviewReply'
import { visitText } from '../visit'
import { AddressBox, LinkButton, VisitBox } from '../VisitBox'
import { usePullToRefresh } from '../refresh'

/** Termin na popisu zahtjeva; prijedlog koji čeka klijentov odgovor je istaknut. */
function VisitLine({ job: j }: { job: Job }) {
  if (j.proposedVisitAt && !j.visitProposedByClient) return <Text style={{ fontSize: 15, fontWeight: '600', color: colors.warn }}>Majstor predlaže novi termin</Text>
  return <Text style={s.body}>{j.visitAt ? `Dolazak: ${visitText(j.visitAt)}` : 'Termin još nije dogovoren'}</Text>
}

export function MyJobsScreen() {
  const nav = useRootNavigation()
  const [tab, setTab] = useState<'active' | 'done'>('active')
  const jobs = useQuery({ queryKey: ['jobs', 'mine'], queryFn: () => api<Job[]>('/jobs/mine') })
  const pull = usePullToRefresh<FlatList<Job>>(() => jobs.refetch())
  const all = jobs.data ?? []
  const active = all.filter(j => j.status === 'Open' || j.status === 'InProgress')
  const done = all.filter(j => j.status === 'Completed' || j.status === 'Cancelled')

  return (
    <FlatList
      style={s.screen}
      contentContainerStyle={s.content}
      data={tab === 'active' ? active : done}
      keyExtractor={j => String(j.id)}
      {...pull}
      ListHeaderComponent={
        <View style={{ gap: 12 }}>
          <Segments value={tab} onChange={setTab} items={[['active', jobs.data ? `Aktivni (${active.length})` : 'Aktivni'], ['done', jobs.data ? `Završeni (${done.length})` : 'Završeni', done.some(j => j.canReview) ? 'čeka ocjenu' : undefined]]} />
          {jobs.error ? <Notice text={(jobs.error as Error).message} /> : null}
          {jobs.isLoading ? <Skeleton kind="cards" /> : null}
        </View>
      }
      ListEmptyComponent={jobs.data ? tab === 'active'
        ? <EmptyScreen scene="tap" title="Nemate aktivnih zahtjeva" text="Opišite što treba popraviti, a majstori će vam poslati ponude." action="Objavi zahtjev" onPress={() => nav.navigate('Tabs', { screen: 'NewJob' })} />
        : <EmptyScreen scene="door" title="Još nema završenih zahtjeva" text="Ovdje će biti završeni i otkazani zahtjevi." /> : undefined}
      renderItem={({ item: j }) => (
        <View>
        <Pressable onPress={() => nav.navigate('JobOffers', { jobId: j.id, title: j.title })}>
          <Card>
            <View style={{ flexDirection: 'row', gap: 12, alignItems: 'center', paddingRight: j.status === 'Open' ? 34 : 0 }}>
              <ServiceIcon name={j.serviceCategory} size={50} />
              <View style={{ flex: 1, gap: 2 }}>
                <Text style={s.h3}>{j.title}</Text>
                <Meta>{j.city}, {urgencyLabel[j.urgency].toLowerCase()}</Meta>
                <Meta>{paymentText(j.paymentMethod)}</Meta>
              </View>
            </View>
            {j.status === 'InProgress' ? <VisitLine job={j} /> : null}
            {j.status === 'Open' && j.offerCount > 0 ? (
              <View style={[s.row, { backgroundColor: colors.okSoft, borderRadius: 12, paddingHorizontal: 14, height: 50 }]}>
                <Text style={{ fontSize: 18, fontWeight: '800', color: colors.ok }}>{offersText(j.offerCount)}</Text>
                <Text style={{ fontSize: 15, fontWeight: '600', color: colors.ok }}>{j.offerCount === 1 ? 'Pogledaj' : 'Usporedi'}</Text>
              </View>
            ) : j.canReview ? (
              <View style={[s.row, { backgroundColor: colors.accentSoft, borderRadius: 12, paddingHorizontal: 14, height: 50 }]}>
                <View style={{ flexDirection: 'row', alignItems: 'center', gap: 9 }}>
                  <Icon name="star" color={colors.accent} size={21} />
                  <Text style={{ fontSize: 16, fontWeight: '700', color: colors.accent }}>Ocijenite majstora</Text>
                </View>
                <Icon name="next" color={colors.accent} size={20} width={2.2} />
              </View>
            ) : null}
            {j.status === 'Open' && j.offerCount > 0 ? null : (
              <View style={s.row}>{j.status === 'Open' && j.directDeclined
                ? <Text style={{ fontSize: 15, fontWeight: '600', color: colors.warn }}>Majstor ga ne može preuzeti</Text>
                : <Meta>{j.status !== 'Open' ? `${statusLabel[j.status]}${j.hasReview ? ', ocijenjen' : ''}` : j.isDirect ? `Poslano samo: ${j.directContractorName}` : 'Čeka se prva ponuda'}</Meta>}<Meta>{timeAgo(j.createdAt)}</Meta></View>
            )}
          </Card>
        </Pressable>
        {j.status === 'Open' ? (
          <Pressable accessibilityRole="button" accessibilityLabel={`Uredi zahtjev ${j.title}`} onPress={() => nav.navigate('JobOffers', { jobId: j.id, title: j.title, edit: true })}
            style={({ pressed }) => ({ position: 'absolute', top: 6, right: 6, width: 44, height: 44, borderRadius: 12, alignItems: 'center', justifyContent: 'center', backgroundColor: pressed ? colors.accentSoft : 'transparent' })}>
            <Icon name="pencil" color={colors.accent} size={21} />
          </Pressable>
        ) : null}
        </View>
      )}
    />
  )
}

/** Novi zahtjev za sve majstore ili, uz target, samo za jednoga. */
export function NewJobScreen({ target }: { target?: { profileId: number; name: string } }) {
  const insets = useSafeAreaInsets()
  const { city: home } = useAuth()
  const [otherCity, setOtherCity] = useState<City | null>(null) // vrijedi samo za ovaj zahtjev
  const city = otherCity ?? home
  const qc = useQueryClient()
  const nav = useRootNavigation()
  const categories = useQuery({ queryKey: ['categories'], queryFn: () => api<Category[]>('/categories') })
  const profile = useQuery({ queryKey: ['contractor', String(target?.profileId)], queryFn: () => api<ContractorProfile>(`/contractors/${target?.profileId}`), enabled: !!target })
  const offered = target ? profile.data?.services.map(x => x.categoryId) ?? [] : null
  const [picked, setCategoryId] = useState<number | null>(null)
  const categoryId = offered?.length === 1 ? offered[0] : picked
  const isOther = categoryId === OTHER_SERVICE
  const [typedOther, setOther] = useState<string | null>(null)
  const other = typedOther ?? profile.data?.services.find(x => x.categoryId === OTHER_SERVICE)?.otherService ?? ''
  const first = offered?.length === 1 && !isOther ? 1 : 0 // majstor nudi jednu uslugu, pa nema što birati
  const [reached, setStep] = useState(0)
  const step = Math.max(reached, first)
  const [created, setCreated] = useState<Job | null>(null)
  const [title, setTitle] = useState('')
  const [description, setDescription] = useState('')
  const [address, setAddress] = useState('')
  const [urgency, setUrgency] = useState<Urgency>('ThisWeek')
  const [photos, setPhotos] = useState<string[]>([])
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState('')
  const range = usePriceRange(categoryId ?? undefined, city ?? undefined)

  useEffect(() => { if (created) nav.replace('JobOffers', { jobId: created.id, title: created.title }) }, [created, nav])

  async function submit() {
    setError(''); setBusy(true)
    try {
      const job = await post<Job>('/jobs', { serviceCategoryId: categoryId, title, description, city, urgency, paymentMethod: 'Cash', address, contractorProfileId: target?.profileId ?? null, otherService: isOther ? other : null })
      // Zahtjev je već objavljen; ako slanje slike ne uspije, klijent je može dodati na stranici zahtjeva.
      let photoError = ''
      for (const uri of photos) {
        try { await uploadPhoto(job.id, uri) } catch (e) { photoError = (e as Error).message }
      }
      await qc.invalidateQueries({ queryKey: ['jobs'] })
      if (photoError) Alert.alert(target ? 'Zahtjev je poslan' : 'Zahtjev je objavljen', `Fotografija nije poslana: ${photoError}`)
      if (target) { setCreated(job); return }
      setTitle(''); setDescription(''); setAddress(''); setCategoryId(null); setPhotos([]); setOtherCity(null); setOther(null); setUrgency('ThisWeek')
      setStep(0)
      nav.navigate('JobOffers', { jobId: job.id, title: job.title })
    } catch (e) {
      setError((e as Error).message)
    } finally {
      setBusy(false)
    }
  }

  const service = categories.data?.find(c => c.id === categoryId)?.name ?? ''
  const shown = categories.data?.filter(c => !offered || offered.includes(c.id)) ?? []
  function back() {
    if (busy) return
    setError(''); setStep(step - 1)
  }
  // Zahtjev jednom majstoru je zaseban zaslon: povlačenje i tipka za natrag vraćaju korak, a upisano ostaje.
  usePreventRemove(!!target && step > first && !created, () => back())
  function next() {
    if (step === 0 && !other.trim()) { setError('Upišite koja vam usluga treba.'); return }
    if (step === 1 && (!title.trim() || !description.trim())) { setError('Upišite naslov i opis.'); return }
    if (step === 2 && !address.trim()) { setError('Upišite ulicu i kućni broj.'); return }
    setError(''); setStep(step + 1)
    movedAt.current = Date.now()
  }
  /** Drugi dodir dvostrukog dodira pao bi na gumb sljedećeg koraka i objavio zahtjev bez provjere. */
  const movedAt = useRef(0)
  function proceed() {
    if (Date.now() - movedAt.current < 600) return
    if (step < 3) next()
    else void submit()
  }
  const line = (label: string, value: string, to: number) => (
    <View style={[s.row, { paddingVertical: 10, borderTopWidth: 1, borderTopColor: colors.border }]}>
      <View style={{ flex: 1, gap: 1 }}><Meta>{label}</Meta><Text style={{ fontSize: 16, fontWeight: '600', color: colors.text }}>{value}</Text></View>
      {to ? <LinkButton title="Promijeni" onPress={() => setStep(to)} /> : null}
    </View>
  )
  return (
    <View style={s.screen}>
    <View style={{ flexDirection: 'row', alignItems: 'center', gap: 6, paddingHorizontal: 16, height: 40 }}>
      {step > first && !target ? <Pressable accessibilityRole="button" accessibilityLabel="Prethodni korak" onPress={back} style={{ width: 40, height: 40, marginLeft: -10, alignItems: 'center', justifyContent: 'center' }}><Icon name="back" color={colors.accent} size={24} width={2.4} /></Pressable> : null}
      <View accessible accessibilityLabel={`Korak ${step - first + 1} od ${4 - first}`} style={{ flex: 1, flexDirection: 'row', gap: 6 }}>{[0, 1, 2, 3].filter(i => i >= first).map(i => <View key={i} style={{ flex: 1, height: 5, borderRadius: 3, backgroundColor: i <= step ? colors.text : colors.borderStrong }} />)}</View>
    </View>
    {target ? <Meta style={{ paddingHorizontal: 16, paddingBottom: 6 }}>Zahtjev vidi samo {target.name}.</Meta> : null}
    <ScrollView key={step} style={{ flex: 1 }} contentContainerStyle={[s.content, { paddingTop: 8, gap: 14 }]} keyboardShouldPersistTaps="handled" automaticallyAdjustKeyboardInsets>
      <Text style={s.h1}>{['Što treba popraviti?', 'Opišite kvar', 'Gdje i kada?', target ? 'Provjerite prije slanja' : 'Provjerite prije objave'][step]}</Text>
      {step === 0 ? (
        <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 12 }}>
          {shown.map(c => {
            const [icon, bg, fg] = serviceStyle(c.name)
            return (
              <Pressable key={c.id} accessibilityRole="button" accessibilityState={{ selected: categoryId === c.id }} onPress={() => { setError(''); setCategoryId(c.id); if (c.id !== OTHER_SERVICE) setStep(1) }}
                style={({ pressed }) => ({ flexGrow: 1, flexBasis: '45%', height: 150, borderRadius: 18, padding: 14, justifyContent: 'space-between', borderWidth: 2, borderColor: categoryId === c.id ? colors.accent : bg, backgroundColor: bg, opacity: pressed ? 0.6 : 1 })}>
                <Icon name={icon} color={fg} size={46} width={1.7} />
                <Text numberOfLines={2} style={{ fontSize: 17, fontWeight: '700', color: fg }}>{c.name}</Text>
              </Pressable>
            )
          })}
        </View>
      ) : null}
      {step === 0 && isOther ? (
        <Field label="Koja usluga vam treba" value={other} onChangeText={setOther} maxLength={OTHER_MAX} autoFocus={!other} placeholder="npr. Bravar" returnKeyType="next" onSubmitEditing={next} />
      ) : null}
      {step === 1 ? (
        <>
          <Field label="Naslov" value={title} onChangeText={setTitle} maxLength={150} placeholder={example[service] ?? 'npr. Škripi kapija'} />
          <Field label="Opis" value={description} onChangeText={setDescription} maxLength={2000} multiline placeholder="Što se dogodilo, koliko je staro, ima li materijala" />
          <Text style={s.label}>Slike kvara (nije obavezno, najviše {MAX_PHOTOS})</Text>
          <LocalPhotos uris={photos} onRemove={uri => setPhotos(photos.filter(x => x !== uri))} />
          <PhotoButtons count={photos.length} onAdd={uris => setPhotos(list => [...list, ...uris].slice(0, MAX_PHOTOS))} />
          <Meta>{target ? 'Vidi ih samo majstor kojem šaljete zahtjev.' : 'Vide ih svi majstori dok je zahtjev otvoren.'} Pazite da se na slici ne vide osobni podaci.</Meta>
        </>
      ) : null}
      {step === 2 ? (
        <>
          <Text style={s.label}>Grad</Text>
          <Picker title="Grad" icon="pin" value={city ?? cities[0]} onChange={setOtherCity} items={cities.map(c => [c, c])} />
          <Field label="Ulica i kućni broj" value={address} onChangeText={setAddress} maxLength={200} autoComplete="street-address" textContentType="fullStreetAddress" placeholder="npr. Ulica slobode 5, 2. kat" />
          <Meta style={{ marginTop: -6 }}>Vidi je samo majstor čiju ponudu prihvatite. Ostali vide samo grad.</Meta>
          <Text style={s.label}>Kada vam odgovara</Text>
          <View style={{ gap: 8 }}>
            {(Object.keys(urgencyLabel) as Urgency[]).map(u => {
              const on = urgency === u
              return (
                <Pressable key={u} accessibilityRole="button" accessibilityState={{ selected: on }} onPress={() => setUrgency(u)}
                  style={{ flexDirection: 'row', alignItems: 'center', minHeight: 62, paddingHorizontal: 16, borderRadius: 14, borderWidth: 2, borderColor: on ? colors.accent : colors.border, backgroundColor: on ? colors.accentSoft : '#fff' }}>
                  <View style={{ flex: 1 }}><Text style={{ fontSize: 16, fontWeight: '700', color: on ? colors.accent : colors.text }}>{urgencyLabel[u]}</Text><Meta>{urgencyHint[u]}</Meta></View>
                  {on ? <Icon name="check" color={colors.accent} size={24} /> : null}
                </Pressable>
              )
            })}
          </View>
        </>
      ) : null}
      {step === 3 ? (
        <>
          <Card>
            <View style={{ flexDirection: 'row', gap: 12, alignItems: 'center' }}><ServiceIcon name={service} size={50} /><View style={{ flex: 1, gap: 2 }}><Text style={s.h3}>{title}</Text><Meta>{isOther ? `${service}: ${other.trim()}` : service}</Meta></View></View>
            <Text style={s.body}>{description}</Text>
            <LocalPhotos uris={photos} onRemove={uri => setPhotos(photos.filter(x => x !== uri))} />
            <LinkButton title="Uredi opis i slike" onPress={() => setStep(1)} />
            <View>
              {line('Adresa', `${address}, ${city}`, 2)}
              {line('Kada', urgencyLabel[urgency], 2)}
              {line('Plaćanje', 'Gotovinom, izravno majstoru', 0)}
            </View>
          </Card>
          <Card><PriceRangeBox range={range.isLoading ? undefined : range.data} /></Card>
        </>
      ) : null}
      {profile.error ? <Notice text="Majstor više nije dostupan." /> : null}
      {error ? <Notice text={error} /> : null}
    </ScrollView>
    {step || isOther ? <View style={{ padding: 12, paddingHorizontal: 16, paddingBottom: target ? Math.max(insets.bottom, 12) : 12, backgroundColor: '#fff', borderTopWidth: 1, borderTopColor: colors.border }}>
      <Button title={step < 3 ? 'Dalje' : busy ? 'Slanje…' : target ? 'Pošalji zahtjev' : 'Objavi zahtjev'} primary disabled={busy} onPress={proceed} />
    </View> : null}
    </View>
  )
}

/** Primjer naslova uz odabranu uslugu. */
const example: Record<string, string> = { 'Vodoinstalater': 'npr. Curi slavina u kuhinji', 'Električar': 'npr. Ne radi utičnica u sobi', 'Stolar': 'npr. Vrata zapinju o pod', 'Ličilac': 'npr. Bojenje dnevnog boravka', 'Montaža namještaja': 'npr. Sastavljanje ormara' }
const urgencyHint: Record<Urgency, string> = { Urgent: 'Treba što prije, npr. curi voda', ThisWeek: 'Može pričekati nekoliko dana', Flexible: 'Termin ćemo dogovoriti' }

/** Majstor koji je poslao ponudu i njezina cijena; dodir otvara njegov profil. */
function OfferHead({ o, children }: { o: Offer; children?: ReactNode }) {
  const nav = useRootNavigation()
  return (
    <Pressable style={{ flexDirection: 'row', gap: 12, alignItems: 'center' }} disabled={!o.contractorProfileId}
      onPress={() => o.contractorProfileId && nav.navigate('ContractorProfile', { profileId: o.contractorProfileId, name: o.contractorName })}>
      <Avatar name={o.contractorName} photoId={o.contractorPhotoId} />
      <View style={{ flex: 1 }}>
        <Text style={s.h3}>{o.contractorName}</Text>
        <Meta>{o.contractorRating ? `${ratingText(o.contractorRating)} (${o.contractorReviewCount})` : 'Novi majstor'}{o.contractorVerified ? ', provjeren' : ''}</Meta>
      </View>
      <View style={{ alignItems: 'flex-end', gap: 4 }}>
        <Text style={s.price}>{eur(o.price)}</Text>
        {children}
      </View>
    </Pressable>
  )
}

type OffersProps = NativeStackScreenProps<RootStackParamList, 'JobOffers'>

export function JobOffersScreen({ navigation, route }: OffersProps) {
  const { jobId } = route.params
  const qc = useQueryClient()
  const nav = useRootNavigation()
  const [msg, setMsg] = useState<{ ok: boolean; text: string } | null>(null)
  const [editing, setEditing] = useState(route.params.edit ?? false)
  const [cancelling, setCancelling] = useState(false)
  const [cancelReason, setCancelReason] = useState('')

  const job = useQuery({ queryKey: ['job', String(jobId)], queryFn: () => api<Job>(`/jobs/${jobId}`) })
  const offers = useQuery({ queryKey: ['offers', String(jobId)], queryFn: () => api<Offer[]>(`/jobs/${jobId}/offers`) })
  const pull = usePullToRefresh(() => Promise.all([job.refetch(), offers.refetch()]))
  const range = usePriceRange(job.data?.serviceCategoryId, job.data?.city, jobId)

  // Naslov zaslona prati uređeni zahtjev.
  const title = job.data?.title
  useEffect(() => { if (title) navigation.setOptions({ title }) }, [navigation, title])

  const inProgress = job.data?.status === 'InProgress'
  const completed = job.data?.status === 'Completed'
  const agreed = inProgress || completed ? offers.data?.find(o => o.status === 'Accepted') : undefined
  const sorted = (offers.data ?? []).filter(o => o !== agreed).sort((a, b) => a.price - b.price)

  const refresh = () => Promise.all([
    qc.invalidateQueries({ queryKey: ['job', String(jobId)] }),
    qc.invalidateQueries({ queryKey: ['offers', String(jobId)] }),
    qc.invalidateQueries({ queryKey: ['jobs'] }),
    qc.invalidateQueries({ queryKey: ['conversations'] }), // prihvaćanjem ponude počinje razgovor
  ])

  async function act(fn: () => Promise<unknown>, text: string) {
    setMsg(null)
    try {
      await fn()
      await refresh()
      setMsg({ ok: true, text })
    } catch (e) {
      setMsg({ ok: false, text: (e as Error).message })
      await refresh() // dio je možda spremljen (npr. prva od tri slike) ili se zahtjev u međuvremenu promijenio
    }
  }

  function accept(o: Offer) {
    const others = (offers.data ?? []).filter(x => x.status === 'Pending' && x.id !== o.id).length
    const visit = !o.visitAt ? '' : new Date(o.visitAt) > new Date() ? ` Dolazi ${visitText(o.visitAt)}.` : ' Ponuđeni termin je prošao, pa ćete novi dogovoriti nakon prihvaćanja.'
    Alert.alert('Prihvatiti ponudu?', `Majstor ${o.contractorName}, ${eur(o.price)}.${visit} ${others ? 'Ostale ponude bit će odbijene i to' : 'To'} se ne može poništiti.`, [
      { text: 'Odustani', style: 'cancel' },
      { text: 'Prihvati', onPress: () => { void act(async () => { await post(`/offers/${o.id}/accept`, { seenAt: o.changedAt ?? o.createdAt }); successHaptic() }, 'Ponuda je prihvaćena.').then(() => pull.ref.current?.scrollTo({ y: 0, animated: true })) } },
    ])
  }

  function publish() {
    const send = () => { void act(() => post(`/jobs/${jobId}/publish`), 'Zahtjev sada vide svi majstori.') }
    if (job.data?.directDeclined) send()
    else Alert.alert('Objaviti svima?', 'Zahtjev će vidjeti svi majstori.', [{ text: 'Odustani', style: 'cancel' }, { text: 'Objavi', onPress: send }])
  }

  function complete() {
    Alert.alert('Je li posao obavljen?', 'Nakon potvrde zahtjev se zatvara i možete ocijeniti majstora.', [
      { text: 'Odustani', style: 'cancel' },
      { text: 'Da, završen je', onPress: () => { void act(() => post(`/jobs/${jobId}/complete`), 'Posao je označen završenim.') } },
    ])
  }

  if (job.isLoading) return <Loading />
  if (!job.data) return <View style={s.content}><Notice text={(job.error as Error | null)?.message ?? 'Zahtjev nije pronađen.'} /></View>
  const j = job.data

  return (
    <ScrollView style={s.screen} contentContainerStyle={s.content} keyboardShouldPersistTaps="handled" automaticallyAdjustKeyboardInsets
      {...pull}>
      {msg && (inProgress || completed) ? <Notice text={msg.text} ok={msg.ok} /> : null}
      {inProgress || (completed && offers.data) ? (
        <Card style={{ gap: 14 }}>
          {agreed ? <OfferHead o={agreed} /> : null}
          {inProgress ? (
            <>
              {agreed?.note ? <Text style={s.body}>{agreed.note}</Text> : null}
              <VisitBox jobId={j.id} visit={j} isClient />
              <Button title="Označi kao završeno" primary onPress={complete} />
            </>
          ) : j.hasReview ? <Meta>Ocijenili ste majstora za ovaj posao.</Meta>
            : agreed ? <RateBox onSend={(rating, comment) => act(() => post('/contractors/reviews', { jobRequestId: j.id, rating, comment }), 'Hvala na recenziji.')} />
            : <Meta>Majstor više nema račun, pa ga nije moguće ocijeniti.</Meta>}
          {j.reviewReply ? <ReplyText text={j.reviewReply} /> : null}
          {agreed ? <Button title="Poruka" onPress={() => nav.navigate('Chat', { jobId: j.id, userId: agreed.contractorId, name: agreed.contractorName })} /> : null}
        </Card>
      ) : null}
      <Card>
        <View style={{ flexDirection: 'row', gap: 12, alignItems: 'center' }}>
          <ServiceIcon name={j.serviceCategory} />
          <View style={{ flex: 1 }}><Text style={s.h3}>{j.serviceCategory}</Text><Meta>{j.city}, {urgencyLabel[j.urgency].toLowerCase()}</Meta><Meta>{paymentText(j.paymentMethod)}</Meta></View>
          <Tag tone={j.status === 'Completed' ? 'ok' : 'grey'}>{statusLabel[j.status]}</Tag>
        </View>
        {editing && j.status === 'Open'
          ? <EditJobBox job={j} hasOffers={sorted.some(o => o.status === 'Pending')} act={act} onClose={() => setEditing(false)} />
          : <Text style={s.body}>{j.description}</Text>}
        {j.status === 'Open' && !editing ? <LinkButton title="Uredi zahtjev" onPress={() => { setMsg(null); setEditing(true) }} /> : null}
        <PhotoStrip ids={j.photoIds} onRemove={j.status === 'Open' ? id => Alert.alert('Ukloniti fotografiju?', undefined, [
          { text: 'Odustani', style: 'cancel' },
          { text: 'Ukloni', style: 'destructive', onPress: () => { void act(() => deletePhoto(id), 'Fotografija je uklonjena.') } },
        ]) : undefined} />
        {j.status === 'Open' && j.photoIds.length < MAX_PHOTOS && (
          <PhotoButtons count={j.photoIds.length} onAdd={uris => act(async () => { for (const uri of uris) await uploadPhoto(j.id, uri) }, 'Fotografije su dodane.')} />
        )}
        <PriceRangeBox range={range.isLoading ? undefined : range.data} />
        {j.status !== 'Cancelled' && <AddressBox jobId={j.id} address={j.address} city={j.city} open={j.status === 'Open'} editable={j.status === 'Open' || j.status === 'InProgress'} act={act} />}
        {j.status === 'Cancelled' && <Notice text={`Zahtjev je otkazan${j.cancelReason ? `: ${j.cancelReason}` : '.'}`} />}
      </Card>
      {msg && !inProgress && !completed ? <Notice text={msg.text} ok={msg.ok} /> : null}

      {j.status === 'Open' && j.isDirect ? (
        <Card>
          <Text style={s.body}>{!j.directContractorName ? 'Majstor kojem ste poslali zahtjev više nema račun.'
            : j.directDeclined ? `${j.directContractorName} ne može preuzeti ovaj posao.` : `Zahtjev vidi samo ${j.directContractorName}.`}</Text>
          <Button title="Objavi svima" primary={j.directDeclined} onPress={publish} />
        </Card>
      ) : null}
      {sorted.length > 0 || !(inProgress || completed) ? <Text style={s.h2}>{agreed ? 'Ostale ponude' : 'Ponude'} ({sorted.length})</Text> : null}
      {offers.isLoading ? <Loading /> : offers.error ? <Notice text={(offers.error as Error).message} /> : sorted.length === 0 && !inProgress && !completed ? <Empty text={j.isDirect ? 'Još nema ponude.' : 'Majstori još nisu poslali ponude.'} /> : null}
      {sorted.map(o => {
        const pos = range.data ? pricePosition(o.price, range.data) : null
        return (
          <Card key={o.id}>
            <OfferHead o={o}>{pos && <Tag tone={pos === 'within' ? 'grey' : pos === 'below' ? 'ok' : 'warn'}>{positionLabel[pos]}</Tag>}</OfferHead>
            {o.visitAt && o.status === 'Pending' ? <Text style={s.body}>Može doći <Text style={{ fontWeight: '700' }}>{visitText(o.visitAt)}</Text></Text> : null}
            {o.note ? <Text style={s.body}>{o.note}</Text> : null}
            {o.changedAt && o.status === 'Pending' ? <Meta>Ponuda promijenjena {timeAgo(o.changedAt)}</Meta> : null}
            <View style={[s.row, { justifyContent: 'flex-end' }]}>
              {o.status !== 'Pending' && <Tag tone={o.status === 'Accepted' ? 'ok' : 'grey'}>{o.status === 'Accepted' ? 'Prihvaćena' : 'Odbijena'}</Tag>}
              {j.status === 'Open' && o.status === 'Pending' && (
                <View style={{ flex: 1 }}><Button primary title="Prihvati ponudu" onPress={() => accept(o)} /></View>
              )}
            </View>
          </Card>
        )
      })}
        {(j.status === 'Open' || j.status === 'InProgress') && (cancelling ? (
          <View style={{ gap: 10 }}>
            <Field label="Razlog otkazivanja (vide ga majstori, nije obavezno)" value={cancelReason} onChangeText={setCancelReason} maxLength={500} />
            <View style={[s.row, { justifyContent: 'flex-end' }]}>
              <Button small title="Odustani" onPress={() => setCancelling(false)} />
              <Button small primary title="Otkaži zahtjev" onPress={() =>
                act(() => post(`/jobs/${j.id}/cancel`, { reason: cancelReason || null }), 'Zahtjev je otkazan. Majstori su obaviješteni.')
                  .then(() => setCancelling(false))} />
            </View>
          </View>
        ) : (
          <Pressable accessibilityRole="button" style={{ alignItems: 'center', padding: 14 }} onPress={() => setCancelling(true)}>
            <Text style={{ color: colors.danger, fontWeight: '600' }}>Otkaži zahtjev</Text>
          </Pressable>
        ))}
    </ScrollView>
  )
}
