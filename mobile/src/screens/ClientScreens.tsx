import { useEffect, useState } from 'react'
import { Alert, FlatList, Pressable, ScrollView, Text, View } from 'react-native'
import { useSafeAreaInsets } from 'react-native-safe-area-context'
import type { NativeStackScreenProps } from '@react-navigation/native-stack'
import { useQuery, useQueryClient } from '@tanstack/react-query'
import {
  api, eur, offersText, paymentLabel, paymentText, post, ratingText, statusLabel, timeAgo, urgencyLabel,
  type Category, type ContractorProfile, type Job, type Offer, type PaymentMethod, type Urgency,
} from '../api'
import { useAuth } from '../auth'
import { cities, type City } from '../city'
import { EditJobBox } from '../EditJobBox'
import { successHaptic } from '../haptics'
import { Icon, ServiceIcon } from '../icons'
import { useRootNavigation, type RootStackParamList } from '../navigation'
import { deletePhoto, LocalPhotos, MAX_PHOTOS, PhotoButtons, PhotoStrip, uploadPhoto } from '../photos'
import {
  Avatar, Button, Card, Chip, colors, Empty, EmptyScreen, Field, Loading, Meta, Notice, positionLabel, pricePosition,
  PriceRangeBox, s, Segments, Tag, usePriceRange,
} from '../ui'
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
          <Segments value={tab} onChange={setTab} items={[['active', `Aktivni (${active.length})`], ['done', `Završeni (${done.length})`]]} />
          {jobs.error ? <Notice text={(jobs.error as Error).message} /> : null}
          {jobs.isLoading ? <Loading /> : null}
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
            ) : (
              <View style={s.row}>{j.status === 'Open' && j.directDeclined
                ? <Text style={{ fontSize: 15, fontWeight: '600', color: colors.warn }}>Majstor ga ne može preuzeti</Text>
                : <Meta>{j.status !== 'Open' ? statusLabel[j.status] : j.isDirect ? `Poslano samo: ${j.directContractorName}` : 'Čeka se prva ponuda'}</Meta>}<Meta>{timeAgo(j.createdAt)}</Meta></View>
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
  const [title, setTitle] = useState('')
  const [description, setDescription] = useState('')
  const [address, setAddress] = useState('')
  const [urgency, setUrgency] = useState<Urgency>('ThisWeek')
  const [paymentMethod, setPaymentMethod] = useState<PaymentMethod>('Cash')
  const [photos, setPhotos] = useState<string[]>([])
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState('')
  const range = usePriceRange(categoryId ?? undefined, city ?? undefined)

  async function submit() {
    setError(''); setBusy(true)
    try {
      const job = await post<Job>('/jobs', { serviceCategoryId: categoryId, title, description, city, urgency, paymentMethod, address, contractorProfileId: target?.profileId ?? null })
      // Zahtjev je već objavljen; ako slanje slike ne uspije, klijent je može dodati na stranici zahtjeva.
      let photoError = ''
      for (const uri of photos) {
        try { await uploadPhoto(job.id, uri) } catch (e) { photoError = (e as Error).message }
      }
      await qc.invalidateQueries({ queryKey: ['jobs'] })
      setTitle(''); setDescription(''); setAddress(''); setCategoryId(null); setPhotos([]); setOtherCity(null)
      if (photoError) Alert.alert(target ? 'Zahtjev je poslan' : 'Zahtjev je objavljen', `Fotografija nije poslana: ${photoError}`)
      if (target) nav.replace('JobOffers', { jobId: job.id, title: job.title })
      else nav.navigate('JobOffers', { jobId: job.id, title: job.title })
    } catch (e) {
      setError((e as Error).message)
    } finally {
      setBusy(false)
    }
  }

  return (
    <View style={s.screen}>
    <ScrollView style={{ flex: 1 }} contentContainerStyle={s.content} keyboardShouldPersistTaps="handled" automaticallyAdjustKeyboardInsets>
      {error ? <Notice text={error} /> : null}
      {target ? <Card><Text style={s.body}>Zahtjev vidi samo <Text style={{ fontWeight: '700' }}>{target.name}</Text>.</Text></Card> : null}
      {profile.error ? <Notice text="Majstor više nije dostupan." /> : null}
      <Text style={s.label}>Vrsta usluge</Text>
      <View style={s.wrap}>
        {categories.data?.filter(c => !offered || offered.includes(c.id)).map(c => {
          const on = categoryId === c.id
          return (
            <Pressable key={c.id} accessibilityRole="button" accessibilityState={{ selected: on }} onPress={() => setCategoryId(c.id)}
              style={{ flexGrow: 1, flexBasis: '30%', height: 104, borderRadius: 16, padding: 8, gap: 8, alignItems: 'center', justifyContent: 'center', backgroundColor: on ? colors.accentSoft : '#fff', borderWidth: 2, borderColor: on ? colors.accent : 'transparent' }}>
              <ServiceIcon name={c.name} size={44} />
              <Text numberOfLines={1} style={{ fontSize: 14, fontWeight: '600', color: on ? colors.accent : colors.text }}>{c.name.replace(' namještaja', '')}</Text>
            </Pressable>
          )
        })}
      </View>
      <Field label="Naslov" value={title} onChangeText={setTitle} maxLength={150} placeholder="npr. Curi slavina u kuhinji" />
      <Field label="Opis" value={description} onChangeText={setDescription} maxLength={2000} multiline placeholder="Što se dogodilo, koliko je staro, ima li materijala" />
      <Text style={s.label}>Fotografije kvara (nije obavezno, najviše {MAX_PHOTOS})</Text>
      <LocalPhotos uris={photos} onRemove={uri => setPhotos(photos.filter(x => x !== uri))} />
      <PhotoButtons count={photos.length} onAdd={uris => setPhotos(list => [...list, ...uris].slice(0, MAX_PHOTOS))} />
      <Meta>{target ? 'Vidi ih samo majstor kojem šaljete zahtjev.' : 'Vide ih svi majstori dok je zahtjev otvoren.'} Pazite da se na slici ne vide osobni podaci.</Meta>
      <Text style={s.label}>Grad</Text>
      <Segments value={city ?? cities[0]} onChange={setOtherCity} items={cities.map(c => [c, c])} />
      <Field label="Ulica i kućni broj" value={address} onChangeText={setAddress} maxLength={200} autoComplete="street-address" textContentType="fullStreetAddress" placeholder="npr. Ulica slobode 5, 2. kat" />
      <Meta>Vidi je samo majstor čiju ponudu prihvatite. Ostali vide samo grad.</Meta>
      <Text style={s.label}>Kada vam odgovara</Text>
      <View style={s.wrap}>
        {(Object.keys(urgencyLabel) as Urgency[]).map(u => <Chip key={u} title={urgencyLabel[u]} on={urgency === u} onPress={() => setUrgency(u)} />)}
      </View>
      <Text style={s.label}>Način plaćanja</Text>
      <View style={s.wrap}>
        {(Object.keys(paymentLabel) as PaymentMethod[]).map(p => <Chip key={p} title={paymentLabel[p]} on={paymentMethod === p} onPress={() => setPaymentMethod(p)} />)}
      </View>
      <Meta>Zasad je moguće samo plaćanje gotovinom. Majstor to vidi uz vaš zahtjev.</Meta>
      {categoryId ? <Card><PriceRangeBox range={range.isLoading ? undefined : range.data} /></Card> : null}
    </ScrollView>
    <View style={{ padding: 12, paddingHorizontal: 16, paddingBottom: target ? Math.max(insets.bottom, 12) : 12, backgroundColor: '#fff', borderTopWidth: 1, borderTopColor: colors.border }}>
      <Button title={busy ? 'Slanje…' : target ? 'Pošalji zahtjev' : 'Objavi zahtjev'} primary disabled={busy || !categoryId || !title.trim() || !description.trim() || !address.trim() || !city} onPress={submit} />
    </View>
    </View>
  )
}

