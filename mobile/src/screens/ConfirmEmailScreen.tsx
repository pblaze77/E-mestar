import { ScrollView, Text } from 'react-native'
import type { NativeStackScreenProps } from '@react-navigation/native-stack'
import { useSafeAreaInsets } from 'react-native-safe-area-context'
import { useAuth } from '../auth'
import type { RootStackParamList } from '../navigation'
import { ConfirmEmail } from '../ConfirmEmail'
import { Button, Card, colors, s } from '../ui'
import { NewJobScreen } from './ClientScreens'

/** Majstor bez potvrđenog e-maila ne može dalje, a klijent može razgledati i potvrditi kasnije. */
export default function ConfirmEmailScreen() {
  const { user, confirmLater, logout } = useAuth()
  const insets = useSafeAreaInsets()
  return (
    <ScrollView style={s.screen} contentContainerStyle={[s.content, { flexGrow: 1, justifyContent: 'center', paddingTop: insets.top + 16 }]}
      keyboardShouldPersistTaps="handled" automaticallyAdjustKeyboardInsets>
      <Text style={{ fontSize: 32, lineHeight: 38, fontWeight: '800', letterSpacing: -0.7, color: colors.text }}>Potvrdite e-mail</Text>
      <Card><ConfirmEmail autoFocus /></Card>
      {user?.role === 'Client' ? <Button title="Potvrdit ću kasnije" onPress={confirmLater} /> : null}
      <Button title="Odjava" onPress={() => { void logout() }} />
    </ScrollView>
  )
}

/** Zahtjev može objaviti samo klijent s potvrđenim e-mailom. */
export function NewJobTab({ target }: { target?: { profileId: number; name: string } }) {
  const { user } = useAuth()
  if (user?.emailConfirmed) return <NewJobScreen target={target} />
  return (
    <ScrollView style={s.screen} contentContainerStyle={s.content} keyboardShouldPersistTaps="handled" automaticallyAdjustKeyboardInsets>
      <Card>
        <Text style={s.h2}>Prvo potvrdite e-mail</Text>
        <ConfirmEmail />
      </Card>
    </ScrollView>
  )
}

/** Zahtjev koji vidi samo odabrani majstor. */
export function DirectJobScreen({ route }: NativeStackScreenProps<RootStackParamList, 'DirectJob'>) {
  return <NewJobTab target={route.params} />
}
