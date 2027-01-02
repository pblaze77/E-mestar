import { useRef, useState } from 'react'
import { FlatList, Pressable, ScrollView, Text, View } from 'react-native'
import { useSafeAreaInsets } from 'react-native-safe-area-context'
import type { NativeStackScreenProps } from '@react-navigation/native-stack'
import { useQuery, useQueryClient } from '@tanstack/react-query'
import {
  api, dateHr, eur, offersText, OTHER_SERVICE, plural, ratingText, timeAgo, todayIso, unitLabel, urgencyLabel, workDaysText,
  type Category, type ContractorProfile, type Job,
} from '../api'
import { useAuth } from '../auth'
import { cities, inCity, type City } from '../city'
import { successHaptic } from '../haptics'
import { Icon, ServiceIcon } from '../icons'
import { useRootNavigation, type RootStackParamList } from '../navigation'
import { OfferSheet } from '../OfferSheet'
import { Pagination } from '../Pagination'
import { Picker } from '../Picker'
import { useDebounced, usePages } from '../paging'
import { JobThumb, PhotoStrip, WorkPhotos } from '../photos'
import { ReviewReply } from '../ReviewReply'
import {
  AvailabilityTag, Avatar, Button, Card, Chip, colors, Empty, EmptyScreen, Loading, Meta, Notice,
  s, Skeleton, SearchField, Tag,
} from '../ui'
import { isSetupDone, ProfileSetup } from '../ProfileSetup'
import { usePullToRefresh } from '../refresh'
import { useVerification, VerificationCard } from './VerificationScreen'

/** Pretraga majstora po usluzi i dostupnosti: klijent u svojem gradu, administrator u oba, uz filtar. */
export function ContractorsScreen() {
  const { user, city: ownCity } = useAuth()
  const isAdmin = user?.role === 'Admin'
  const [cityFilter, setCityFilter] = useState<City | null>(null)
  const city = isAdmin ? cityFilter : ownCity
  const nav = useRootNavigation()
  const [nameInput, setNameInput] = useState('')
  const name = useDebounced(nameInput.trim())
  const [categoryId, setCategoryId] = useState<number | null>(null)
  const [today, setToday] = useState(false)
  const [urgent, setUrgent] = useState(false)
  const [verifiedOnly, setVerifiedOnly] = useState(false)
  const categories = useQuery({ queryKey: ['categories'], queryFn: () => api<Category[]>('/categories') })

  const filtered = !!name || categoryId !== null || today || urgent || verifiedOnly
  const params = new URLSearchParams()
  if (name) params.set('name', name)
  if (categoryId) params.set('categoryId', String(categoryId))
  if (city) params.set('city', city)
  if (today) params.set('availableOn', todayIso())
  if (urgent) params.set('urgent', 'true')
  if (verifiedOnly) params.set('verifiedOnly', 'true')
  const { list, page, pages, total, setPage } = usePages<ContractorProfile>('contractors', `/contractors?${params}`)
  const top = useRef<FlatList<ContractorProfile>>(null)
  const go = (n: number) => { setPage(n); top.current?.scrollToOffset({ offset: 0, animated: false }) }

  return (
    <FlatList
      ref={top}
      style={s.screen}
      contentContainerStyle={s.content}
      data={list.data?.items ?? []}
      ListFooterComponent={<Pagination page={page} pages={pages} total={total} setPage={go} />}
      keyExtractor={p => String(p.id)}
      keyboardShouldPersistTaps="handled"
      ListHeaderComponent={
        <View style={{ gap: 10 }}>
          <SearchField label="Ime majstora" value={nameInput} onChangeText={setNameInput} />
          {isAdmin ? <Picker title="Grad" icon="pin" items={[['', 'Svi gradovi'], ...cities.map((c): [City, string] => [c, c])]} value={cityFilter ?? ''} onChange={value => setCityFilter(value || null)} /> : null}
          <ScrollView horizontal showsHorizontalScrollIndicator={false} keyboardShouldPersistTaps="handled" style={{ marginHorizontal: -16 }} contentContainerStyle={{ gap: 8, paddingHorizontal: 16 }}>
            <Chip title="Danas" on={today} onPress={() => setToday(v => !v)} />
            <Chip title="Hitno" on={urgent} onPress={() => setUrgent(v => !v)} />
            <Chip title="Provjereni" on={verifiedOnly} onPress={() => setVerifiedOnly(v => !v)} />
            <View style={{ width: 1, marginVertical: 8, backgroundColor: colors.borderStrong }} />
            <Chip title="Sve usluge" on={categoryId === null} onPress={() => setCategoryId(null)} />
            {categories.data?.map(c => <Chip key={c.id} title={c.name} on={categoryId === c.id} onPress={() => setCategoryId(c.id)} />)}
          </ScrollView>
          {list.error ? <Notice text={(list.error as Error).message} /> : null}
          {list.isLoading ? <Skeleton kind="people" /> : null}
          {total > 0 && <Meta>{total} {plural(total, 'majstor', 'majstora', 'majstora')}{pages > 1 ? `, stranica ${page} od ${pages}` : ''}</Meta>}
        </View>
      }
      ListEmptyComponent={list.data ? <EmptyScreen scene="door" title="Nema takvih majstora" text={`Nema majstora ${name ? `s imenom „${name}” ` : ''}${city ? `${inCity[city]} ` : ''}za odabrane filtre.`}
        action={filtered ? 'Ukloni filtre' : undefined} onPress={() => { setNameInput(''); setCategoryId(null); setToday(false); setUrgent(false); setVerifiedOnly(false) }} /> : undefined}
      renderItem={({ item: p }) => (
        <Pressable onPress={() => nav.navigate('ContractorProfile', { profileId: p.id, name: p.fullName })}>
          <ContractorCard p={p} categoryId={categoryId} />
        </Pressable>
      )}
    />
  )
}

