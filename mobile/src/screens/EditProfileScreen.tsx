import { useEffect, useRef, useState } from 'react'
import { Alert, Pressable, ScrollView, Switch, Text, TextInput, View } from 'react-native'
import { useSafeAreaInsets } from 'react-native-safe-area-context'
import type { NativeStackScreenProps } from '@react-navigation/native-stack'
import { usePreventRemove, useNavigation } from '@react-navigation/native'
import { useQuery, useQueryClient } from '@tanstack/react-query'
import {
  api, dateHr, dayShort, eur, OTHER_MAX, OTHER_SERVICE, parsePrice, put, todayIso, unitLabel, workDaysText,
  type Category, type ContractorProfile, type PriceUnit,
} from '../api'
import { Calendar } from '../Calendar'
import { successHaptic } from '../haptics'
import { Icon, ServiceIcon, type IconName } from '../icons'
import { useRootNavigation, type ProfileSection, type RootStackParamList } from '../navigation'
import { MAX_WORKS } from '../photos'
import { Button, Card, Chip, colors, Field, Loading, Meta, Notice, s } from '../ui'
import { WorksEditor } from '../WorksEditor'

interface PriceRow { key: number; categoryId: number; name: string; unit: PriceUnit; price: string }

const maxRows = 40
const priceText = (n: number | null) => n === null ? '' : String(n).replace('.', ',')
const isEmptyRow = (r: PriceRow) => !r.name.trim() && !r.price.trim()

export const sectionTitle: Record<ProfileSection, string> = { about: 'O meni', services: 'Usluge', availability: 'Dostupnost', prices: 'Cjenik', works: 'Slike radova' }

/** Uređivanje profila majstora: popis cjelina, a svaka se uređuje i sprema na svojem zaslonu. */
export default function EditProfileScreen({ route }: NativeStackScreenProps<RootStackParamList, 'EditProfile'>) {
  const section = route.params?.section
  return section === 'works' ? <WorksSection /> : section ? <EditSection section={section} /> : <SectionList />
}

function WorksSection() {
  const profile = useQuery({ queryKey: ['contractor', 'me'], queryFn: () => api<ContractorProfile>('/contractors/me') })
  if (!profile.data) return profile.error ? <View style={s.content}><Notice text={profile.error.message} /><Button title="Pokušajte ponovno" onPress={() => { void profile.refetch() }} /></View> : <Loading />
  return <ScrollView style={s.screen} contentContainerStyle={s.content}><WorksEditor works={profile.data.works} /></ScrollView>
}

