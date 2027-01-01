import { useEffect, useRef, useState } from 'react'
import { Alert, Pressable, ScrollView, Switch, Text, View, type LayoutChangeEvent, type ScrollViewInstance } from 'react-native'
import type { NativeStackScreenProps } from '@react-navigation/native-stack'
import { usePreventRemove, useNavigation } from '@react-navigation/native'
import { useQuery, useQueryClient } from '@tanstack/react-query'
import {
  api, dateHr, dayShort, eur, OTHER_MAX, OTHER_SERVICE, put, todayIso, unitLabel,
  type Category, type ContractorProfile, type PriceUnit,
} from '../api'
import { Calendar } from '../Calendar'
import { successHaptic } from '../haptics'
import { Icon, ServiceIcon } from '../icons'
import type { RootStackParamList } from '../navigation'
import { Button, Card, Chip, colors, Field, Loading, Meta, Notice, s } from '../ui'

interface PriceRow { key: number; categoryId: number; name: string; unit: PriceUnit; price: string }

const maxRows = 40
const priceText = (n: number | null) => n === null ? '' : String(n).replace('.', ',')
/** Iznos s najviše dvije decimale, uz zarez ili točku; null ako nije ispravan. */
const parsePrice = (text: string) => /^\d+([.,]\d{1,2})?$/.test(text.trim()) ? Number(text.trim().replace(',', '.')) : null
const isEmptyRow = (r: PriceRow) => !r.name.trim() && !r.price.trim()

/** Uređivanje profila majstora: opis, usluge, dostupnost i cjenik. */
export default function EditProfileScreen({ route }: NativeStackScreenProps<RootStackParamList, 'EditProfile'>) {
  // Zaseban ključ bez predmemorije: obrazac se uvijek puni svježim podacima, a ne onima od prije izmjene na webu.
  const profile = useQuery({ queryKey: ['contractor', 'me', 'edit'], queryFn: () => api<ContractorProfile>('/contractors/me'), gcTime: 0 })
  const categories = useQuery({ queryKey: ['categories'], queryFn: () => api<Category[]>('/categories') })
  if (profile.data && categories.data) return <ProfileForm profile={profile.data} categories={categories.data} section={route.params?.section} />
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
function ProfileForm({ profile, categories, section }: { profile: ContractorProfile; categories: Category[]; section?: 'services' | 'prices' }) {
  const qc = useQueryClient()
  const nav = useNavigation()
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
  const scroll = useRef<ScrollViewInstance>(null)
  const jump = useRef<{ y?: number; ready?: boolean; done?: boolean }>({})
  /** Jednom, kad su poznati i položaj traženog dijela i visina sadržaja, čiji redoslijed nije zajamčen. */
  function jumpTo(part: { y?: number; ready?: boolean }) {
    const j = Object.assign(jump.current, part)
    if (j.done || j.y === undefined || !j.ready) return
    j.done = true
    scroll.current?.scrollTo({ y: j.y - 12, animated: false })
  }
  const place = (name: typeof section) => name === section ? (e: LayoutChangeEvent) => jumpTo({ y: e.nativeEvent.layout.y }) : undefined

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
    <ScrollView ref={scroll} onContentSizeChange={() => jumpTo({ ready: true })} style={s.screen} contentContainerStyle={s.content} keyboardShouldPersistTaps="handled" automaticallyAdjustKeyboardInsets>
      <Card>
        <Text style={s.h2}>O meni</Text>
        <Field label="Opis" value={bio} onChangeText={setBio} maxLength={1000} multiline placeholder="Čime se bavite i po čemu ste dobri" />
        <Field label="Područje rada" value={area} onChangeText={setArea} maxLength={200} placeholder="npr. Zagreb i okolica" />
        <Field label="Godine iskustva" value={years} onChangeText={setYears} maxLength={2} keyboardType="number-pad" />
      </Card>

      <Card onLayout={place('services')}>
        <Text style={s.h2}>Usluge</Text>
        <Meta>Klijenti vas nalaze prema odabranim uslugama. Okvirna cijena nije obavezna.</Meta>
        {categories.map(c => {
          const on = c.id in prices
          return (
            <View key={c.id} style={{ gap: 8 }}>
              <Pressable accessibilityRole="checkbox" accessibilityLabel={c.name} accessibilityState={{ checked: on }} onPress={() => toggleService(c)}
                style={[s.row, { minHeight: 52, padding: 8, borderRadius: 12, borderWidth: on ? 2 : 1, margin: on ? 0 : 1, borderColor: on ? colors.accent : colors.borderStrong }]}>
                <ServiceIcon name={c.name} size={34} />
                <Text style={[s.h3, { flex: 1 }]}>{c.name}</Text>
                <Text style={{ width: 24, fontSize: 18, fontWeight: '700', color: colors.accent }}>{on ? '✓' : ''}</Text>
              </Pressable>
              {on && c.id === OTHER_SERVICE ? <Field label="Što radite" value={other} onChangeText={setOther} maxLength={OTHER_MAX} autoCapitalize="sentences" placeholder="npr. Bravar" /> : null}
              {on ? <Field label="Cijena od (€)" accessibilityLabel={`Cijena od za ${c.name}`} value={prices[c.id]}
                onChangeText={text => setPrices(p => ({ ...p, [c.id]: text }))} keyboardType="decimal-pad" maxLength={9} placeholder="po dogovoru" /> : null}
            </View>
          )
        })}
      </Card>

      <Card>
        <Text style={s.h2}>Dostupnost</Text>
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
      </Card>

      <Card onLayout={place('prices')}>
        <Text style={s.h2}>Cjenik</Text>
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
      </Card>

      {error?.form === current ? <Notice text={error.text} /> : null}
      <Button title={busy ? 'Spremanje…' : 'Spremi'} primary disabled={busy || !changed} onPress={() => { void save() }} />
    </ScrollView>
  )
}
