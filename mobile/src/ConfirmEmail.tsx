import { useEffect, useState } from 'react'
import { Text, View } from 'react-native'
import { api, post, put, type User } from './api'
import { useAuth } from './auth'
import { successHaptic } from './haptics'
import { Button, Field, Meta, Notice, s } from './ui'

/** Upis koda za potvrdu e-maila, pri registraciji i nakon promjene adrese. */
export function ConfirmEmail() {
  const { user, updateUser } = useAuth()
  const [code, setCode] = useState('')
  const [newEmail, setNewEmail] = useState<string | null>(null)
  const [msg, setMsg] = useState<{ ok: boolean; text: string } | null>(null)
  const [busy, setBusy] = useState(false)

  // Adresa je možda već potvrđena na drugom uređaju.
  useEffect(() => { api<User>('/auth/me').then(updateUser).catch(() => {}) }, [updateUser])
  if (!user) return null
  const { firstName, lastName, phone } = user

  async function run(action: () => Promise<User>, done?: (u: User) => void) {
    setBusy(true); setMsg(null)
    try {
      const saved = await action()
      successHaptic()
      done?.(saved)
      updateUser(saved)
    } catch (e) {
      setMsg({ ok: false, text: (e as Error).message })
    } finally {
      setBusy(false)
    }
  }
  const sent = (u: User) => { setCode(''); setMsg({ ok: true, text: `Novi kod je poslan na ${u.pendingEmail ?? u.email}.` }) }

  return (
    <View style={{ gap: 12 }}>
      <Text style={s.body}>Poslali smo kod od šest znamenki na <Text style={{ fontWeight: '700' }}>{user.pendingEmail ?? user.email}</Text>.</Text>
      <Meta>Ako ga ne vidite, provjerite i neželjenu poštu.</Meta>
      {msg ? <Notice text={msg.text} ok={msg.ok} /> : null}
      {newEmail === null ? (
        <>
          <Field label="Kod iz poruke" value={code} onChangeText={t => setCode(t.replace(/\D/g, ''))} maxLength={6} keyboardType="number-pad"
            autoComplete="one-time-code" textContentType="oneTimeCode" />
          <Button title="Potvrdi" primary disabled={busy || code.length !== 6} onPress={() => { void run(() => post<User>('/auth/me/email/confirm', { code })) }} />
          <View style={s.wrap}>
            <Button small title="Pošalji novi kod" disabled={busy} onPress={() => { void run(() => post<User>('/auth/me/email/code'), sent) }} />
            {user.emailConfirmed
              ? <Button small title="Odustani od promjene" disabled={busy} onPress={() => { void run(() => api<User>('/auth/me/email', { method: 'DELETE' })) }} />
              : <Button small title="Pogrešna adresa?" disabled={busy} onPress={() => { setMsg(null); setNewEmail('') }} />}
          </View>
        </>
      ) : (
        <>
          <Field label="Ispravan e-mail" value={newEmail} onChangeText={setNewEmail} maxLength={200} keyboardType="email-address"
            autoCapitalize="none" autoCorrect={false} autoComplete="email" textContentType="emailAddress" />
          <Button title="Pošalji kod" primary disabled={busy || !newEmail.trim()}
            onPress={() => { void run(() => put<User>('/auth/me', { firstName, lastName, phone, email: newEmail.trim() }), u => { setNewEmail(null); sent(u) }) }} />
          <Button title="Natrag" disabled={busy} onPress={() => setNewEmail(null)} />
        </>
      )}
    </View>
  )
}
