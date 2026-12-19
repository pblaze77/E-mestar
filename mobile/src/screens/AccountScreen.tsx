import { useState } from 'react'
import { ScrollView, Text, View } from 'react-native'
import { put, type User } from '../api'
import { useAuth } from '../auth'
import { successHaptic } from '../haptics'
import { Avatar, Button, Card, Field, Meta, Notice, s } from '../ui'

/** Postavke klijenta i majstora: podaci računa, broj telefona i odjava. */
export default function AccountScreen() {
  const { user, city, updateUser, logout } = useAuth()
  const [phone, setPhone] = useState(user?.phone ?? '')
  const [msg, setMsg] = useState<{ ok: boolean; text: string } | null>(null)
  const [busy, setBusy] = useState(false)
  if (!user) return null
  const name = `${user.firstName} ${user.lastName}`

  async function save() {
    setBusy(true); setMsg(null)
    try {
      const saved = await put<User>('/auth/me', { phone: phone.trim() })
      updateUser(saved)
      setPhone(saved.phone ?? '')
      successHaptic()
      setMsg({ ok: true, text: saved.phone ? 'Broj telefona je spremljen.' : 'Broj telefona je uklonjen.' })
    } catch (e) {
      setMsg({ ok: false, text: (e as Error).message })
    } finally {
      setBusy(false)
    }
  }

  return (
    <ScrollView style={s.screen} contentContainerStyle={s.content} keyboardShouldPersistTaps="handled" automaticallyAdjustKeyboardInsets>
      <View style={{ alignItems: 'center', gap: 8, paddingVertical: 16 }}>
        <Avatar name={name} size={84} />
        <Text style={s.h1}>{name}</Text>
      </View>
      <Card>
        <View style={s.row}><Meta>E-mail</Meta><Text style={[s.body, { flexShrink: 1 }]}>{user.email}</Text></View>
        <View style={s.row}><Meta>Grad</Meta><Text style={s.body}>{user.role === 'Client' ? city : user.city}</Text></View>
      </Card>
      <Card>
        <Field label="Broj telefona" value={phone} onChangeText={setPhone} maxLength={50} placeholder="npr. 091 234 5678"
          keyboardType="phone-pad" autoComplete="tel" textContentType="telephoneNumber" />
        <Meta>Nije obavezno. Drugi korisnici ga ne vide.</Meta>
        {msg ? <Notice text={msg.text} ok={msg.ok} /> : null}
        <Button title={busy ? 'Spremanje…' : 'Spremi'} primary disabled={busy} onPress={() => { void save() }} />
      </Card>
      <Button title="Odjava" onPress={() => { void logout() }} />
    </ScrollView>
  )
}
