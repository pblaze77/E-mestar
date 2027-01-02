import { useEffect, useState, type ReactNode } from 'react'
import { Alert, FlatList, Image, Modal, Pressable, StyleSheet, Text, useWindowDimensions, View } from 'react-native'
import { useSafeAreaInsets } from 'react-native-safe-area-context'
import { Directory, File, Paths } from 'expo-file-system'
import { ImageManipulator, SaveFormat } from 'expo-image-manipulator'
import * as ImagePicker from 'expo-image-picker'
import { api, API_URL, getAccessToken, post, type User, type WorkPhoto } from './api'
import { Button, colors, Meta } from './ui'
import { LinkButton } from './VisitBox'

export const MAX_PHOTOS = 3
export const MAX_WORKS = 12
const MAX_SIDE = 1600
const AVATAR_SIDE = 512

/** Smanjuje sliku na oko 1600 px i sprema je kao JPEG (i HEIC s iPhonea); novi zapis nema EXIF ni lokaciju. */
async function prepare(asset: ImagePicker.ImagePickerAsset): Promise<string> {
  const context = ImageManipulator.manipulate(asset.uri)
  if (Math.max(asset.width, asset.height) > MAX_SIDE)
    context.resize(asset.width >= asset.height ? { width: MAX_SIDE } : { height: MAX_SIDE })
  const image = await context.renderAsync()
  return (await image.saveAsync({ format: SaveFormat.JPEG, compress: 0.8 })).uri
}

/** Izrezuje sredinu slike u kvadrat za profilnu sliku. */
async function prepareAvatar({ uri, width, height }: ImagePicker.ImagePickerAsset): Promise<string> {
  const side = Math.min(width, height)
  const context = ImageManipulator.manipulate(uri)
  if (width !== height) context.crop({ originX: Math.floor((width - side) / 2), originY: Math.floor((height - side) / 2), width: side, height: side })
  if (side > AVATAR_SIDE) context.resize({ width: AVATAR_SIDE })
  const image = await context.renderAsync()
  return (await image.saveAsync({ format: SaveFormat.JPEG, compress: 0.85 })).uri
}

async function cameraAllowed(): Promise<boolean> {
  const permission = await ImagePicker.requestCameraPermissionsAsync()
  if (!permission.granted)
    Alert.alert('Kamera nije dopuštena', 'Dopuštenje za kameru možete uključiti u postavkama mobitela ili odaberite sliku iz galerije.')
  return permission.granted
}

/** Otvara kameru ili galeriju i vraća adrese pripremljenih slika. */
async function pick(source: 'camera' | 'gallery', free: number): Promise<string[]> {
  if (source === 'camera' && !await cameraAllowed()) return []
  const result = source === 'camera'
    ? await ImagePicker.launchCameraAsync({ mediaTypes: ['images'] })
    : await ImagePicker.launchImageLibraryAsync({ mediaTypes: ['images'], allowsMultipleSelection: free > 1, selectionLimit: free })
  if (result.canceled) return []
  // Jedna po jedna: dvanaest slika iz galerije odjednom zauzelo bi previše memorije.
  const uris: string[] = []
  for (const asset of result.assets.slice(0, free)) uris.push(await prepare(asset))
  return uris
}

export function uploadPhoto(jobId: number, uri: string) {
  const body = new FormData()
  // Expo fetch ne prima {uri, name, type}, nego objekt koji može pročitati sadržaj datoteke.
  body.append('file', new File(uri) as unknown as Blob)
  return api<{ id: number }>(`/jobs/${jobId}/photos`, { method: 'POST', body })
}

/** Šalje poruku i njezine slike jednim zahtjevom, pa se spremi sve ili ništa. */
export function sendPhotoMessage(jobId: number, recipientId: number, content: string, uris: string[]) {
  const body = new FormData()
  body.append('recipientId', String(recipientId))
  body.append('content', content)
  for (const uri of uris) body.append('files', new File(uri) as unknown as Blob)
  return api<{ id: number }>(`/jobs/${jobId}/messages/photos`, { method: 'POST', body })
}

export function uploadWork(uri: string) {
  const body = new FormData()
  body.append('file', new File(uri) as unknown as Blob)
  return api<WorkPhoto>('/contractors/me/works', { method: 'POST', body })
}

/** Recenzija i njezine slike idu jednim zahtjevom, pa se spremi sve ili ništa. */
export function sendReview(jobRequestId: number, rating: number, comment: string, uris: string[]) {
  if (uris.length === 0) return post('/contractors/reviews', { jobRequestId, rating, comment })
  const body = new FormData()
  body.append('jobRequestId', String(jobRequestId))
  body.append('rating', String(rating))
  body.append('comment', comment)
  for (const uri of uris) body.append('files', new File(uri) as unknown as Blob)
  return api('/contractors/reviews/photos', { method: 'POST', body })
}

