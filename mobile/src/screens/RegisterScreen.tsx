import { useState } from 'react'
import { Pressable, ScrollView, Text, View } from 'react-native'
import { useSafeAreaInsets } from 'react-native-safe-area-context'
import type { Role } from '../api'
import { useAuth } from '../auth'
import { cities, type City } from '../city'
import { Icon, type IconName } from '../icons'
import { useRootNavigation } from '../navigation'
import { MIN_PASSWORD } from '../password'
import { Button, Chip, colors, Field, Meta, Notice, PasswordField, s } from '../ui'

type AccountRole = Exclude<Role, 'Admin'>
const roles: { value: AccountRole; title: string; text: string; icon: IconName }[] = [
  { value: 'Client', title: 'Trebam majstora', text: 'Objavite što treba popraviti i usporedite ponude.', icon: 'house' },
  { value: 'Contractor', title: 'Ja sam majstor', text: 'Pronađite poslove u blizini i šaljite ponude.', icon: 'wrench' },
]

/** Novi račun klijenta ili majstora, s istim podacima kao na webu. */
export default function RegisterScreen() {
  const { register } = useAuth()
  const nav = useRootNavigation()
  const insets = useSafeAreaInsets()
  const [role, setRole] = useState<AccountRole>('Client')
  const [form, setForm] = useState({ firstName: '', lastName: '', email: '', password: '' })
  const [city, setCity] = useState<City | null>(null)
  const [error, setError] = useState('')
  const [busy, setBusy] = useState(false)
  const set = (k: keyof typeof form) => (value: string) => setForm(f => ({ ...f, [k]: value }))

  async function submit() {
    const data = { firstName: form.firstName.trim(), lastName: form.lastName.trim(), email: form.email.trim(), password: form.password }
    if (!data.firstName || !data.lastName) { setError('Upišite ime i prezime.'); return }
    if (!data.email) { setError('Upišite e-mail.'); return }
    if (role === 'Contractor' && !city) { setError('Odaberite grad.'); return }
    if (data.password.length < MIN_PASSWORD) { setError(`Lozinka mora imati najmanje ${MIN_PASSWORD} znakova.`); return }
    setError(''); setBusy(true)
    try {
      await register({ ...data, city: role === 'Contractor' ? city : null, role })
    } catch (e) {
      setError((e as Error).message)
    } finally {
      setBusy(false)
    }
  }

  return (
    <ScrollView style={s.screen} contentContainerStyle={[s.content, { paddingTop: insets.top + 24, paddingBottom: insets.bottom + 40 }]}
      keyboardShouldPersistTaps="handled" automaticallyAdjustKeyboardInsets>
      <Text style={{ fontSize: 32, lineHeight: 38, fontWeight: '800', letterSpacing: -0.7, color: colors.text }}>Novi račun</Text>
      {roles.map(r => {
        const on = role === r.value
        return (
          <Pressable key={r.value} accessibilityRole="button" accessibilityLabel={`${r.title}. ${r.text}`} accessibilityState={{ selected: on }} onPress={() => setRole(r.value)}
            style={({ pressed }) => [s.card, { flexDirection: 'row', alignItems: 'center', gap: 16, borderWidth: 2 }, on && { borderColor: colors.accent, backgroundColor: colors.accentSoft }, pressed && { opacity: 0.6 }]}>
            <Icon name={r.icon} color={on ? colors.accent : colors.muted} size={32} />
            <View style={{ flex: 1, gap: 2 }}>
              <Text style={s.h3}>{r.title}</Text>
              <Meta style={{ lineHeight: 20 }}>{r.text}</Meta>
            </View>
          </Pressable>
        )
      })}
      <Field label="Ime" value={form.firstName} onChangeText={set('firstName')} maxLength={100} autoCapitalize="words" autoComplete="given-name" textContentType="givenName" />
      <Field label="Prezime" value={form.lastName} onChangeText={set('lastName')} maxLength={100} autoCapitalize="words" autoComplete="family-name" textContentType="familyName" />
      <Field label="E-mail" value={form.email} onChangeText={set('email')} maxLength={200} keyboardType="email-address"
        autoCapitalize="none" autoCorrect={false} autoComplete="email" textContentType="emailAddress" placeholder="ime@primjer.hr" />
      {role === 'Contractor' ? ( // klijent bira grad na zasebnom zaslonu nakon registracije
        <View style={{ gap: 6 }}>
          <Text style={s.label}>Grad</Text>
          <View style={s.wrap}>{cities.map(c => <Chip key={c} title={c} on={city === c} onPress={() => setCity(c)} />)}</View>
        </View>
      ) : null}
      <PasswordField label={`Lozinka (najmanje ${MIN_PASSWORD} znakova)`} value={form.password} onChangeText={set('password')} autoComplete="new-password" />
      {error ? <Notice text={error} /> : null}
      <Button title={busy ? 'Spremanje…' : 'Registracija'} primary disabled={busy} onPress={() => { void submit() }} />
      <Button title="Već imam račun" disabled={busy} onPress={() => nav.goBack()} />
    </ScrollView>
  )
}