/** Kartica u pretrazi: cijena je za odabranu uslugu, a bez odabira najniža od svih. */
function ContractorCard({ p, categoryId }: { p: ContractorProfile; categoryId: number | null }) {
  const prices = p.services.filter(x => categoryId === null || x.categoryId === categoryId).flatMap(x => x.priceFrom ?? [])
  const free = p.isAvailableToday ? 'Dostupan danas' : p.nextAvailableDay ? `Od ${Number(p.nextAvailableDay.slice(8))}. ${Number(p.nextAvailableDay.slice(5, 7))}.` : ''
  return (
    <View style={[s.card, { flexDirection: 'row', gap: 14, padding: 14 }]}>
      <Avatar name={p.fullName} photoId={p.photoId} size={56} />
      <View style={{ flex: 1, gap: 3 }}>
        <View style={s.row}>
          <View style={{ flexDirection: 'row', alignItems: 'center', gap: 5, flexShrink: 1 }}>
            <Text numberOfLines={1} style={[s.h3, { flexShrink: 1 }]}>{p.fullName}</Text>
            {p.isVerified ? <View accessible accessibilityLabel="Provjeren"><Icon name="check" color={colors.ok} size={19} width={2.3} /></View> : null}
          </View>
          <Text style={{ fontSize: 17, fontWeight: '800', color: colors.text }}>{prices.length ? <><Text style={{ fontSize: 14, fontWeight: '500', color: colors.muted }}>od </Text>{eur(Math.min(...prices))}</> : <Text style={{ fontSize: 14, fontWeight: '500', color: colors.muted }}>po dogovoru</Text>}</Text>
        </View>
        {p.services.length ? <Text numberOfLines={2} style={s.meta}>{p.services.map(x => x.otherService ?? x.category).join(', ')}</Text> : null}
        <View style={{ flexDirection: 'row', alignItems: 'center', gap: 12, marginTop: 3 }}>
          {p.averageRating ? <Text style={{ fontSize: 15, fontWeight: '700', color: colors.text }}>{ratingText(p.averageRating)} <Text style={{ fontWeight: '400', color: colors.muted }}>({p.reviewCount})</Text></Text> : <Meta>Novi majstor</Meta>}
          {free ? <Text style={{ fontSize: 14, fontWeight: '600', color: p.isAvailableToday ? colors.ok : colors.muted }}>{free}</Text> : null}
          {p.acceptsUrgent ? <Text style={{ fontSize: 14, fontWeight: '600', color: colors.warn }}>Hitno</Text> : null}
        </View>
      </View>
    </View>
  )
}