/** Pita odakle su slike, pa javlja adrese pripremljenih. */
export function askForPhotos(free: number, onAdd: (uris: string[]) => void, title = 'Pošalji sliku') {
  async function add(source: 'camera' | 'gallery') {
    try {
      const uris = await pick(source, free)
      if (uris.length) onAdd(uris)
    } catch (e) {
      Alert.alert('Slika nije dodana', (e as Error).message)
    }
  }
  Alert.alert(title, undefined, [
    { text: 'Fotografiraj', onPress: () => { void add('camera') } },
    { text: 'Iz galerije', onPress: () => { void add('gallery') } },
    { text: 'Odustani', style: 'cancel' },
  ])
}

/** Otvara kameru ili galeriju i sprema novu profilnu sliku; null ako korisnik odustane. */
export async function changeAvatar(source: 'camera' | 'gallery'): Promise<User | null> {
  if (source === 'camera' && !await cameraAllowed()) return null
  const options: ImagePicker.ImagePickerOptions = { mediaTypes: ['images'], allowsEditing: true, aspect: [1, 1] }
  const result = source === 'camera'
    ? await ImagePicker.launchCameraAsync({ ...options, cameraType: ImagePicker.CameraType.front })
    : await ImagePicker.launchImageLibraryAsync(options)
  if (result.canceled) return null
  const body = new FormData()
  body.append('file', new File(await prepareAvatar(result.assets[0])) as unknown as Blob)
  return api<User>('/avatars', { method: 'POST', body })
}

export const deleteAvatar = () => api<User>('/avatars', { method: 'DELETE' })

/** Briše kopije slika koje su kamera, galerija i obrada ostavile na uređaju. Slike u galeriji korisnika se ne diraju. */
export function clearPhotoFiles() {
  for (const name of ['ImagePicker', 'ImageManipulator']) {
    try {
      const folder = new Directory(Paths.cache, name)
      if (folder.exists) folder.delete()
    } catch { /* privremene datoteke kasnije briše i sam sustav */ }
  }
}

export const deletePhoto = (id: number) => api<void>(`/photos/${id}`, { method: 'DELETE' })

/** Gumbi za fotografiranje i odabir iz galerije; uz wide dijele cijelu širinu. */
export function PhotoButtons({ count, max = MAX_PHOTOS, wide = false, onAdd }: { count: number; max?: number; wide?: boolean; onAdd: (uris: string[]) => void | Promise<void> }) {
  const [busy, setBusy] = useState(false)
  const free = max - count
  async function add(source: 'camera' | 'gallery') {
    setBusy(true)
    try {
      const uris = await pick(source, free)
      if (uris.length) await onAdd(uris)
    } catch (e) {
      Alert.alert('Fotografija nije dodana', (e as Error).message)
    } finally {
      setBusy(false)
    }
  }
  return (
    <View style={{ flexDirection: 'row', gap: 8, flexWrap: 'wrap' }}>
      <View style={wide && { flex: 1 }}><Button small={!wide} title="Fotografiraj" disabled={busy || free <= 0} onPress={() => { void add('camera') }} /></View>
      <View style={wide && { flex: 1 }}><Button small={!wide} title="Iz galerije" disabled={busy || free <= 0} onPress={() => { void add('gallery') }} /></View>
    </View>
  )
}

interface Source { uri: string; headers?: Record<string, string> }

