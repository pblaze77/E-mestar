import { useState } from 'react'
import { Alert, Pressable, ScrollView, Text, View } from 'react-native'
import { useQueryClient } from '@tanstack/react-query'
import { put, type User } from '../api'
import { useAuth } from '../auth'
import { cities } from '../city'
import { successHaptic } from '../haptics'
import { changeAvatar, deleteAvatar } from '../photos'
import { Avatar, Button, Card, Chip, Field, Meta, Notice, s } from '../ui'

const formOf = (u: User | null) => ({ firstName: u?.firstName ?? '', lastName: u?.lastName ?? '', city: u?.city ?? '', phone: u?.phone ?? '' })

/** Postavke klijenta i majstora: profilna slika, osobni podaci i odjava. */
export default function AccountScreen() {
  const { user, city, updateUser, logout } = useAuth()
  const qc = useQueryClient()
  const [form, setForm] = useState(() => formOf(user))
  const [photoMsg, setPhotoMsg] = useState<{ ok: boolean; text: string } | null>(null)
  const [msg, setMsg] = useState<{ ok: boolean; text: string } | null>(null)
  const [busy, setBusy] = useState(false)
  if (!user) return null
  const name = `${user.firstName} ${user.lastName}`
  const isContractor = user.role === 'Contractor'
  const set = (k: keyof typeof form) => (value: string) => setForm(f => ({ ...f, [k]: value }))

  async function run(action: () => Promise<User | null>, text: string, show: typeof setMsg) {
    setBusy(true); setMsg(null); setPhotoMsg(null)
    try {
      const saved = await action()
      if (!saved) return null
      updateUser(saved)
      void qc.invalidateQueries() // ime i slika stoje i na popisima, uz ponude i u razgovorima
      successHaptic()
      show({ ok: true, text })
      return saved
    } catch (e) {
      show({ ok: false, text: (e as Error).message })
      return null
    } finally {
      setBusy(false)
    }
  }

  async function save() {
    if (!form.firstName.trim() || !form.lastName.trim()) { setMsg({ ok: false, text: 'Upišite ime i prezime.' }); return }
    const { city: contractorCity, ...rest } = form
    // klijent grad bira u zaglavlju
    const saved = await run(() => put<User>('/auth/me', { ...rest, phone: form.phone.trim(), ...(isContractor && { city: contractorCity }) }), 'Podaci su spremljeni.', setMsg)
    if (saved) setForm(formOf(saved))
  }

  const pickPhoto = (source: 'camera' | 'gallery') => { void run(() => changeAvatar(source), 'Slika je spremljena.', setPhotoMsg) }
  const choosePhoto = () => Alert.alert('Profilna slika', undefined, [
    { text: 'Fotografiraj', onPress: () => pickPhoto('camera') },
    { text: 'Iz galerije', onPress: () => pickPhoto('gallery') },
    { text: 'Odustani', style: 'cancel' },
  ])

  return (
    <ScrollView style={s.screen} contentContainerStyle={s.content} keyboardShouldPersistTaps="handled" automaticallyAdjustKeyboardInsets>
      <View style={{ alignItems: 'center', gap: 10, paddingVertical: 16 }}>
        <Pressable accessibilityRole="button" accessibilityLabel={user.photoId ? 'Promijeni profilnu sliku' : 'Dodaj profilnu sliku'} disabled={busy} onPress={choosePhoto}>
          <Avatar name={name} photoId={user.photoId} size={96} />
        </Pressable>
        <Text style={s.h1}>{name}</Text>
        <View style={{ flexDirection: 'row', gap: 8 }}>
          <Button small title={user.photoId ? 'Promijeni sliku' : 'Dodaj sliku'} disabled={busy} onPress={choosePhoto} />
          {user.photoId ? <Button small title="Ukloni sliku" disabled={busy} onPress={() => { void run(deleteAvatar, 'Slika je uklonjena.', setPhotoMsg) }} /> : null}
        </View>
        <Meta style={{ textAlign: 'center' }}>{isContractor ? 'Sliku vide klijenti na vašem profilu, uz ponude i u razgovorima.' : 'Sliku vide majstori u razgovorima.'}</Meta>
      </View>
      {photoMsg ? <Notice text={photoMsg.text} ok={photoMsg.ok} /> : null}
      <Card>
        <Text style={s.h2}>Osobni podaci</Text>
        <Field label="Ime" value={form.firstName} onChangeText={set('firstName')} maxLength={100} autoCapitalize="words" autoComplete="given-name" textContentType="givenName" />
        <Field label="Prezime" value={form.lastName} onChangeText={set('lastName')} maxLength={100} autoCapitalize="words" autoComplete="family-name" textContentType="familyName" />
        {isContractor && (
          <View style={{ gap: 6 }}>
            <Text style={s.label}>Grad</Text>
            <View style={s.wrap}>{cities.map(c => <Chip key={c} title={c} on={form.city === c} onPress={() => set('city')(c)} />)}</View>
          </View>
        )}
        <Field label="Broj telefona" value={form.phone} onChangeText={set('phone')} maxLength={50} placeholder="npr. 091 234 5678"
          keyboardType="phone-pad" autoComplete="tel" textContentType="telephoneNumber" />
        <Meta>Nije obavezno. Drugi korisnici ga ne vide.</Meta>
        {msg ? <Notice text={msg.text} ok={msg.ok} /> : null}
        <Button title={busy ? 'Spremanje…' : 'Spremi'} primary disabled={busy} onPress={() => { void save() }} />
      </Card>
      <Card>
        <View style={s.row}><Meta>E-mail</Meta><Text style={[s.body, { flexShrink: 1 }]}>{user.email}</Text></View>
        {!isContractor && <View style={s.row}><Meta>Grad</Meta><Text style={s.body}>{city}</Text></View>}
      </Card>
      <Button title="Odjava" onPress={() => { void logout() }} />
    </ScrollView>
  )
}