function SectionList() {
  const nav = useRootNavigation()
  const profile = useQuery({ queryKey: ['contractor', 'me'], queryFn: () => api<ContractorProfile>('/contractors/me') })
  const p = profile.data
  if (!p) return profile.error ? <View style={s.content}><Notice text={profile.error.message} /><Button title="Pokušajte ponovno" onPress={() => { void profile.refetch() }} /></View> : <Loading />
  const away = p.unavailableUntil && p.unavailableUntil >= todayIso() ? p.unavailableUntil : null
  const hasServices = p.services.length > 0
  const rows: { icon: IconName; title: string; text: string; open: () => void }[] = [
    { icon: 'pencil', title: sectionTitle.about, text: p.bio || 'Još nema opisa', open: () => nav.push('EditProfile', { section: 'about' }) },
    { icon: 'wrench', title: sectionTitle.services, text: p.services.map(x => x.otherService ?? x.category).join(', ') || 'Nijedna usluga nije odabrana', open: () => nav.push('EditProfile', { section: 'services' }) },
    { icon: 'calendar', title: sectionTitle.availability, text: away ? `Nedostupan do ${dateHr(away)}` : `${workDaysText(p.workDays)}${p.acceptsUrgent ? ', hitne intervencije' : ''}`, open: () => nav.push('EditProfile', { section: 'availability' }) },
    // Stavka cjenika pripada usluzi, pa se bez usluga prvo otvaraju one.
    { icon: 'euro', title: sectionTitle.prices, text: !hasServices ? 'Prvo odaberite usluge' : p.priceList.length ? `Broj stavki: ${p.priceList.length}` : 'Još nema stavki', open: () => nav.push('EditProfile', { section: hasServices ? 'prices' : 'services' }) },
    { icon: 'camera', title: sectionTitle.works, text: p.works.length ? `${p.works.length} od ${MAX_WORKS}` : 'Još nema slika', open: () => nav.push('EditProfile', { section: 'works' }) },
    { icon: 'camera', title: 'Profilna slika', text: p.photoId ? 'Dodana' : 'Još nije dodana', open: () => nav.navigate('Account') },
  ]
  return (
    <ScrollView style={s.screen} contentContainerStyle={s.content}>
      <Card style={{ paddingVertical: 4, gap: 0 }}>
        {rows.map((r, i) => (
          <Pressable key={r.title} accessible accessibilityRole="button" accessibilityLabel={`${r.title}. ${r.text}`} onPress={r.open}
            style={({ pressed }) => [{ flexDirection: 'row', alignItems: 'center', gap: 12, minHeight: 72, paddingVertical: 10, borderTopWidth: i ? 1 : 0, borderColor: colors.border }, pressed && { opacity: 0.6 }]}>
            <View style={{ width: 42, height: 42, borderRadius: 21, alignItems: 'center', justifyContent: 'center', backgroundColor: colors.accentSoft }}><Icon name={r.icon} size={22} color={colors.accent} /></View>
            <View style={{ flex: 1, gap: 2 }}><Text style={s.h3}>{r.title}</Text><Text numberOfLines={2} style={s.meta}>{r.text}</Text></View>
            <Icon name="next" size={18} color={colors.accent} />
          </Pressable>
        ))}
      </Card>
    </ScrollView>
  )
}

function EditSection({ section }: { section: ProfileSection }) {
  // Zaseban ključ bez predmemorije: obrazac se uvijek puni svježim podacima, a ne onima od prije izmjene na webu.
  const profile = useQuery({ queryKey: ['contractor', 'me', 'edit'], queryFn: () => api<ContractorProfile>('/contractors/me'), gcTime: 0 })
  const categories = useQuery({ queryKey: ['categories'], queryFn: () => api<Category[]>('/categories') })
  if (profile.data && categories.data) return <ProfileForm profile={profile.data} categories={categories.data} section={section} />
  const error = profile.error ?? categories.error
  if (!error) return <Loading />
  return (
    <View style={s.content}>
      <Notice text={error.message} />
      <Button title="Pokušajte ponovno" onPress={() => { void profile.refetch(); void categories.refetch() }} />
    </View>
  )
}