/** Javni profil majstora: dostupnost, cjenik i recenzije. */
export function ProfileView({ p, own = false }: { p: ContractorProfile; own?: boolean }) {
  return (
    <View style={{ gap: 12 }}>
      <Card>
        <View style={{ flexDirection: 'row', gap: 14, alignItems: 'center' }}>
          <Avatar name={p.fullName} photoId={p.photoId} size={64} />
          <View style={{ flex: 1, gap: 4 }}>
            <Text style={s.h2}>{p.fullName}</Text>
            <Meta>{p.serviceArea || p.city}, {p.yearsOfExperience} god. iskustva</Meta>
            <Meta>{p.averageRating ? `${ratingText(p.averageRating)} (${p.reviewCount} ${plural(p.reviewCount, 'recenzija', 'recenzije', 'recenzija')})` : 'Još nema recenzija'}</Meta>
          </View>
        </View>
        <View style={s.wrap}>
          {p.isVerified && <Tag tone="ok">Provjeren profil</Tag>}
          <AvailabilityTag p={p} />
          {p.acceptsUrgent && <Tag tone="warn">Prima hitne intervencije</Tag>}
        </View>
        <Text style={s.body}>{p.bio || 'Majstor još nije dodao opis.'}</Text>
      </Card>

      {p.works.length ? <Card><Text style={s.h3}>Radovi</Text><WorkPhotos works={p.works} /></Card> : null}

      <Card>
        <Text style={s.h3}>Dostupnost</Text>
        <View style={s.row}><Meta>Radni dani</Meta><Text style={{ fontWeight: '600' }}>{workDaysText(p.workDays)}</Text></View>
        {p.unavailableUntil && <View style={s.row}><Meta>Nedostupan do</Meta><Text style={{ fontWeight: '600' }}>{dateHr(p.unavailableUntil)}</Text></View>}
      </Card>

      <Card>
        <Text style={s.h3}>Cjenik</Text>
        {p.services.map(svc => {
          const items = p.priceList.filter(i => i.categoryId === svc.categoryId)
          return (
            <View key={svc.categoryId} style={{ gap: 6, paddingVertical: 4 }}>
              <View style={s.row}>
                <ServiceIcon name={svc.category} size={34} />
                <Text style={[s.h3, { flex: 1 }]}>{svc.category}</Text>
                <Meta>{svc.priceFrom ? `od ${eur(svc.priceFrom)}` : 'po dogovoru'}</Meta>
              </View>
              {items.map(i => (
                <View key={i.id} style={[s.row, { paddingLeft: 42 }]}>
                  <Text style={[s.body, { flex: 1 }]}>{i.name} <Text style={s.meta}>({unitLabel[i.unit]})</Text></Text>
                  <Text style={{ fontWeight: '600' }}>{eur(i.price)}</Text>
                </View>
              ))}
            </View>
          )
        })}
        {p.services.length === 0 && <Meta>Nema navedenih usluga.</Meta>}
        <Meta>Konačna cijena dogovara se kroz ponudu za konkretan posao.</Meta>
      </Card>

      <Text style={s.h2}>Recenzije</Text>
      {p.reviews.length === 0 && <Empty text="Još nema recenzija." />}
      {p.reviews.map(r => (
        <Card key={r.id}>
          <View style={s.row}><Text style={s.h3}>{r.clientName}</Text><Text accessibilityLabel={`Ocjena ${r.rating} od 5`} style={{ fontSize: 16, letterSpacing: 1, color: colors.text }}>{'★'.repeat(r.rating)}{'☆'.repeat(5 - r.rating)}</Text></View>
          {r.comment ? <Text style={s.body}>{r.comment}</Text> : null}
          <PhotoStrip ids={r.photoIds} path="/reviews/photos" label="Slika završenog rada" />
          <Meta>{dateHr(r.createdAt)}</Meta>
          <ReviewReply review={r} editable={own} />
        </Card>
      ))}
    </View>
  )
}

