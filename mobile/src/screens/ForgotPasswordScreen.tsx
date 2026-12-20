import { useState } from 'react'
import { ScrollView, Text, View } from 'react-native'
import { useRoute, type RouteProp } from '@react-navigation/native'
import { useSafeAreaInsets } from 'react-native-safe-area-context'
import { post } from '../api'
import { useAuth } from '../auth'
import { successHaptic } from '../haptics'
import { useRootNavigation, type RootStackParamList } from '../navigation'
import { MIN_PASSWORD } from '../password'
import { Button, colors, Field, Notice, PasswordField, s } from '../ui'

/** Zaboravljena lozinka: kod iz e-maila i nova lozinka, nakon čega je korisnik prijavljen. */
export default function ForgotPasswordScreen() {
  const { resetPassword } = useAuth()
  const nav = useRootNavigation()
  const { params } = useRoute<RouteProp<RootStackParamList, 'ForgotPassword'>>()
  const insets = useSafeAreaInsets()
  const [email, setEmail] = useState(params.email)
  const [sent, setSent] = useState(false)
  const [code, setCode] = useState('')
  const [newPassword, setNewPassword] = useState('')
  const [msg, setMsg] = useState<{ ok: boolean; text: string } | null>(null)
  const [busy, setBusy] = useState(false)

  async function run(action: () => Promise<void>) {
    setBusy(true); setMsg(null)
    try {
      await action()
    } catch (e) {
      setMsg({ ok: false, text: (e as Error).message })
    } finally {
      setBusy(false)
    }
  }
  const send = (again: boolean) => run(async () => {
    await post('/auth/password/forgot', { email: email.trim() })
    setSent(true); setCode('')
    if (again) setMsg({ ok: true, text: 'Ako je od zadnje poruke prošlo 30 sekundi, poslali smo novi kod.' })
  })
  function save() {
    if (newPassword.length < MIN_PASSWORD) { setMsg({ ok: false, text: `Nova lozinka mora imati najmanje ${MIN_PASSWORD} znakova.` }); return }
    void run(async () => { await resetPassword({ email: email.trim(), code, newPassword }); successHaptic() })
  }

  return (
    <ScrollView style={s.screen} contentContainerStyle={[s.content, { paddingTop: insets.top + 24, paddingBottom: insets.bottom + 40 }]}
      keyboardShouldPersistTaps="handled" automaticallyAdjustKeyboardInsets>
      <Text style={{ fontSize: 32, lineHeight: 38, fontWeight: '800', letterSpacing: -0.7, color: colors.text }}>{sent ? 'Nova lozinka' : 'Zaboravljena lozinka'}</Text>
      {sent ? (
        <>
          <Text style={s.body}>Ako postoji račun s adresom <Text style={{ fontWeight: '700' }}>{email.trim()}</Text>, poslali smo kod od osam znamenki. Provjerite i neželjenu poštu.</Text>
          <Field label="Kod iz poruke" value={code} onChangeText={t => setCode(t.replace(/\D/g, ''))} maxLength={8} keyboardType="number-pad"
            autoComplete="one-time-code" textContentType="oneTimeCode" />
          <PasswordField label={`Nova lozinka (najmanje ${MIN_PASSWORD} znakova)`} value={newPassword} onChangeText={setNewPassword} autoComplete="new-password" />
          {msg ? <Notice text={msg.text} ok={msg.ok} /> : null}
          <Button title="Spremi i prijavi me" primary disabled={busy || code.length !== 8 || !newPassword} onPress={save} />
          <View style={s.wrap}>
            <Button small title="Pošalji novi kod" disabled={busy} onPress={() => { void send(true) }} />
            <Button small title="Druga adresa" disabled={busy} onPress={() => { setSent(false); setMsg(null) }} />
          </View>
        </>
      ) : (
        <>
          <Text style={s.body}>Upišite e-mail svojeg računa i poslat ćemo vam kod za novu lozinku.</Text>
          <Field label="E-mail" value={email} onChangeText={setEmail} maxLength={200} keyboardType="email-address"
            autoCapitalize="none" autoCorrect={false} autoComplete="email" textContentType="emailAddress" placeholder="ime@primjer.hr" />
          {msg ? <Notice text={msg.text} ok={msg.ok} /> : null}
          <Button title={busy ? 'Slanje…' : 'Pošalji kod'} primary disabled={busy || !email.trim()} onPress={() => { void send(false) }} />
        </>
      )}
      <Button title="Natrag na prijavu" disabled={busy} onPress={() => nav.goBack()} />
    </ScrollView>
  )
}
