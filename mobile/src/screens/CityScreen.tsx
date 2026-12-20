import { useState } from 'react'
import { Pressable, ScrollView, Text, View } from 'react-native'
import { useSafeAreaInsets } from 'react-native-safe-area-context'
import Svg, { Path } from 'react-native-svg'
import { useAuth } from '../auth'
import { cities, inCity, type City } from '../city'
import { useRootNavigation } from '../navigation'
import { colors, Meta, Notice, s } from '../ui'

/** Crteži: zagrebačka katedrala i zvonik svetog Duje (isti kao na webu). */
const landmark: Record<City, string> = {
  Zagreb: 'M4 44V22l6-15 6 15v22M28 44V22l6-15 6 15v22M16 44V29l6-6 6 6v15M10 7V3M34 7V3M19 44v-6a3 3 0 0 1 6 0v6M10 26v5M34 26v5M1 44h42',
  Split: 'M15 44V15h14v29M13 15h18M17 15V9h10v6M17 9l5-6 5 6M15 25h14M15 35h14M20 25v-4a2 2 0 0 1 4 0v4M20 35v-4a2 2 0 0 1 4 0v4M20 44v-4a2 2 0 0 1 4 0v4M1 44q2.5-3 5 0t5 0M33 44q2.5-3 5 0t5 0',
}

/** Klijent nakon registracije bira grad, koji se pamti uz račun; isti zaslon kasnije služi za promjenu grada. */
export default function CityScreen() {
  const { user, city, chooseCity } = useAuth()
  const nav = useRootNavigation()
  const insets = useSafeAreaInsets()

  const [error, setError] = useState('')
  const [busy, setBusy] = useState(false)

  async function choose(c: City) {
    const changing = city !== null
    setBusy(true); setError('')
    try {
      await chooseCity(c)
      if (changing) nav.goBack()
    } catch (e) {
      setError((e as Error).message)
    } finally {
      setBusy(false)
    }
  }

  return (
    <ScrollView style={s.screen} contentContainerStyle={[s.content, { flexGrow: 1, justifyContent: 'center', paddingTop: city ? 16 : insets.top + 16 }]}>
      <Text style={{ fontSize: 32, lineHeight: 38, fontWeight: '800', letterSpacing: -0.7, color: colors.text }}>U kojem ste gradu, {user?.firstName}?</Text>
      <Meta style={{ fontSize: 16, lineHeight: 23, marginBottom: 12 }}>Prikazat ćemo vam majstore iz tog grada. Grad možete promijeniti u bilo kojem trenutku.</Meta>
      {error ? <Notice text={error} /> : null}
      {cities.map(c => {
        const on = city === c
        return (
          <Pressable key={c} accessibilityRole="button" accessibilityLabel={c} accessibilityState={{ selected: on }} disabled={busy} onPress={() => { void choose(c) }}
            style={({ pressed }) => [s.card, { flexDirection: 'row', alignItems: 'center', gap: 20, padding: 22, borderRadius: 22, borderWidth: 2 },
              (on || pressed) && { borderColor: colors.accent, backgroundColor: colors.accentSoft }]}>
            <Svg width={84} height={88} viewBox="0 0 44 46" fill="none" stroke={colors.accent} strokeWidth={1.6} strokeLinecap="round" strokeLinejoin="round"><Path d={landmark[c]} /></Svg>
            <View style={{ flex: 1, gap: 2 }}>
              <Text style={{ fontSize: 26, fontWeight: '800', letterSpacing: -0.5, color: colors.text }}>{c}</Text>
              <Meta style={{ fontSize: 15 }}>Majstori {inCity[c]}</Meta>
            </View>
          </Pressable>
        )
      })}
    </ScrollView>
  )
}