type ProfileProps = NativeStackScreenProps<RootStackParamList, 'ContractorProfile'>

export function ContractorProfileScreen({ route }: ProfileProps) {
  const { profileId } = route.params
  const { user } = useAuth()
  const nav = useRootNavigation()
  const insets = useSafeAreaInsets()
  const profile = useQuery({ queryKey: ['contractor', String(profileId)], queryFn: () => api<ContractorProfile>(`/contractors/${profileId}`) })
  if (profile.isLoading) return <Loading />
  if (!profile.data) return <View style={s.content}><Notice text="Profil nije pronađen." /></View>
  return (
    <View style={s.screen}>
      <ScrollView contentContainerStyle={s.content}>
        <ProfileView p={profile.data} />
      </ScrollView>
      {user?.role === 'Client' && (
        <View style={{ gap: 8, padding: 12, paddingHorizontal: 16, paddingBottom: Math.max(insets.bottom, 12), backgroundColor: '#fff', borderTopWidth: 1, borderTopColor: colors.border }}>
          {profile.data.services.length ? <Button title="Pošalji zahtjev ovom majstoru" primary onPress={() => nav.navigate('DirectJob', { profileId, name: profile.data.fullName })} /> : null}
          <Button title="Objavi zahtjev svima" onPress={() => nav.navigate('Tabs', { screen: 'NewJob' })} />
        </View>
      )}
    </View>
  )
}

const servicesHint = 'Javit ćemo vam kad klijent u vašem gradu objavi posao za te usluge.'

