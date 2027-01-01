import { useEffect, useRef, useState, type ReactNode } from 'react'
import { AccessibilityInfo, ActivityIndicator, Animated, Image, Platform, Pressable, StyleSheet, Text, TextInput, View, type TextInputProps, type ViewProps, type ViewStyle } from 'react-native'
import Svg, { Circle, Path } from 'react-native-svg'
import { useQuery } from '@tanstack/react-query'
import { API_URL, eur, getOptional, initials, plural, type ContractorProfile, type PriceRange } from './api'
import { Scene, type SceneName } from './House'
import { Icon } from './icons'
import { nextHiddenPassword } from './password'

export const colors = {
  bg: '#f5f6f8', card: '#ffffff', text: '#14171f', muted: '#5b6270', border: '#e3e6eb', borderStrong: '#d5d9e0',
  accent: '#1d4ed8', accentSoft: '#e8eefc', ok: '#0f7a4a', okSoft: '#ddf1e6', warn: '#b45309', warnSoft: '#fdf1e3',
  danger: '#b91c1c', dangerSoft: '#fdecec', grey: '#eef0f3',
}

export function Card({ children, style, onLayout }: { children: ReactNode; style?: ViewStyle; onLayout?: ViewProps['onLayout'] }) {
  return <View onLayout={onLayout} style={[s.card, style]}>{children}</View>
}

type TagTone = 'accent' | 'ok' | 'warn' | 'grey'
const tagColors: Record<TagTone, [string, string]> = {
  accent: [colors.accentSoft, colors.accent], ok: [colors.okSoft, colors.ok], warn: [colors.warnSoft, colors.warn], grey: [colors.grey, colors.muted],
}
export function Tag({ children, tone = 'accent' }: { children: ReactNode; tone?: TagTone }) {
  const [bg, fg] = tagColors[tone]
  return <View><Text style={[s.tag, { backgroundColor: bg, color: fg }]}>{children}</Text></View>
}

export function Button({ title, onPress, primary, danger, small, disabled }: {
  title: string; onPress: () => void; primary?: boolean; danger?: boolean; small?: boolean; disabled?: boolean
}) {
  return (
    <Pressable accessibilityRole="button" onPress={onPress} disabled={disabled}
      style={({ pressed }) => [s.btn, small && s.btnSmall, primary && s.btnPrimary, danger && { borderColor: colors.danger }, (pressed || disabled) && { opacity: 0.6 }]}>
      <Text style={[s.btnText, primary && { color: '#fff' }, danger && { color: colors.danger }, small && { fontSize: 14 }]}>{title}</Text>
    </Pressable>
  )
}

export function Chip({ title, on, onPress }: { title: string; on: boolean; onPress: () => void }) {
  return (
    <Pressable accessibilityRole="button" accessibilityState={{ selected: on }} onPress={onPress} style={[s.chip, on && s.chipOn]}>
      <Text style={[s.chipText, on && { color: colors.accent, fontWeight: '600' }]}>{title}</Text>
    </Pressable>
  )
}

/** Tražilica iznad popisa. */
export function SearchField({ label, value, onChangeText }: { label: string; value: string; onChangeText: (value: string) => void }) {
  return (
    <View style={s.search}>
      <Icon name="search" color={colors.muted} size={20} />
      <TextInput
        accessibilityLabel={label} placeholder={label} placeholderTextColor={colors.muted} value={value} onChangeText={onChangeText}
        maxLength={100} autoCorrect={false} autoCapitalize="words" returnKeyType="search" clearButtonMode="while-editing" style={s.searchInput}
      />
    </View>
  )
}

/** Prekidač između dva prikaza istog popisa. */
export function Segments<T extends string>({ items, value, onChange }: {
  /** treći član je oznaka uz narančastu točku: što na toj kartici čeka korisnika */
  items: [T, string, string?][]; value: T; onChange: (value: T) => void
}) {
  return (
    <View style={s.segments}>
      {items.map(([v, label, waiting]) => (
        <Pressable key={v} accessibilityRole="button" accessibilityLabel={waiting ? `${label}, ${waiting}` : label} accessibilityState={{ selected: v === value }} onPress={() => onChange(v)}
          style={[s.segment, { flex: 1, flexDirection: 'row', gap: 7 }, v === value && { backgroundColor: '#fff' }]}>
          <Text style={[s.segmentText, v === value && { color: colors.text }]}>{label}</Text>
          {waiting ? <View style={{ width: 9, height: 9, borderRadius: 5, backgroundColor: '#d97706' }} /> : null}
        </Pressable>
      ))}
    </View>
  )
}

