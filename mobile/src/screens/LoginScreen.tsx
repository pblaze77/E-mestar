import { useState } from 'react'
import { KeyboardAvoidingView, Platform, Pressable, ScrollView, Text, useWindowDimensions, View } from 'react-native'
import { useAuth } from '../auth'
import { useSafeAreaInsets } from 'react-native-safe-area-context'
import { House } from '../House'
import { useKeyboardOpen } from '../keyboard'
import { useRootNavigation } from '../navigation'
import { Button, colors, Field, Meta, Notice, PasswordField, s } from '../ui'

export default function LoginScreen() {
  const { login } = useAuth()
  const nav = useRootNavigation()
  const insets = useSafeAreaInsets()
  const [email, setEmail] = useState('')
  const [password, setPassword] = useState('')
  const [error, setError] = useState('')
  const [busy, setBusy] = useState(false)

  async function submit() {
    setError(''); setBusy(true)
    try {
      await login(email, password)
    } catch (e) {
      setError((e as Error).message)
    } finally {
      setBusy(false)
    }
  }

  const win = useWindowDimensions()
  const keyboard = useKeyboardOpen(true)
  // Kuća uzima ono što ostane iznad obrasca, da na manjim mobitelima sve stane bez pomicanja.
  const houseWidth = Math.max(160, Math.min(win.width - 24, 420, (win.height - insets.top - insets.bottom - 540) * 1.33))
  return (
    <KeyboardAvoidingView style={s.screen} behavior={Platform.OS === 'ios' ? 'padding' : undefined}>
      <ScrollView contentContainerStyle={{ flexGrow: 1, paddingHorizontal: 20, paddingTop: insets.top + (keyboard ? 12 : 28), paddingBottom: insets.bottom + 20, gap: 14 }} keyboardShouldPersistTaps="handled">
        {keyboard ? null : <View style={{ alignItems: 'center', marginBottom: 8 }}><House width={houseWidth} /></View>}
        <View style={{ gap: 4, marginBottom: 6 }}>
          <Text style={{ fontSize: 38, lineHeight: 44, fontWeight: '800', letterSpacing: -1.2, color: colors.text }}>M Meštar</Text>
          <Meta style={{ fontSize: 17, lineHeight: 24 }}>Majstor za svaki kvar u kući</Meta>
        </View>
        {error ? <Notice text={error} /> : null}
        <Field label="E-mail" value={email} onChangeText={setEmail} autoCapitalize="none" keyboardType="email-address" autoComplete="email" placeholder="ime@primjer.hr" />
        <View style={{ gap: 2 }}>
          <PasswordField label="Lozinka" value={password} onChangeText={setPassword} autoComplete="password" returnKeyType="go" onSubmitEditing={() => { if (email && password) void submit() }} />
          <Pressable accessibilityRole="button" disabled={busy} onPress={() => nav.navigate('ForgotPassword', { email: email.trim() })}
            style={({ pressed }) => [{ height: 44, alignSelf: 'flex-end', justifyContent: 'center' }, pressed && { opacity: 0.6 }]}>
            <Text style={{ fontSize: 15, fontWeight: '600', color: colors.accent }}>Zaboravili ste lozinku?</Text>
          </Pressable>
        </View>
        <Button title={busy ? 'Prijava…' : 'Prijavi se'} primary disabled={busy || !email || !password} onPress={submit} />
        <View style={{ flex: 1 }} />
        <Pressable accessibilityRole="button" disabled={busy} onPress={() => nav.navigate('Register')}
          style={({ pressed }) => [{ height: 48, alignItems: 'center', justifyContent: 'center' }, pressed && { opacity: 0.6 }]}>
          <Text style={{ fontSize: 16, color: colors.muted }}>Nemate račun? <Text style={{ fontWeight: '700', color: colors.accent }}>Registrirajte se</Text></Text>
        </Pressable>
      </ScrollView>
    </KeyboardAvoidingView>
  )
}