/** Poslovi u blizini (majstor): pretraga otvorenih zahtjeva i slanje ponude. */
export function BrowseJobsScreen() {
  const { city: ownCity } = useAuth()
  const qc = useQueryClient()
  const nav = useRootNavigation()
  const [categoryId, setCategoryId] = useState<number | null>(null)
  const [city, setCity] = useState<City>(ownCity ?? cities[0])
  // Kartica ostaje otvorena, pa grad promijenjen u postavkama treba prenijeti i ovamo.
  const [home, setHome] = useState(ownCity)
  if (ownCity && home !== ownCity) { setHome(ownCity); setCity(ownCity) }
  const [offering, setOffering] = useState<Job | null>(null)
  /** Poruka o poslanoj ponudi stoji uz taj posao, a ne na vrhu popisa. */
  const [msg, setMsg] = useState<{ text: string; jobId: number } | null>(null)
  const categories = useQuery({ queryKey: ['categories'], queryFn: () => api<Category[]>('/categories') })

  const params = new URLSearchParams()
  if (categoryId) params.set('categoryId', String(categoryId))
  params.set('city', city)
  const { list: jobs, page, pages, total, setPage } = usePages<Job>('jobs', `/jobs?${params}`)
  const pull = usePullToRefresh<FlatList<Job>>(() => Promise.all([jobs.refetch(), direct.refetch(), me.refetch()]))
  const me = useQuery({ queryKey: ['contractor', 'me'], queryFn: () => api<ContractorProfile>('/contractors/me') })
  const noServices = me.data?.services.length === 0
  const chooseServices = () => nav.navigate('EditProfile', { section: 'services' })
  const direct = useQuery({ queryKey: ['jobs', 'direct'], queryFn: () => api<Job[]>('/jobs/direct') })
  const top = pull.ref
  const go = (n: number) => { setPage(n); top.current?.scrollToOffset({ offset: 0, animated: false }) }

  const row = (j: Job, i: number, count: number) => (
    <View key={j.id} style={[{ backgroundColor: colors.card, borderColor: colors.border, borderWidth: 1, borderBottomWidth: i === count - 1 ? 1 : 0 },
      i === 0 && { borderTopLeftRadius: 16, borderTopRightRadius: 16 }, i === count - 1 && { borderBottomLeftRadius: 16, borderBottomRightRadius: 16 }]}>
      <JobRow job={j} onOpen={() => { setMsg(null); nav.navigate('Job', { jobId: j.id, job: j }) }} onOffer={() => { setMsg(null); setOffering(j) }} />
      {msg?.jobId === j.id ? <View style={{ paddingHorizontal: 14, paddingBottom: 14 }}><Notice text={msg.text} ok /></View> : null}
    </View>
  )

  const items = jobs.data?.items ?? []
  return (
    <>
    <FlatList
      style={s.screen}
      contentContainerStyle={[s.content, { gap: 0 }]}
      data={items}
      extraData={msg}
      ListFooterComponent={<View style={{ marginTop: 12 }}><Pagination page={page} pages={pages} total={total} setPage={go} /></View>}
      keyExtractor={j => String(j.id)}
      keyboardShouldPersistTaps="handled"
      {...pull}
      ListHeaderComponent={
        <View style={{ gap: 10, marginBottom: 10 }}>
          {msg && ![...(jobs.data?.items ?? []), ...(direct.data ?? [])].some(j => j.id === msg.jobId) ? <Notice text={msg.text} ok /> : null}
          {direct.data?.length ? <Text style={s.h2}>Zahtjevi samo za vas ({direct.data.length})</Text> : null}
          {direct.data?.length ? <View>{direct.data.map((j, i) => row(j, i, direct.data.length))}</View> : null}
          {direct.data?.length ? <Text style={[s.h2, { marginTop: 10 }]}>Svi poslovi</Text> : null}
          <Picker title="Grad" icon="pin" items={cities.map((c): [City, string] => [c, c])} value={city} onChange={setCity} />
          <ScrollView horizontal showsHorizontalScrollIndicator={false} style={{ marginHorizontal: -16 }} contentContainerStyle={{ gap: 8, paddingHorizontal: 16 }}>
            <Chip title="Sve usluge" on={categoryId === null} onPress={() => setCategoryId(null)} />
            {categories.data?.map(c => <Chip key={c.id} title={c.name} on={categoryId === c.id} onPress={() => setCategoryId(c.id)} />)}
          </ScrollView>
          {jobs.error ? <Notice text={(jobs.error as Error).message} /> : null}
          {jobs.isLoading ? <Skeleton kind="cards" /> : null}
          {noServices && (total > 0 || categoryId) ? (
            <Card>
              <Text style={s.h3}>Odaberite usluge</Text>
              <Meta>{servicesHint}</Meta>
              <Button title="Odaberi usluge" primary onPress={chooseServices} />
            </Card>
          ) : null}
          {total > 0 && <Meta>{total} {plural(total, 'posao', 'posla', 'poslova')}{pages > 1 ? `, stranica ${page} od ${pages}` : ''}</Meta>}
        </View>
      }
      ListEmptyComponent={!jobs.data || me.isLoading ? undefined : noServices && !categoryId
        ? <EmptyScreen scene="wall" title="Odaberite usluge" text={servicesHint} action="Odaberi usluge" onPress={chooseServices} />
        : <EmptyScreen scene="wall" title="Trenutačno nema poslova" text="Javit ćemo vam kad klijent u vašem gradu objavi posao za usluge koje nudite."
        action={categoryId ? 'Prikaži sve usluge' : undefined} onPress={() => setCategoryId(null)} />}
      renderItem={({ item: j, index }) => row(j, index, items.length)}
    />
    {offering ? <OfferSheet key={offering.id} job={offering} onClose={() => { setOffering(null); void qc.invalidateQueries({ queryKey: ['jobs'] }) }} onSent={price => {
      successHaptic()
      setMsg({ text: `Ponuda od ${eur(price)} je poslana.`, jobId: offering.id })
      setOffering(null)
      void Promise.all([['jobs'], ['my-offers'], ['job', String(offering.id)]].map(queryKey => qc.invalidateQueries({ queryKey })))
    }} /> : null}
    </>
  )
}

