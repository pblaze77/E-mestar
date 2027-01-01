import { useState } from 'react'
import { KeyboardAvoidingView, Platform, Pressable, ScrollView, Text, View } from 'react-native'
import { usePreventRemove } from '@react-navigation/native'
import { useSafeAreaInsets } from 'react-native-safe-area-context'
import type { Role } from '../api'
import { useAuth } from '../auth'
import { cities, type City } from '../city'
import { Scene, sceneColor } from '../House'
import { Icon } from '../icons'
import { useKeyboardOpen } from '../keyboard'
import { useRootNavigation } from '../navigation'
import { MIN_PASSWORD } from '../password'
import { Picker } from '../Picker'
import { Button, colors, Field, Meta, Notice, PasswordField, s } from '../ui'

type AccountRole = Exclude<Role, 'Admin'>
const roles: { value: AccountRole; title: string; text: string; scene: 'tap' | 'wall' }[] = [
  { value: 'Client', title: 'Trebam majstora', text: 'Objavite što treba popraviti i usporedite ponude.', scene: 'tap' },
  { value: 'Contractor', title: 'Ja sam majstor', text: 'Pronađite poslove u blizini i šaljite ponude.', scene: 'wall' },
]

/** Novi račun klijenta ili majstora u tri koraka, s istim podacima kao na webu. */
export default function RegisterScreen() {
  const { register } = useAuth()
  const nav = useRootNavigation()
  const insets = useSafeAreaInsets()
  const keyboard = useKeyboardOpen()
  const [role, setRole] = useState<AccountRole>('Client')
  const [form, setForm] = useState({ firstName: '', lastName: '', email: '', password: '' })
  const [city, setCity] = useState<City | null>(null)
  const [error, setError] = useState('')
  const [step, setStep] = useState(0)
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

  usePreventRemove(step > 0, () => back()) // povlačenje i tipka za natrag vraćaju korak, a upisano ostaje
  function back() {
    if (busy) return
    setError('')
    if (step) setStep(step - 1)
    else nav.goBack()
  }
  function next() {
    if (!form.firstName.trim() || !form.lastName.trim()) { setError('Upišite ime i prezime.'); return }
    if (role === 'Contractor' && !city) { setError('Odaberite grad.'); return }
    setError(''); setStep(2)
  }
  const long = form.password.length >= MIN_PASSWORD
  const title = ['Kako ćete koristiti M\u00a0Meštar?', role === 'Client' ? 'Kako se zovete?' : 'Predstavite se klijentima', 'Podaci za prijavu'][step]

  return (
    <KeyboardAvoidingView style={s.screen} behavior={Platform.OS === 'ios' ? 'padding' : undefined}>
      <View style={{ flexDirection: 'row', alignItems: 'center', gap: 12, paddingTop: insets.top + 10, paddingHorizontal: 12, paddingRight: 20 }}>
        <Pressable accessibilityRole="button" accessibilityLabel="Natrag" disabled={busy} onPress={back} style={{ width: 44, height: 44, alignItems: 'center', justifyContent: 'center' }}>
          <Icon name="back" color={colors.accent} size={26} width={2.4} />
        </Pressable>
        <View accessible accessibilityLabel={`Korak ${step + 1} od 3`} style={{ flex: 1, flexDirection: 'row', gap: 6 }}>
          {[0, 1, 2].map(i => <View key={i} style={{ flex: 1, height: 5, borderRadius: 3, backgroundColor: i <= step ? colors.text : colors.borderStrong }} />)}
        </View>
      </View>
      <ScrollView contentContainerStyle={{ padding: 20, paddingTop: 22, gap: 16 }} keyboardShouldPersistTaps="handled">
        <Text style={{ fontSize: 32, lineHeight: 38, fontWeight: '800', letterSpacing: -0.8, color: colors.text, marginBottom: 6 }}>{title}</Text>
        {step === 0 ? roles.map(r => (
          <Pressable key={r.value} accessibilityRole="button" accessibilityLabel={`${r.title}. ${r.text}`} onPress={() => { setRole(r.value); setStep(1) }}
            style={({ pressed }) => [s.card, { padding: 14, gap: 14, borderRadius: 22 }, pressed && { borderColor: colors.accent, backgroundColor: colors.accentSoft }]}>
            <View style={{ height: 170, borderRadius: 12, overflow: 'hidden', alignItems: r.scene === 'tap' ? 'center' : 'flex-start', justifyContent: 'flex-end', backgroundColor: sceneColor(r.scene) }}><Scene name={r.scene} height={r.scene === 'tap' ? 160 : 170} /></View>
            <View style={{ flexDirection: 'row', alignItems: 'center', gap: 10, paddingHorizontal: 4, paddingBottom: 4 }}>
              <View style={{ flex: 1, gap: 3 }}>
                <Text style={{ fontSize: 21, fontWeight: '800', letterSpacing: -0.3, color: colors.text }}>{r.title}</Text>
                <Meta style={{ fontSize: 15, lineHeight: 21 }}>{r.text}</Meta>
              </View>
              <Icon name="next" color={colors.accent} size={24} width={2.4} />
            </View>
          </Pressable>
        )) : null}
        {step === 1 ? (
          <>
            <Field label="Ime" autoFocus value={form.firstName} onChangeText={set('firstName')} maxLength={100} autoCapitalize="words" autoComplete="given-name" textContentType="givenName" />
            <Field label="Prezime" value={form.lastName} onChangeText={set('lastName')} maxLength={100} autoCapitalize="words" autoComplete="family-name" textContentType="familyName" returnKeyType="next" onSubmitEditing={role === 'Client' ? next : undefined} />
            {role === 'Contractor' ? (
              <View style={{ gap: 6 }}>
                <Text style={s.label}>Grad u kojem radite</Text>
                <Picker title="Grad u kojem radite" icon="pin" placeholder="Odaberite grad" value={city} onChange={c => { setCity(c); setError('') }} items={cities.map(c => [c, c])} />
              </View>
            ) : null}
          </>
        ) : null}
        {step === 2 ? (
          <>
            <Field label="E-mail" autoFocus value={form.email} onChangeText={set('email')} maxLength={200} keyboardType="email-address"
              autoCapitalize="none" autoCorrect={false} autoComplete="email" textContentType="emailAddress" placeholder="ime@primjer.hr" />
            <Meta style={{ marginTop: -8 }}>Na ovu adresu šaljemo kod za potvrdu.</Meta>
            <PasswordField label="Lozinka" value={form.password} onChangeText={set('password')} autoComplete="new-password" returnKeyType="go" onSubmitEditing={() => { if (!busy) void submit() }} />
            <View style={{ flexDirection: 'row', alignItems: 'center', gap: 6, marginTop: -8 }}>
              <Icon name="check" size={18} color={long ? colors.ok : '#9aa1ad'} /><Meta style={long ? { color: colors.ok, fontWeight: '600' } : undefined}>Najmanje {MIN_PASSWORD} znakova</Meta>
            </View>
          </>
        ) : null}
        {error ? <Notice text={error} /> : null}
      </ScrollView>
      {step ? (
        <View style={{ paddingHorizontal: 20, paddingTop: 10, paddingBottom: keyboard ? 10 : insets.bottom + 16 }}>
          {step === 1 ? <Button title="Dalje" primary onPress={next} /> : <Button title={busy ? 'Spremanje…' : 'Otvori račun'} primary disabled={busy} onPress={() => { void submit() }} />}
        </View>
      ) : null}
    </KeyboardAvoidingView>
  )
}