export function Field({ label, ...props }: TextInputProps & { label: string }) {
  return (
    <View style={{ gap: 6 }}>
      <Text style={s.label}>{label}</Text>
      <TextInput placeholderTextColor="#9aa1ad" {...props} style={[s.input, props.multiline && { height: 100, textAlignVertical: 'top', paddingTop: 10 }]} />
    </View>
  )
}

/** Polje za lozinku s ikonom koja prikazuje ili skriva upisano. */
export function PasswordField({ label, value, onChangeText, ...props }: Omit<TextInputProps, 'secureTextEntry' | 'value' | 'onChangeText'> & {
  label: string; value: string; onChangeText: (text: string) => void
}) {
  const [visible, setVisible] = useState(false)
  const latest = useRef(value)
  const key = useRef<string | null>(null)
  useEffect(() => { latest.current = value }, [value])

  function change(text: string) {
    const next = Platform.OS === 'ios' && !visible ? nextHiddenPassword(latest.current, text, key.current) : text
    key.current = null
    latest.current = next
    onChangeText(next)
  }

  return (
    <View style={{ gap: 6 }}>
      <Text style={s.label}>{label}</Text>
      <View>
        <TextInput accessibilityLabel={label} autoCapitalize="none" autoCorrect={false} {...props} value={value} onChangeText={change} secureTextEntry={!visible}
          onKeyPress={e => { key.current = e.nativeEvent.key }}
          style={[s.input, { paddingRight: 50 }]} />
        <Pressable accessibilityRole="button" accessibilityLabel={visible ? 'Sakrij lozinku' : 'Prikaži lozinku'} onPress={() => setVisible(!visible)}
          style={({ pressed }) => [s.eye, pressed && { opacity: 0.6 }]}>
          <Svg width={20} height={20} viewBox="0 0 24 24" fill="none" stroke={colors.muted} strokeWidth={2} strokeLinecap="round" strokeLinejoin="round">
            <Path d="M2 12s3.6-7 10-7 10 7 10 7-3.6 7-10 7-10-7-10-7z" />
            <Circle cx={12} cy={12} r={3} />
            {visible ? <Path d="M4 4l16 16" /> : null}
          </Svg>
        </Pressable>
      </View>
    </View>
  )
}

/** Kod iz e-maila, po jedno polje za znamenku. Unos je jedan i nevidljiv iznad polja, pa rade lijepljenje i prijedlog koda na tipkovnici. */
export function CodeField({ length, value, onChangeText, autoFocus }: { length: number; value: string; onChangeText: (code: string) => void; autoFocus?: boolean }) {
  const [focus, setFocus] = useState(false)
  return (
    <View>
      <View style={{ flexDirection: 'row', gap: length > 6 ? 6 : 8 }} accessibilityElementsHidden importantForAccessibility="no-hide-descendants">
        {Array.from({ length }, (_, i) => (
          <View key={i} style={[s.digit, focus && i === Math.min(value.length, length - 1) && { borderWidth: 2, borderColor: colors.accent }]}>
            <Text style={{ fontSize: length > 6 ? 24 : 28, fontWeight: '700', color: colors.text }}>{value[i] ?? ''}</Text>
          </View>
        ))}
      </View>
      <TextInput accessibilityLabel="Kod iz poruke" value={value} onChangeText={t => onChangeText(t.replace(/\D/g, '').slice(0, length))} autoFocus={autoFocus}
        keyboardType="number-pad" autoComplete="one-time-code" textContentType="oneTimeCode" caretHidden
        onFocus={() => setFocus(true)} onBlur={() => setFocus(false)} style={[StyleSheet.absoluteFill, { opacity: 0.02 }]} />
    </View>
  )
}