/** Posao u popisu: svi su redci jednako visoki. Ponuda je zaseban gumb, da je čitač zaslona može odabrati. */
function JobRow({ job: j, onOpen, onOffer }: { job: Job; onOpen: () => void; onOffer: () => void }) {
  const offers = j.offerCount ? offersText(j.offerCount) : 'još nema ponuda'
  return (
    <View style={{ height: 94 }}>
      <Pressable accessibilityRole="button" onPress={onOpen} style={({ pressed }) => [{ flex: 1, flexDirection: 'row', alignItems: 'center', gap: 12, paddingHorizontal: 14 }, pressed && { opacity: 0.6 }]}>
        <JobThumb ids={j.photoIds} size={64} fallback={<ServiceIcon name={j.serviceCategory} size={64} />} />
        <View style={{ flex: 1, gap: 2 }}>
          <Text numberOfLines={1} style={{ fontSize: 16, fontWeight: '700', color: colors.text }}>{j.title}</Text>
          <Text numberOfLines={1} style={s.meta}>{j.serviceCategoryId === OTHER_SERVICE ? `${j.serviceCategory}, ` : ''}{timeAgo(j.createdAt)}, {offers}</Text>
          <Text numberOfLines={1} style={[s.meta, { marginTop: 3, marginRight: 118 }]}>
            {j.isDirect ? <Text style={{ color: colors.ok, fontWeight: '600' }}>Samo vama{j.urgency === 'Urgent' ? ', ' : ''}</Text> : null}
            {j.urgency === 'Urgent' ? <Text style={{ color: colors.warn, fontWeight: '600' }}>{j.isDirect ? 'hitno' : 'Hitno'}</Text> : j.isDirect ? '' : urgencyLabel[j.urgency]}
          </Text>
        </View>
      </Pressable>
      {j.hasMyOffer
        ? <Text pointerEvents="none" style={{ position: 'absolute', right: 14, bottom: 13, fontSize: 15, fontWeight: '600', color: colors.ok }}>Ponuda poslana</Text>
        : (
          <Pressable accessibilityRole="button" accessibilityLabel={`Pošalji ponudu: ${j.title}`} onPress={onOffer}
            style={({ pressed }) => [{ position: 'absolute', right: 0, bottom: 0, height: 46, paddingHorizontal: 14, paddingBottom: 13, justifyContent: 'flex-end' }, pressed && { opacity: 0.6 }]}>
            <Text style={{ fontSize: 15, fontWeight: '600', color: colors.accent }}>Pošalji ponudu</Text>
          </Pressable>
        )}
    </View>
  )
}

/** Majstorov pregled vlastitog profila, uz uređivanje i provjeru. */
export function MyProfileScreen() {
  const nav = useRootNavigation()
  const qc = useQueryClient()
  const profile = useQuery({ queryKey: ['contractor', 'me'], queryFn: () => api<ContractorProfile>('/contractors/me') })
  const pull = usePullToRefresh(() => qc.invalidateQueries({ queryKey: ['contractor', 'me'] }))
  const { data: p } = profile
  const { data: verification, isLoading: waiting } = useVerification()
  // Dok se stanje ne pročita ne prikazuje se ni popis ni kartica provjere, da zaslon ne poskoči.
  const showSetup = p && verification !== undefined && !isSetupDone(p, verification)
  return (
    <ScrollView style={s.screen} contentContainerStyle={s.content} keyboardShouldPersistTaps="handled" automaticallyAdjustKeyboardInsets
      {...pull}>
      {!p || waiting ? null : showSetup ? <ProfileSetup p={p} verification={verification} /> : <VerificationCard verified={p.isVerified} />}
      <View style={s.row}><Meta style={{ flexShrink: 1 }}>Ovako klijenti vide vaš profil.</Meta><Button small title="Uredi profil" onPress={() => nav.navigate('EditProfile')} /></View>
      {profile.isLoading ? <Loading /> : profile.data ? <ProfileView p={profile.data} own /> : <Notice text="Profil nije pronađen." />}
    </ScrollView>
  )
}