/** Fotografije preko cijelog zaslona; povlačenjem se prelazi na sljedeću, a dodir zatvara. */
function Viewer({ sources, previews, captions, start, failed, onError, onClose }: {
  sources: Source[]; previews?: Source[]; captions?: string[]; start: number; failed: Record<number, boolean>; onError: (i: number) => void; onClose: () => void
}) {
  const { width, height } = useWindowDimensions()
  const insets = useSafeAreaInsets()
  const [index, setIndex] = useState(start)
  const full = height - insets.top - insets.bottom - (captions?.some(Boolean) ? 184 : 112) // opis stoji ispod slike, a ne preko nje
  return (
    <Modal visible transparent animationType="fade" onRequestClose={onClose}>
      <View style={p.full}>
        <FlatList horizontal pagingEnabled showsHorizontalScrollIndicator={false} data={sources} extraData={failed} keyExtractor={(_, i) => String(i)}
          initialScrollIndex={start} getItemLayout={(_, i) => ({ length: width, offset: width * i, index: i })} scrollEventThrottle={32}
          onScroll={e => { const i = Math.round(e.nativeEvent.contentOffset.x / width); if (sources[i]) setIndex(i) }}
          renderItem={({ item, index: i }) => (
            <Pressable accessibilityLabel={`${captions?.[i] || 'Fotografija'}, ${i + 1} od ${sources.length}. Zatvori`} onPress={onClose} style={{ width, height, justifyContent: 'center' }}>
              {failed[i]
                ? <Text style={p.viewerText}>Nije dostupna</Text>
                : (
                  <View>
                    {previews?.[i] ? <Image source={previews[i]} style={[StyleSheet.absoluteFill, { width, height: full }]} resizeMode="contain" /> : null}
                    <Image source={item} style={{ width, height: full }} resizeMode="contain" onError={() => onError(i)} />
                  </View>
                )}
            </Pressable>
          )} />
        <View pointerEvents="box-none" style={{ position: 'absolute', top: insets.top + 6, left: 0, right: 0, height: 44, justifyContent: 'center' }}>
          {sources.length > 1 ? <Text pointerEvents="none" style={p.viewerText}>{index + 1} od {sources.length}</Text> : null}
          <Pressable accessibilityRole="button" onPress={onClose} style={{ position: 'absolute', right: 4, height: 44, paddingHorizontal: 12, justifyContent: 'center' }}>
            <Text style={p.viewerText}>Zatvori</Text>
          </Pressable>
        </View>
        {captions?.[index] ? <Text pointerEvents="none" numberOfLines={2} style={[p.viewerText, { position: 'absolute', left: 24, right: 24, bottom: insets.bottom + 44 }]}>{captions[index]}</Text> : null}
        {sources.length > 1 ? (
          <View pointerEvents="none" style={{ position: 'absolute', bottom: insets.bottom + 24, left: 0, right: 0, flexDirection: 'row', justifyContent: 'center', gap: 8 }}>
            {sources.map((_, i) => <View key={i} style={{ width: 8, height: 8, borderRadius: 4, backgroundColor: i === index ? '#fff' : colors.muted }} />)}
          </View>
        ) : null}
      </View>
    </Modal>
  )
}

/** Red malih fotografija; dodir otvara pregled preko cijelog zaslona. previews su umanjene inačice, ako postoje. */
function Strip({ sources, previews, captions, label, size = 92, shown = sources.length, onPress, onRemove, renew }: {
  sources: Source[]; previews?: Source[]; label: string; size?: number; onRemove?: (i: number) => void
  captions?: string[]
  /** Koliko ih je u redu; preko cijelog zaslona listaju se sve. */
  shown?: number
  /** Umjesto pregleda preko cijelog zaslona. */
  onPress?: (i: number) => void
  /** Obnavlja token za slike s poslužitelja; vraća true ako je token nov, pa se slike učitavaju ponovno. */
  renew?: () => Promise<boolean>
}) {
  const [open, setOpen] = useState<number | null>(null)
  const [failed, setFailed] = useState<Record<string, boolean>>({})
  const box = [p.thumb, { width: size, height: size }]

  async function show(i: number) {
    await renew?.() // token je možda istekao otkad je zaslon otvoren
    setOpen(i)
  }
  async function onError(i: number) {
    if (await renew?.()) return
    setFailed(current => ({ ...current, [sources[i].uri]: true }))
  }

  return (
    <View style={p.strip}>
      {sources.slice(0, shown).map((source, i) => (
        <View key={source.uri}>
          <Pressable accessibilityRole="imagebutton" accessibilityLabel={captions?.[i] || `${label} ${i + 1}`} disabled={failed[source.uri] && !onPress} onPress={() => { if (onPress) onPress(i); else void show(i) }}>
            {failed[source.uri]
              ? <View style={[box, p.center]}><Meta>Nije dostupna</Meta></View>
              : <Image source={size <= 120 && previews ? previews[i] : source} style={box} onError={() => { void onError(i) }} />}
          </Pressable>
          {onRemove && (
            <Pressable accessibilityRole="button" accessibilityLabel={`Ukloni: ${label} ${i + 1}`} hitSlop={10} style={p.remove} onPress={() => onRemove(i)}>
              <Text style={p.removeText}>×</Text>
            </Pressable>
          )}
        </View>
      ))}
      {open !== null && sources[open] ? <Viewer sources={sources} previews={previews} captions={captions} start={open} failed={Object.fromEntries(sources.map((x, i) => [i, !!failed[x.uri]]))} onError={i => { void onError(i) }} onClose={() => setOpen(null)} /> : null}
    </View>
  )
}

/** Odabrane slike koje još nisu poslane. */
export function LocalPhotos({ uris, size, onRemove }: { uris: string[]; size?: number; onRemove?: (uri: string) => void }) {
  if (uris.length === 0) return null
  return <Strip sources={uris.map(uri => ({ uri }))} label="Odabrana fotografija" size={size} onRemove={onRemove && (i => onRemove(uris[i]))} />
}