export function Notice({ text, ok }: { text: string; ok?: boolean }) {
  return <Text accessibilityLiveRegion="polite" style={[s.notice, ok ? { backgroundColor: colors.okSoft, color: colors.ok } : { backgroundColor: colors.dangerSoft, color: colors.danger }]}>{text}</Text>
}

export function Loading() {
  return <View style={{ padding: 32 }}><ActivityIndicator color={colors.accent} /></View>
}

/** Obrisi sadržaja koji se učitava, istog rasporeda kao gotov popis. Pojave se tek nakon kratke stanke, da brz odgovor ne zatreperi. */
export function Skeleton({ kind }: { kind: 'cards' | 'people' | 'rows' }) {
  const opacity = useRef(new Animated.Value(0)).current
  useEffect(() => {
    const to = (toValue: number, duration: number) => Animated.timing(opacity, { toValue, duration, useNativeDriver: Platform.OS !== 'web' })
    const pulse = Animated.loop(Animated.sequence([to(0.5, 800), to(1, 800)]))
    let stopped = false
    const timer = setTimeout(() => to(1, 200).start(async () => {
      if (!await AccessibilityInfo.isReduceMotionEnabled() && !stopped) pulse.start()
    }), 150)
    return () => { stopped = true; clearTimeout(timer); pulse.stop() }
  }, [opacity])
  const bar = (width: `${number}%`, height = 14) => <View style={{ width, height, borderRadius: 6, backgroundColor: '#e3e7ed' }} />
  const picture = kind === 'cards' ? { size: 50, radius: 14 } : { size: kind === 'rows' ? 52 : 56, radius: 28 }
  const line = (
    <View style={{ flexDirection: 'row', gap: 12, alignItems: 'center' }}>
      <View style={{ width: picture.size, height: picture.size, borderRadius: picture.radius, backgroundColor: '#e3e7ed' }} />
      <View style={{ flex: 1, gap: 9 }}>{bar('70%', 16)}{bar('50%', 12)}{kind === 'rows' ? null : bar('36%', 12)}</View>
    </View>
  )
  return (
    <Animated.View accessible accessibilityRole="progressbar" accessibilityLabel="Učitavanje" style={{ opacity, gap: kind === 'rows' ? 0 : 12 }}>
      {Array.from({ length: kind === 'rows' ? 7 : 5 }, (_, n) => kind === 'rows'
        ? <View key={n} style={{ paddingVertical: 14, paddingHorizontal: 16, borderBottomWidth: 1, borderBottomColor: colors.border }}>{line}</View>
        : <Card key={n}>{line}{kind === 'cards' ? <View style={[s.row, { marginTop: 4 }]}>{bar('34%', 12)}{bar('20%', 12)}</View> : null}</Card>)}
    </Animated.View>
  )
}

/** Podnožje popisa koji se učitava u dijelovima. */
export function ListFooter({ list }: { list: { isFetchingNextPage: boolean; isFetchNextPageError: boolean; fetchNextPage: () => unknown } }) {
  if (list.isFetchingNextPage) return <Loading />
  if (list.isFetchNextPageError) return <Button small title="Učitavanje nije uspjelo. Pokušajte ponovno" onPress={() => { list.fetchNextPage() }} />
  return null
}

export function Empty({ text }: { text: string }) {
  return <Text style={s.empty}>{text}</Text>
}

/** Prazan cijeli zaslon: što će se ovdje pojaviti i što korisnik može učiniti. */
export function EmptyScreen({ scene, title, text, action, onPress }: { scene: SceneName; title: string; text: string; action?: string; onPress?: () => void }) {
  return (
    <View style={{ alignItems: 'center', gap: 8, paddingTop: 40, paddingBottom: 24, paddingHorizontal: 16 }}>
      <Scene name={scene} height={116} />
      <Text style={{ fontSize: 22, fontWeight: '800', letterSpacing: -0.4, color: colors.text, textAlign: 'center', marginTop: 14 }}>{title}</Text>
      <Text style={{ fontSize: 16, lineHeight: 23, color: colors.muted, textAlign: 'center', marginBottom: 10 }}>{text}</Text>
      {action && onPress ? <Button title={action} primary onPress={onPress} /> : null}
    </View>
  )
}