type OffersProps = NativeStackScreenProps<RootStackParamList, 'JobOffers'>

export function JobOffersScreen({ navigation, route }: OffersProps) {
  const { jobId } = route.params
  const qc = useQueryClient()
  const nav = useRootNavigation()
  const [msg, setMsg] = useState<{ ok: boolean; text: string } | null>(null)
  const [rating, setRating] = useState(5)
  const [comment, setComment] = useState('')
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

  const canReview = offers.data?.some(o => o.status === 'Accepted')
  const sorted = [...(offers.data ?? [])].sort((a, b) => a.price - b.price)

  async function act(fn: () => Promise<unknown>, text: string) {
    setMsg(null)
    try {
      await fn()
      await Promise.all([
        qc.invalidateQueries({ queryKey: ['job', String(jobId)] }),
        qc.invalidateQueries({ queryKey: ['offers', String(jobId)] }),
        qc.invalidateQueries({ queryKey: ['jobs'] }),
      ])
      setMsg({ ok: true, text })
    } catch (e) {
      setMsg({ ok: false, text: (e as Error).message })
    }
  }

  function accept(o: Offer) {
    const others = (offers.data ?? []).filter(x => x.status === 'Pending' && x.id !== o.id).length
    const visit = !o.visitAt ? '' : new Date(o.visitAt) > new Date() ? ` Dolazi ${visitText(o.visitAt)}.` : ' Ponuđeni termin je prošao, pa ćete novi dogovoriti nakon prihvaćanja.'
    Alert.alert('Prihvatiti ponudu?', `Majstor ${o.contractorName}, ${eur(o.price)}.${visit} ${others ? 'Ostale ponude bit će odbijene i to' : 'To'} se ne može poništiti.`, [
      { text: 'Odustani', style: 'cancel' },
      { text: 'Prihvati', onPress: () => { void act(async () => { await post(`/offers/${o.id}/accept`); successHaptic() }, 'Ponuda je prihvaćena.') } },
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
        {j.status === 'InProgress' && <VisitBox jobId={j.id} visit={j} isClient />}
        {j.status !== 'Cancelled' && <AddressBox jobId={j.id} address={j.address} city={j.city} open={j.status === 'Open'} editable={j.status === 'Open' || j.status === 'InProgress'} act={act} />}
        {j.status === 'InProgress' && <Button title="Označi kao završeno" primary onPress={complete} />}
        {j.status === 'Cancelled' && <Notice text={`Zahtjev je otkazan${j.cancelReason ? `: ${j.cancelReason}` : '.'}`} />}
      </Card>
      {msg ? <Notice text={msg.text} ok={msg.ok} /> : null}

      {j.status === 'Completed' && j.hasReview && <Meta>Ocijenili ste majstora za ovaj posao.</Meta>}
      {j.reviewReply ? <Card><ReplyText text={j.reviewReply} /></Card> : null}
      {j.status === 'Completed' && !j.hasReview && offers.data && !canReview && <Meta>Majstor više nema račun, pa ga nije moguće ocijeniti.</Meta>}
      {j.status === 'Completed' && !j.hasReview && canReview && (
        <Card>
          <Text style={s.h3}>Ocijenite majstora</Text>
          <View style={s.wrap}>{[1, 2, 3, 4, 5].map(n => <Chip key={n} title={'★'.repeat(n)} on={rating === n} onPress={() => setRating(n)} />)}</View>
          <Field label="Komentar" value={comment} onChangeText={setComment} maxLength={1000} multiline />
          <Button title="Pošalji recenziju" primary onPress={() => act(() => post('/contractors/reviews', { jobRequestId: j.id, rating, comment }), 'Hvala na recenziji.')} />
        </Card>
      )}

      {j.status === 'Open' && j.isDirect ? (
        <Card>
          <Text style={s.body}>{!j.directContractorName ? 'Majstor kojem ste poslali zahtjev više nema račun.'
            : j.directDeclined ? `${j.directContractorName} ne može preuzeti ovaj posao.` : `Zahtjev vidi samo ${j.directContractorName}.`}</Text>
          <Button title="Objavi svima" primary={j.directDeclined} onPress={publish} />
        </Card>
      ) : null}
      <Text style={s.h2}>Ponude ({sorted.length})</Text>
      {offers.isLoading ? <Loading /> : offers.error ? <Notice text={(offers.error as Error).message} /> : sorted.length === 0 ? <Empty text={j.isDirect ? 'Još nema ponude.' : 'Majstori još nisu poslali ponude.'} /> : null}
      {sorted.map(o => {
        const pos = range.data ? pricePosition(o.price, range.data) : null
        return (
          <Card key={o.id}>
            <Pressable style={{ flexDirection: 'row', gap: 12, alignItems: 'center' }} disabled={!o.contractorProfileId}
              onPress={() => o.contractorProfileId && nav.navigate('ContractorProfile', { profileId: o.contractorProfileId, name: o.contractorName })}>
              <Avatar name={o.contractorName} photoId={o.contractorPhotoId} />
              <View style={{ flex: 1 }}>
                <Text style={s.h3}>{o.contractorName}</Text>
                <Meta>{o.contractorRating ? `${ratingText(o.contractorRating)} (${o.contractorReviewCount})` : 'Novi majstor'}{o.contractorVerified ? ', provjeren' : ''}</Meta>
              </View>
              <View style={{ alignItems: 'flex-end', gap: 4 }}>
                <Text style={s.price}>{eur(o.price)}</Text>
                {pos && <Tag tone={pos === 'within' ? 'grey' : pos === 'below' ? 'ok' : 'warn'}>{positionLabel[pos]}</Tag>}
              </View>
            </Pressable>
            {o.visitAt && o.status === 'Pending' ? <Text style={s.body}>Može doći <Text style={{ fontWeight: '700' }}>{visitText(o.visitAt)}</Text></Text> : null}
            {o.note ? <Text style={s.body}>{o.note}</Text> : null}
            <View style={[s.row, { justifyContent: 'flex-end' }]}>
              {o.status !== 'Pending' && <Tag tone={o.status === 'Accepted' ? 'ok' : 'grey'}>{o.status === 'Accepted' ? 'Prihvaćena' : 'Odbijena'}</Tag>}
              <View style={{ flex: 1 }}><Button title="Poruka" onPress={() => nav.navigate('Chat', { jobId: j.id, userId: o.contractorId, name: o.contractorName })} /></View>
              {j.status === 'Open' && o.status === 'Pending' && (
                <View style={{ flex: 2 }}><Button primary title="Prihvati ponudu" onPress={() => accept(o)} /></View>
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
