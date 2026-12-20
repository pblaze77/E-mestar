import { useState } from 'react'
import { KeyboardAvoidingView, Platform, Pressable, ScrollView, Text, View } from 'react-native'
import { useAuth } from '../auth'
import { API_URL } from '../api'
import { Icon } from '../icons'
import { useRootNavigation } from '../navigation'
import { Button, colors, Field, Meta, Notice, PasswordField, s } from '../ui'

export default function LoginScreen() {
  const { login } = useAuth()
  const nav = useRootNavigation()
  const [email, setEmail] = useState('')
  const [password, setPassword] = useState('')
  const [error, setError] = useState('')
  const [busy, setBusy] = useState(false)

  async function submit() {
    setError(''); setBusy(true)
    try {
      const user = await login(email, password)
      if (user.role === 'Admin') setError('Administracija je dostupna u web aplikaciji.')
    } catch (e) {
      setError((e as Error).message)
    } finally {
      setBusy(false)
    }
  }

  return (
    <KeyboardAvoidingView style={s.screen} behavior={Platform.OS === 'ios' ? 'padding' : undefined}>
      <ScrollView contentContainerStyle={[s.content, { flexGrow: 1, justifyContent: 'center' }]} keyboardShouldPersistTaps="handled">
        <View style={{ alignItems: 'center', gap: 8, marginBottom: 12 }}>
          <View style={{ width: 76, height: 76, borderRadius: 22, backgroundColor: colors.accent, alignItems: 'center', justifyContent: 'center' }}>
            <Icon name="wrench" color="#fff" size={40} />
          </View>
          <Text style={{ fontSize: 34, fontWeight: '800', letterSpacing: -0.8, color: colors.text }}>M Meštar</Text>
          <Meta style={{ textAlign: 'center', fontSize: 16 }}>Majstori za sitne popravke u kućanstvu</Meta>
        </View>
        {error ? <Notice text={error} /> : null}
        <Field label="E-mail" value={email} onChangeText={setEmail} autoCapitalize="none" keyboardType="email-address" autoComplete="email" placeholder="ime@primjer.hr" />
        <PasswordField label="Lozinka" value={password} onChangeText={setPassword} autoComplete="password" />
        <Button title={busy ? 'Prijava…' : 'Prijava'} primary disabled={busy || !email || !password} onPress={submit} />
        <Pressable accessibilityRole="button" disabled={busy} onPress={() => nav.navigate('ForgotPassword', { email: email.trim() })}
          style={({ pressed }) => [{ height: 44, alignItems: 'center', justifyContent: 'center' }, pressed && { opacity: 0.6 }]}>
          <Text style={{ fontSize: 15, fontWeight: '600', color: colors.accent }}>Zaboravili ste lozinku?</Text>
        </Pressable>
        <Meta style={{ textAlign: 'center' }}>Nemate račun?</Meta>
        <Button title="Registrirajte se" disabled={busy} onPress={() => nav.navigate('Register')} />
        {__DEV__ ? <Meta style={{ textAlign: 'center', fontSize: 12 }}>Poslužitelj: {API_URL}</Meta> : null}
      </ScrollView>
    </KeyboardAvoidingView>
  )
}
