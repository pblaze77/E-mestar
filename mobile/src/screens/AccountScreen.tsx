import { useState } from 'react'
import { Alert, Pressable, ScrollView, Switch, Text, View } from 'react-native'
import { useQueryClient } from '@tanstack/react-query'
import { put, type User } from '../api'
import { useAuth } from '../auth'
import { ChangePassword } from '../ChangePassword'
import { cities } from '../city'
import { ConfirmEmail } from '../ConfirmEmail'
import { DeleteAccount } from '../DeleteAccount'
import { successHaptic } from '../haptics'
import { changeAvatar, deleteAvatar } from '../photos'
import { Picker } from '../Picker'
import { Avatar, Button, Card, colors, Field, Meta, Notice, s } from '../ui'

/** Postavke klijenta i majstora: profilna slika, osobni podaci i odjava. */
export default function AccountScreen() {
  const { user, updateUser, logout } = useAuth()
  const qc = useQueryClient()
  const [edits, setEdits] = useState<Partial<Record<'firstName' | 'lastName' | 'email' | 'city' | 'phone', string>>>({})
  const jobEmailsLabel = `Šalji mi e-mail o novim ${user?.role === 'Client' ? 'ponudama' : 'poslovima'}`
  const [jobEmails, setJobEmails] = useState<boolean | null>(null) // null dok nije promijenjeno
  const [photoMsg, setPhotoMsg] = useState<{ ok: boolean; text: string } | null>(null)
  const [msg, setMsg] = useState<{ ok: boolean; text: string } | null>(null)
  const [busy, setBusy] = useState(false)
  if (!user) return null
  const name = `${user.firstName} ${user.lastName}`
  const isContractor = user.role === 'Contractor'
  const base = { firstName: user.firstName, lastName: user.lastName, email: user.email, city: user.city, phone: user.phone ?? '' }
  const form = { ...base, ...edits }
  const changed = (Object.keys(base) as (keyof typeof base)[]).some(k => form[k].trim() !== base[k])
    || (jobEmails !== null && jobEmails !== user.jobEmails)
  const set = (k: keyof typeof form) => (value: string) => { setEdits(e => ({ ...e, [k]: value })); setMsg(null) }

  async function run(action: () => Promise<User | null>, text: (saved: User) => string, show: typeof setMsg) {
    setBusy(true); setMsg(null); setPhotoMsg(null)
    try {
      const saved = await action()
      if (!saved) return null
      updateUser(saved)
      void qc.invalidateQueries() // ime i slika stoje i na popisima, uz ponude i u razgovorima
      successHaptic()
      show({ ok: true, text: text(saved) })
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
    if (!form.email.trim()) { setMsg({ ok: false, text: 'Upišite e-mail.' }); return }
    const pendingBefore = user?.pendingEmail
    const saved = await run(() => put<User>('/auth/me', { ...form, email: form.email.trim(), phone: form.phone.trim(), jobEmails: jobEmails ?? user?.jobEmails }), u =>
      u.pendingEmail && u.pendingEmail !== pendingBefore ? 'Podaci su spremljeni. Novi e-mail vrijedi kad ga potvrdite kodom na vrhu zaslona.' : 'Podaci su spremljeni.', setMsg)
    if (!saved) return
    setEdits({}); setJobEmails(null)
  }

  const pickPhoto = (source: 'camera' | 'gallery') => { void run(() => changeAvatar(source), () => 'Slika je spremljena.', setPhotoMsg) }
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
          {user.photoId ? <Button small title="Ukloni sliku" disabled={busy} onPress={() => { void run(deleteAvatar, () => 'Slika je uklonjena.', setPhotoMsg) }} /> : null}
        </View>
        {user.role === 'Admin' ? null : <Meta style={{ textAlign: 'center' }}>{isContractor ? 'Sliku vide klijenti na vašem profilu, uz ponude i u razgovorima.' : 'Sliku vide majstori u razgovorima.'}</Meta>}
      </View>
      {!user.emailConfirmed || user.pendingEmail ? (
        <Card>
          <Text style={s.h2}>{user.emailConfirmed ? 'Potvrdite novi e-mail' : 'Potvrdite e-mail'}</Text>
          <ConfirmEmail key={user.pendingEmail ?? user.email} />
        </Card>
      ) : null}
      {photoMsg ? <Notice text={photoMsg.text} ok={photoMsg.ok} /> : null}
      <Card>
        <Text style={s.h2}>Osobni podaci</Text>
        <Field label="Ime" value={form.firstName} onChangeText={set('firstName')} maxLength={100} autoCapitalize="words" autoComplete="given-name" textContentType="givenName" />
        <Field label="Prezime" value={form.lastName} onChangeText={set('lastName')} maxLength={100} autoCapitalize="words" autoComplete="family-name" textContentType="familyName" />
        <Field label="E-mail" value={form.email} onChangeText={set('email')} maxLength={200} keyboardType="email-address"
          autoCapitalize="none" autoCorrect={false} autoComplete="email" textContentType="emailAddress" />
        <Meta>Novu adresu trebate potvrditi kodom. Do tada vrijedi stara.</Meta>
        <View style={{ gap: 6 }}>
          <Text style={s.label}>Grad</Text>
          <Picker<string> title="Grad" icon="pin" value={form.city} placeholder="Odaberite grad" onChange={set('city')} items={cities.map(c => [c, c])} />
        </View>
        <Field label="Broj telefona" value={form.phone} onChangeText={set('phone')} maxLength={50} placeholder="npr. 091 234 5678"
          keyboardType="phone-pad" autoComplete="tel" textContentType="telephoneNumber" />
        <Meta>Nije obavezno. Drugi korisnici ga ne vide.</Meta>
        {user.role !== 'Admin' ? (
          <View style={s.row}>
            <Text style={[s.body, { flex: 1 }]}>{jobEmailsLabel}</Text>
            <Switch accessibilityLabel={jobEmailsLabel} value={jobEmails ?? user.jobEmails} trackColor={{ true: colors.accent }}
              onValueChange={v => { setJobEmails(v); setMsg(null) }} />
          </View>
        ) : null}
        {msg ? <Notice text={msg.text} ok={msg.ok} /> : null}
        <Button title={busy ? 'Spremanje…' : 'Spremi'} primary disabled={busy || !changed} onPress={() => { void save() }} />
      </Card>
      <ChangePassword />
      <Button title="Odjava" onPress={() => { void logout() }} />
      {user.role === 'Admin' ? null : <DeleteAccount />}
    </ScrollView>
  )
}