/** Slike s poslužitelja traže prijavu, pa se uz adresu šalje token. */
function useServerPhotos(ids: number[], path: string) {
  const [token, setToken] = useState<string | null>(null)
  const key = ids.join(',')
  useEffect(() => {
    if (!key) return
    let current = true
    getAccessToken().then(t => { if (current) setToken(t) }, () => undefined) // bez veze ostaje prazno mjesto
    return () => { current = false }
  }, [key])

  async function renew() {
    const fresh = await getAccessToken()
    if (!fresh || fresh === token) return false
    setToken(fresh)
    return true
  }
  const from = (suffix: string) => token ? ids.map((id): Source => ({ uri: `${API_URL}/api${path}/${id}${suffix}`, headers: { Authorization: `Bearer ${token}` } })) : undefined
  return { sources: from(''), previews: from('/small'), renew }
}

/** Fotografije kvara ili slike iz razgovora. */
export function PhotoStrip({ ids, onRemove, path = '/photos', label = 'Fotografija kvara', size = 92 }: {
  ids: number[]; onRemove?: (id: number) => void; path?: string; label?: string; size?: number
}) {
  const { sources, previews, renew } = useServerPhotos(ids, path)
  if (ids.length === 0) return null
  // Mjesto za slike zauzeto je odmah, da sadržaj ne skoči kad stigne token.
  if (!sources) return <View style={p.strip}>{ids.map(id => <View key={id} style={[p.thumb, { width: size, height: size }]} />)}</View>
  return <Strip sources={sources} previews={previews} label={label} size={size} renew={renew} onRemove={onRemove && (i => onRemove(ids[i]))} />
}

/** Koliko se radova vidi prije „Prikaži svih”: dva reda. */
const WORKS_SHOWN = 6

/** Slike radova u karticama, tri u redu. Uz onPress se vide sve, a dodir ih ne povećava. */
export function WorkPhotos({ works, onPress }: { works: WorkPhoto[]; onPress?: (work: WorkPhoto) => void }) {
  const { width } = useWindowDimensions()
  const [all, setAll] = useState(!!onPress)
  const { sources, previews, renew } = useServerPhotos(works.map(w => w.id), '/works')
  if (works.length === 0) return null
  const size = Math.floor((width - 2 * (16 + 1 + 16) - 2 * 10) / 3) // razmak zaslona, rub i razmak kartice
  const shown = all ? works.length : Math.min(works.length, WORKS_SHOWN)
  return (
    <>
      {sources
        ? <Strip sources={sources} previews={previews} captions={works.map(w => w.caption)} label="Rad" size={size} shown={shown} renew={renew} onPress={onPress && (i => onPress(works[i]))} />
        : <View style={p.strip}>{works.slice(0, shown).map(w => <View key={w.id} style={[p.thumb, { width: size, height: size }]} />)}</View>}
      {works.length > WORKS_SHOWN && !onPress ? <LinkButton title={all ? 'Prikaži manje' : `Prikaži svih ${works.length}`} onPress={() => setAll(!all)} /> : null}
    </>
  )
}

/** Prva fotografija uz posao u popisu, s brojem ako ih je više; ako nije dostupna, zamjenjuje je ikona. */
export function JobThumb({ ids, size, fallback }: { ids: number[]; size: number; fallback: ReactNode }) {
  const { previews, renew } = useServerPhotos(ids.slice(0, 1), '/photos')
  const [failed, setFailed] = useState(false)
  if (ids.length === 0 || failed) return fallback
  return (
    <View>
      {previews
        ? <Image source={previews[0]} style={[p.thumb, { width: size, height: size }]} onError={() => { void renew().then(ok => { if (!ok) setFailed(true) }) }} />
        : <View style={[p.thumb, { width: size, height: size }]} />}
      {ids.length > 1 ? <Text style={p.count}>{ids.length}</Text> : null}
    </View>
  )
}

const p = StyleSheet.create({
  strip: { flexDirection: 'row', gap: 10, flexWrap: 'wrap' },
  thumb: { borderRadius: 12, backgroundColor: colors.grey },
  center: { alignItems: 'center', justifyContent: 'center' },
  remove: { position: 'absolute', top: 4, right: 4, width: 26, height: 26, borderRadius: 13, backgroundColor: 'rgba(20,23,31,0.75)', alignItems: 'center', justifyContent: 'center' },
  removeText: { color: '#fff', fontSize: 17, lineHeight: 20, fontWeight: '700' },
  full: { flex: 1, backgroundColor: '#0d0f14' },
  viewerText: { color: '#fff', textAlign: 'center', fontSize: 17, fontWeight: '600' },
  count: { position: 'absolute', right: 4, bottom: 4, overflow: 'hidden', borderRadius: 7, paddingHorizontal: 7, paddingVertical: 2, backgroundColor: 'rgba(20,23,31,0.78)', color: '#fff', fontSize: 12, fontWeight: '600' },
})
