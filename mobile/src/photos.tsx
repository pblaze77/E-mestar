import { useEffect, useState } from 'react'
import { Alert, Image, Modal, Pressable, StyleSheet, Text, View } from 'react-native'
import { Directory, File, Paths } from 'expo-file-system'
import { ImageManipulator, SaveFormat } from 'expo-image-manipulator'
import * as ImagePicker from 'expo-image-picker'
import { api, API_URL, getAccessToken, type User } from './api'
import { Button, colors, Meta } from './ui'

export const MAX_PHOTOS = 3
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
  return Promise.all(result.assets.slice(0, free).map(prepare))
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

/** Pita odakle su slike, pa javlja adrese pripremljenih. */
export function askForPhotos(free: number, onAdd: (uris: string[]) => void) {
  async function add(source: 'camera' | 'gallery') {
    try {
      const uris = await pick(source, free)
      if (uris.length) onAdd(uris)
    } catch (e) {
      Alert.alert('Slika nije dodana', (e as Error).message)
    }
  }
  Alert.alert('Pošalji sliku', undefined, [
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

/** Gumbi za fotografiranje i odabir iz galerije. */
export function PhotoButtons({ count, onAdd }: { count: number; onAdd: (uris: string[]) => void | Promise<void> }) {
  const [busy, setBusy] = useState(false)
  const free = MAX_PHOTOS - count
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
      <Button small title="Fotografiraj" disabled={busy || free <= 0} onPress={() => { void add('camera') }} />
      <Button small title="Iz galerije" disabled={busy || free <= 0} onPress={() => { void add('gallery') }} />
    </View>
  )
}

function Thumb({ source, label, size = 92, onRemove, renew }: {
  source: { uri: string; headers?: Record<string, string> }; label: string; size?: number; onRemove?: () => void
  /** Obnavlja token za sliku s poslužitelja; vraća true ako je token nov, pa se slika učitava ponovno. */
  renew?: () => Promise<boolean>
}) {
  const [open, setOpen] = useState(false)
  const [failed, setFailed] = useState(false)
  const box = [p.thumb, { width: size, height: size }]

  async function show() {
    await renew?.() // token je možda istekao otkad je zaslon otvoren
    setOpen(true)
  }

  async function onError() {
    if (await renew?.()) return
    setFailed(true)
    setOpen(false)
  }

  return (
    <View>
      <Pressable accessibilityRole="imagebutton" accessibilityLabel={label} disabled={failed} onPress={() => { void show() }}>
        {failed
          ? <View style={[box, p.center]}><Meta>Nije dostupna</Meta></View>
          : <Image source={source} style={box} onError={() => { void onError() }} />}
      </Pressable>
      {onRemove && (
        <Pressable accessibilityRole="button" accessibilityLabel={`Ukloni: ${label}`} hitSlop={10} style={p.remove} onPress={onRemove}>
          <Text style={p.removeText}>×</Text>
        </Pressable>
      )}
      <Modal visible={open} transparent animationType="fade" onRequestClose={() => setOpen(false)}>
        <Pressable accessibilityLabel="Zatvori fotografiju" style={p.full} onPress={() => setOpen(false)}>
          <Image source={source} style={{ flex: 1 }} resizeMode="contain" onError={() => { void onError() }} />
          <Text style={p.close}>Dodirnite za zatvaranje</Text>
        </Pressable>
      </Modal>
    </View>
  )
}

/** Odabrane slike koje još nisu poslane. */
export function LocalPhotos({ uris, onRemove }: { uris: string[]; onRemove: (uri: string) => void }) {
  if (uris.length === 0) return null
  return (
    <View style={p.strip}>
      {uris.map((uri, i) => <Thumb key={uri} source={{ uri }} label={`Odabrana fotografija ${i + 1}`} onRemove={() => onRemove(uri)} />)}
    </View>
  )
}

/** Fotografije kvara ili slike iz razgovora s poslužitelja; traže prijavu pa se uz adresu šalje token. */
export function PhotoStrip({ ids, onRemove, path = '/photos', label = 'Fotografija kvara', size = 92 }: {
  ids: number[]; onRemove?: (id: number) => void; path?: string; label?: string; size?: number
}) {
  const [token, setToken] = useState<string | null>(null)
  const key = ids.join(',')
  useEffect(() => {
    if (!key) return
    let current = true
    void getAccessToken().then(t => { if (current) setToken(t) })
    return () => { current = false }
  }, [key])

  async function renew() {
    const fresh = await getAccessToken()
    if (!fresh || fresh === token) return false
    setToken(fresh)
    return true
  }

  if (ids.length === 0) return null
  // Mjesto za slike zauzeto je odmah, da sadržaj ne skoči kad stigne token.
  if (!token) return <View style={p.strip}>{ids.map(id => <View key={id} style={[p.thumb, { width: size, height: size }]} />)}</View>
  return (
    <View style={p.strip}>
      {ids.map((id, i) => (
        <Thumb key={id} size={size} label={`${label} ${i + 1}`} renew={renew} onRemove={onRemove && (() => onRemove(id))}
          source={{ uri: `${API_URL}/api${path}/${id}`, headers: { Authorization: `Bearer ${token}` } }} />
      ))}
    </View>
  )
}

const p = StyleSheet.create({
  strip: { flexDirection: 'row', gap: 10, flexWrap: 'wrap' },
  thumb: { borderRadius: 12, backgroundColor: colors.grey },
  center: { alignItems: 'center', justifyContent: 'center' },
  remove: { position: 'absolute', top: 4, right: 4, width: 26, height: 26, borderRadius: 13, backgroundColor: 'rgba(20,23,31,0.75)', alignItems: 'center', justifyContent: 'center' },
  removeText: { color: '#fff', fontSize: 17, lineHeight: 20, fontWeight: '700' },
  full: { flex: 1, backgroundColor: 'rgba(0,0,0,0.92)' },
  close: { color: '#fff', textAlign: 'center', paddingVertical: 24, fontSize: 15 },
})