/** Profilna slika, a bez nje (ili ako se ne učita) inicijali. */
export function Avatar({ name, photoId, size = 44 }: { name: string; photoId?: string | null; size?: number }) {
  const [failed, setFailed] = useState<string>()
  const shape = { width: size, height: size, borderRadius: size / 2 }
  if (photoId && photoId !== failed)
    return <Image accessible={false} source={{ uri: `${API_URL}/api/avatars/${photoId}` }} style={[s.avatar, shape]} onError={() => setFailed(photoId)} />
  return (
    <View style={[s.avatar, shape]}>
      <Text style={{ color: '#3a404c', fontWeight: '700', fontSize: size / 2.8 }}>{initials(name)}</Text>
    </View>
  )
}

export function Meta({ children, style }: { children: ReactNode; style?: object }) {
  return <Text style={[s.meta, style]}>{children}</Text>
}

export function usePriceRange(categoryId: number | undefined, city?: string, excludeJobId?: number) {
  const params = new URLSearchParams()
  if (categoryId) params.set('categoryId', String(categoryId))
  if (city) params.set('city', city)
  if (excludeJobId) params.set('excludeJobId', String(excludeJobId))
  return useQuery({
    queryKey: ['price-range', params.toString()],
    queryFn: () => getOptional<PriceRange>(`/prices/range?${params}`),
    enabled: !!categoryId,
  })
}

export type PricePosition = 'below' | 'within' | 'above'
export const pricePosition = (price: number, r: PriceRange): PricePosition =>
  price < r.low ? 'below' : price > r.high ? 'above' : 'within'
export const positionLabel: Record<PricePosition, string> = { below: 'ispod uobičajenog', within: 'uobičajena cijena', above: 'iznad uobičajenog' }

/** Uobičajeni raspon cijena iz dosadašnjih ponuda na platformi. */
export function PriceRangeBox({ range, compact = false }: { range: PriceRange | null | undefined; compact?: boolean }) {
  if (range === undefined) return null
  if (range === null) return <Meta>Za ovu vrstu posla još nema dovoljno ponuda za usporedbu cijena.</Meta>
  if (compact) return (
    <View style={{ gap: 2 }}>
      <View style={s.row}><Text style={{ fontSize: 15, color: colors.muted }}>Uobičajena cijena</Text><Text style={{ fontSize: 18, fontWeight: '700', color: colors.text }}>{eur(range.low)} – {eur(range.high)}</Text></View>
      <Meta>Iz {range.sampleSize} {plural(range.sampleSize, 'ponude', 'ponude', 'ponuda')} za „{range.category}” {range.cityOnly ? `u mjestu ${range.city}` : 'na cijeloj platformi'}</Meta>
    </View>
  )
  const pct = (v: number) => (range.max === range.min ? 50 : ((v - range.min) / (range.max - range.min)) * 100)
  return (
    <View style={{ gap: 6 }}>
      <View style={s.row}>
        <Meta>Uobičajena cijena</Meta>
        <Text style={{ fontWeight: '700', fontSize: 16 }}>{eur(range.low)} – {eur(range.high)}</Text>
      </View>
      <View style={s.bar}>
        <View style={[s.barFill, { left: `${pct(range.low)}%`, width: `${pct(range.high) - pct(range.low)}%` }]} />
        <View style={[s.barMedian, { left: `${pct(range.median)}%` }]} />
      </View>
      <View style={s.row}><Meta>{eur(range.min)}</Meta><Meta>medijan {eur(range.median)}</Meta><Meta>{eur(range.max)}</Meta></View>
      <Meta>Iz {range.sampleSize} {plural(range.sampleSize, 'ponude', 'ponude', 'ponuda')} za „{range.category}” {range.cityOnly ? `u mjestu ${range.city}` : 'na cijeloj platformi'}.</Meta>
    </View>
  )
}

export function AvailabilityTag({ p }: { p: ContractorProfile }) {
  if (p.isAvailableToday) return <Tag tone="ok">Dostupan danas</Tag>
  if (p.nextAvailableDay) {
    const [, m, d] = p.nextAvailableDay.split('-')
    return <Tag tone="grey">Dostupan od {Number(d)}. {Number(m)}.</Tag>
  }
  return <Tag tone="grey">Dostupnost nije navedena</Tag>
}

