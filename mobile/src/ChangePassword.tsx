import { useState } from 'react'
import { Text, View } from 'react-native'
import { put, session, type AuthResponse } from './api'
import { successHaptic } from './haptics'
import { MIN_PASSWORD } from './password'
import { Button, Card, Notice, PasswordField, s } from './ui'

/** Promjena lozinke u postavkama. Ostali uređaji se odjavljuju, a ovaj dobiva novu sesiju. */
export function ChangePassword() {
  const [open, setOpen] = useState(false)
  const [currentPassword, setCurrent] = useState('')
  const [newPassword, setNext] = useState('')
  const [msg, setMsg] = useState<{ ok: boolean; text: string } | null>(null)
  const [busy, setBusy] = useState(false)

  function close() { setOpen(false); setCurrent(''); setNext('') }

  async function submit() {
    if (newPassword.length < MIN_PASSWORD) { setMsg({ ok: false, text: `Nova lozinka mora imati najmanje ${MIN_PASSWORD} znakova.` }); return }
    setBusy(true); setMsg(null)
    try {
      await session.set(await put<AuthResponse>('/auth/me/password', { currentPassword, newPassword }))
      successHaptic()
      close()
      setMsg({ ok: true, text: 'Lozinka je promijenjena. Na ostalim uređajima trebate se ponovno prijaviti.' })
    } catch (e) {
      setMsg({ ok: false, text: (e as Error).message })
    } finally {
      setBusy(false)
    }
  }

  return (
    <Card>
      <Text style={s.h2}>Lozinka</Text>
      {open ? (
        <>
          <PasswordField label="Trenutačna lozinka" value={currentPassword} onChangeText={setCurrent} autoComplete="current-password" />
          <PasswordField label={`Nova lozinka (najmanje ${MIN_PASSWORD} znakova)`} value={newPassword} onChangeText={setNext} autoComplete="new-password" />
        </>
      ) : null}
      {msg ? <Notice text={msg.text} ok={msg.ok} /> : null}
      {open ? (
        <View style={{ gap: 10 }}>
          <Button title={busy ? 'Promjena…' : 'Promijeni'} primary disabled={busy || !currentPassword || !newPassword} onPress={() => { void submit() }} />
          <Button title="Odustani" disabled={busy} onPress={() => { close(); setMsg(null) }} />
        </View>
      ) : <Button title="Promijeni lozinku" onPress={() => { setMsg(null); setOpen(true) }} />}
    </Card>
  )
}