/** Stanje se puni samo pri otvaranju, pa kasnija osvježavanja ne brišu nespremljene izmjene. */
function ProfileForm({ profile, categories, section }: { profile: ContractorProfile; categories: Category[]; section: ProfileSection }) {
  const qc = useQueryClient()
  const nav = useNavigation()
  const insets = useSafeAreaInsets()
  const [bio, setBio] = useState(profile.bio)
  const [years, setYears] = useState(String(profile.yearsOfExperience))
  const [area, setArea] = useState(profile.serviceArea)
  const [prices, setPrices] = useState<Record<number, string>>(() => Object.fromEntries(profile.services.map(x => [x.categoryId, priceText(x.priceFrom)])))
  const [other, setOther] = useState(profile.services.find(x => x.categoryId === OTHER_SERVICE)?.otherService ?? '')
  const [workDays, setWorkDays] = useState(profile.workDays)
  const [urgent, setUrgent] = useState(profile.acceptsUrgent)
  // Istekli datum više ne znači ništa, a poslužitelj ga ne bi ni prihvatio.
  const [awayUntil, setAwayUntil] = useState(profile.unavailableUntil && profile.unavailableUntil >= todayIso() ? profile.unavailableUntil : '')
  const [rows, setRows] = useState<PriceRow[]>(() => profile.priceList.map((i, key) => ({ key, categoryId: i.categoryId, name: i.name, unit: i.unit, price: priceText(i.price) })))
  const nextKey = useRef(profile.priceList.length)
  const [openRow, setOpenRow] = useState<number | null>(null)
  const [calendar, setCalendar] = useState(false)
  const [error, setError] = useState<{ text: string; form: string } | null>(null)
  const [busy, setBusy] = useState(false)
  const [saved, setSaved] = useState(false)

  const current = JSON.stringify([bio.trim(), years.trim(), area.trim(), prices, OTHER_SERVICE in prices && other.trim(), workDays, urgent, awayUntil, rows.filter(r => !isEmptyRow(r))])
  const [initial] = useState(current)
  const changed = current !== initial

  usePreventRemove((changed || busy) && !saved, ({ data }) => {
    if (busy) return
    Alert.alert('Odbaciti izmjene?', 'Promjene profila nisu spremljene.', [
      { text: 'Nastavi uređivati', style: 'cancel' },
      { text: 'Odbaci', style: 'destructive', onPress: () => nav.dispatch(data.action) },
    ])
  })
  useEffect(() => { if (saved) nav.goBack() }, [saved, nav])

  const offered = categories.filter(c => c.id in prices)
  const categoryName = (id: number) => categories.find(c => c.id === id)?.name ?? ''

  function toggleService(c: Category) {
    if (!(c.id in prices)) { setPrices({ ...prices, [c.id]: '' }); return }
    const remove = () => {
      setPrices(({ [c.id]: _, ...rest }) => rest)
      setRows(rs => rs.filter(r => r.categoryId !== c.id))
    }
    const count = rows.filter(r => r.categoryId === c.id && !isEmptyRow(r)).length
    if (!count) { remove(); return }
    Alert.alert(`Ukloniti uslugu ${c.name}?`, `Iz cjenika se uklanjaju i njezine stavke (${count}).`, [
      { text: 'Odustani', style: 'cancel' },
      { text: 'Ukloni', style: 'destructive', onPress: remove },
    ])
  }

  const setRow = (key: number, patch: Partial<PriceRow>) => setRows(rs => rs.map(r => r.key === key ? { ...r, ...patch } : r))
  function addRow() {
    const key = nextKey.current++
    setRows(rs => [...rs.filter(r => !isEmptyRow(r)), { key, categoryId: offered[0].id, name: '', unit: 'Fixed', price: '' }])
    setOpenRow(key)
  }

  /** Prva pogreška u obrascu; stavku cjenika s pogreškom ujedno otvara. */
  function validate(): string {
    if (!/^\d+$/.test(years.trim()) || Number(years) > 60) return 'Godine iskustva moraju biti broj od 0 do 60.'
    if (OTHER_SERVICE in prices && !other.trim()) return 'Upišite što radite pod „Ostalo”.'
    for (const c of offered) {
      if (!prices[c.id].trim()) continue
      const price = parsePrice(prices[c.id])
      if (price === null || price > 100000) return `Provjerite okvirnu cijenu za uslugu ${c.name}.`
    }
    for (const r of rows.filter(x => !isEmptyRow(x))) {
      const price = parsePrice(r.price)
      const problem = !r.name.trim() ? 'Upišite naziv stavke cjenika.'
        : price === null || price < 1 || price > 100000 ? `Cijena stavke „${r.name.trim()}” mora biti između 1 i 100000 €.` : ''
      if (problem) { setOpenRow(r.key); return problem }
    }
    return ''
  }

  async function save() {
    const problem = validate()
    setError(problem ? { text: problem, form: current } : null)
    if (problem) return
    setBusy(true)
    try {
      await put('/contractors/me', {
        bio, yearsOfExperience: Number(years), serviceArea: area,
        services: offered.map(c => ({ categoryId: c.id, priceFrom: parsePrice(prices[c.id]), otherService: c.id === OTHER_SERVICE ? other : null })),
        workDays, acceptsUrgent: urgent, unavailableUntil: awayUntil || null,
        priceList: rows.filter(r => !isEmptyRow(r)).map(r => ({ categoryId: r.categoryId, name: r.name, unit: r.unit, price: parsePrice(r.price) })),
      })
      void qc.invalidateQueries({ queryKey: ['contractor'] })
      successHaptic()
      setSaved(true)
    } catch (e) {
      setError({ text: (e as Error).message, form: current })
    } finally {
      setBusy(false)
    }
  }

  return (
    <View style={s.screen}>
    <ScrollView style={{ flex: 1 }} contentContainerStyle={s.content} keyboardShouldPersistTaps="handled" automaticallyAdjustKeyboardInsets>
      {section === 'about' ? <Card>
        <Field label="Opis" value={bio} onChangeText={setBio} maxLength={1000} multiline placeholder="Čime se bavite i po čemu ste dobri" />
        <Field label="Područje rada" value={area} onChangeText={setArea} maxLength={200} placeholder="npr. Zagreb i okolica" />
        <Field label="Godine iskustva" value={years} onChangeText={setYears} maxLength={2} keyboardType="number-pad" />
      </Card> : null}

      {section === 'services' ? <Card>
        <Meta>Klijenti vas nalaze prema odabranim uslugama. Cijena „od” nije obavezna.</Meta>
        {categories.map(c => {
          const on = c.id in prices
          return (
            <View key={c.id} style={{ gap: 8 }}>
              <View style={{ flexDirection: 'row', alignItems: 'center', minHeight: 60, paddingRight: 8, borderRadius: 14, borderWidth: on ? 2 : 1, margin: on ? 0 : 1, borderColor: on ? colors.accent : colors.borderStrong, backgroundColor: on ? colors.accentSoft : colors.card }}>
                <Pressable accessibilityRole="checkbox" accessibilityLabel={c.name} accessibilityState={{ checked: on }} onPress={() => toggleService(c)}
                  style={{ flex: 1, flexDirection: 'row', alignItems: 'center', gap: 10, minHeight: 56, paddingLeft: 10 }}>
                  <ServiceIcon name={c.name} size={36} />
                  <Text style={[s.h3, { flex: 1 }]}>{c.name}</Text>
                </Pressable>
                {on ? (
                  <View style={{ flexDirection: 'row', alignItems: 'center', gap: 6, paddingLeft: 10 }}>
                    <Meta>od</Meta>
                    <TextInput accessibilityLabel={`Cijena od za ${c.name}, u eurima`} value={prices[c.id]} onChangeText={text => setPrices(p => ({ ...p, [c.id]: text }))}
                      keyboardType="decimal-pad" maxLength={9} placeholder="–" placeholderTextColor="#9aa1ad" style={[s.input, { width: 68, height: 44, paddingHorizontal: 8, textAlign: 'center' }]} />
                    <Meta>€</Meta>
                  </View>
                ) : null}
              </View>
              {on && c.id === OTHER_SERVICE ? <Field label="Što radite" value={other} onChangeText={setOther} maxLength={OTHER_MAX} autoCapitalize="sentences" placeholder="npr. Bravar" /> : null}
            </View>
          )
        })}
      </Card> : null}

      {section === 'availability' ? <Card>
        <Text style={s.label}>Radni dani</Text>
        <View style={s.wrap}>{dayShort.map((d, i) => <Chip key={d} title={d} on={!!(workDays & (1 << i))} onPress={() => setWorkDays(w => w ^ (1 << i))} />)}</View>
        <View style={s.row}>
          <View style={{ flex: 1 }}><Text style={s.h3}>Hitne intervencije</Text><Meta>Isti ili sljedeći dan</Meta></View>
          <Switch accessibilityLabel="Primam hitne intervencije" value={urgent} onValueChange={setUrgent} trackColor={{ true: colors.accent }} />
        </View>
        <View style={s.row}>
          <View style={{ flex: 1 }}><Text style={s.h3}>Nisam dostupan do</Text><Meta>{awayUntil ? dateHr(awayUntil) : 'Nije postavljeno'}</Meta></View>
          {awayUntil ? <Button small title="Ukloni" onPress={() => { setAwayUntil(''); setCalendar(false) }} /> : null}
          <Button small title={calendar ? 'Zatvori' : awayUntil ? 'Promijeni' : 'Odaberi'} onPress={() => setCalendar(v => !v)} />
        </View>
        {calendar ? <Calendar value={awayUntil} onChange={iso => { setAwayUntil(iso); setCalendar(false) }} /> : null}
      </Card> : null}

      {section === 'prices' ? <Card>
        <Meta>{offered.length ? 'Pojedinačni radovi s cijenom, npr. „Zamjena kartuše”.' : 'Prvo odaberite barem jednu uslugu.'}</Meta>
        {rows.map(r => r.key === openRow ? (
          <View key={r.key} style={{ gap: 10, borderWidth: 1, borderColor: colors.border, borderRadius: 12, padding: 12 }}>
            {offered.length > 1 ? (
              <View style={{ gap: 6 }}>
                <Text style={s.label}>Usluga</Text>
                <View style={s.wrap}>{offered.map(c => <Chip key={c.id} title={c.name} on={r.categoryId === c.id} onPress={() => setRow(r.key, { categoryId: c.id })} />)}</View>
              </View>
            ) : null}
            <Field label="Naziv stavke" value={r.name} onChangeText={name => setRow(r.key, { name })} maxLength={150} placeholder="npr. Zamjena kartuše" />
            <Field label="Cijena (€)" value={r.price} onChangeText={price => setRow(r.key, { price })} maxLength={9} keyboardType="decimal-pad" />
            <View style={s.wrap}>{(Object.keys(unitLabel) as PriceUnit[]).map(u => <Chip key={u} title={unitLabel[u]} on={r.unit === u} onPress={() => setRow(r.key, { unit: u })} />)}</View>
            <View style={[s.row, { justifyContent: 'flex-end' }]}>
              <Button small title="Ukloni" onPress={() => setRows(rs => rs.filter(x => x.key !== r.key))} />
              <Button small title="Gotovo" onPress={() => { setOpenRow(null); setRows(rs => rs.filter(x => !isEmptyRow(x))) }} />
            </View>
          </View>
        ) : (
          <Pressable key={r.key} accessibilityRole="button" accessibilityHint="Otvara stavku za uređivanje" onPress={() => setOpenRow(r.key)} style={[s.row, { minHeight: 48 }]}>
            <ServiceIcon name={categoryName(r.categoryId)} size={34} />
            <Text style={[s.body, { flex: 1 }]}>{r.name || 'Bez naziva'} <Text style={s.meta}>({unitLabel[r.unit]})</Text></Text>
            <Text style={{ fontWeight: '600' }}>{parsePrice(r.price) === null ? '–' : eur(parsePrice(r.price)!)}</Text>
            <Icon name="next" color={colors.accent} size={18} />
          </Pressable>
        ))}
        {rows.length < maxRows
          ? <Button small title="Dodaj stavku" disabled={offered.length === 0} onPress={addRow} />
          : <Meta>Cjenik može imati najviše {maxRows} stavki.</Meta>}
      </Card> : null}

      {error?.form === current ? <Notice text={error.text} /> : null}
    </ScrollView>
    <View style={{ padding: 12, paddingHorizontal: 16, paddingBottom: Math.max(insets.bottom, 12), backgroundColor: '#fff', borderTopWidth: 1, borderTopColor: colors.border }}>
      <Button title={busy ? 'Spremanje…' : 'Spremi'} primary disabled={busy || !changed} onPress={() => { void save() }} />
    </View>
    </View>
  )
}