export const s = StyleSheet.create({
  screen: { flex: 1, backgroundColor: colors.bg },
  content: { padding: 16, gap: 12, paddingBottom: 40 },
  card: { backgroundColor: colors.card, borderColor: colors.border, borderWidth: 1, borderRadius: 16, padding: 16, gap: 10 },
  h1: { fontSize: 24, fontWeight: '700', color: colors.text },
  h2: { fontSize: 18, fontWeight: '700', color: colors.text },
  h3: { fontSize: 17, fontWeight: '700', color: colors.text },
  body: { fontSize: 15, lineHeight: 21, color: '#3a404c' },
  meta: { fontSize: 14, color: colors.muted },
  row: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: 8 },
  wrap: { flexDirection: 'row', flexWrap: 'wrap', gap: 8 },
  tag: { alignSelf: 'flex-start', fontSize: 13, fontWeight: '600', paddingVertical: 4, paddingHorizontal: 10, borderRadius: 10, overflow: 'hidden' },
  btn: { height: 50, paddingHorizontal: 18, borderRadius: 12, borderWidth: 1, borderColor: colors.borderStrong, backgroundColor: colors.card, alignItems: 'center', justifyContent: 'center' },
  btnSmall: { height: 44, paddingHorizontal: 14 },
  btnPrimary: { backgroundColor: colors.accent, borderColor: colors.accent },
  btnText: { fontSize: 15, fontWeight: '600', color: colors.text },
  search: { flexDirection: 'row', alignItems: 'center', gap: 10, height: 48, paddingHorizontal: 14, borderRadius: 14, borderWidth: 1, borderColor: colors.borderStrong, backgroundColor: colors.card },
  searchInput: { flex: 1, height: 46, fontSize: 16, color: colors.text },
  chip: { height: 44, paddingHorizontal: 16, borderRadius: 22, borderWidth: 1, borderColor: colors.borderStrong, backgroundColor: '#fff', justifyContent: 'center' },
  chipOn: { borderWidth: 2, borderColor: colors.accent, backgroundColor: colors.accentSoft },
  chipText: { fontSize: 14, color: colors.text },
  segments: { flexDirection: 'row', backgroundColor: '#e5e8ed', borderRadius: 13, padding: 3 },
  segment: { height: 44, paddingHorizontal: 14, borderRadius: 10, alignItems: 'center', justifyContent: 'center' },
  segmentText: { fontSize: 15, fontWeight: '600', color: colors.muted },
  label: { fontSize: 14, fontWeight: '600', color: colors.muted },
  input: { height: 50, borderRadius: 12, borderWidth: 1, borderColor: colors.borderStrong, backgroundColor: '#fff', paddingHorizontal: 14, fontSize: 16, color: colors.text },
  digit: { flex: 1, height: 62, borderRadius: 14, borderWidth: 1, borderColor: colors.borderStrong, backgroundColor: '#fff', alignItems: 'center', justifyContent: 'center' },
  eye: { position: 'absolute', top: 0, bottom: 0, right: 0, width: 48, alignItems: 'center', justifyContent: 'center' },
  notice: { borderRadius: 12, padding: 12, fontSize: 14, overflow: 'hidden' },
  empty: { color: colors.muted, padding: 28, textAlign: 'center', backgroundColor: colors.card, borderWidth: 1, borderStyle: 'dashed', borderColor: colors.borderStrong, borderRadius: 16 },
  avatar: { backgroundColor: '#e5e8ed', alignItems: 'center', justifyContent: 'center' },
  bar: { height: 10, borderRadius: 5, backgroundColor: colors.grey },
  barFill: { position: 'absolute', top: 0, bottom: 0, borderRadius: 5, backgroundColor: '#b9cbf5' },
  barMedian: { position: 'absolute', top: -3, width: 3, height: 16, borderRadius: 2, backgroundColor: colors.accent },
  price: { fontSize: 28, fontWeight: '800', letterSpacing: -0.6, color: colors.text },
})
