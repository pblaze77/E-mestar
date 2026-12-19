import { ScrollView, Text, View } from 'react-native'
import { useAuth } from '../auth'
import { Avatar, Button, Card, Meta, s } from '../ui'

/** Podaci prijavljenog klijenta i odjava. */
export default function AccountScreen() {
  const { user, logout } = useAuth()
  if (!user) return null
  const name = `${user.firstName} ${user.lastName}`
  return (
    <ScrollView style={s.screen} contentContainerStyle={s.content}>
      <View style={{ alignItems: 'center', gap: 8, paddingVertical: 16 }}>
        <Avatar name={name} size={84} />
        <Text style={s.h1}>{name}</Text>
      </View>
      <Card>
        <View style={s.row}><Meta>E-mail</Meta><Text style={[s.body, { flexShrink: 1 }]}>{user.email}</Text></View>
        <View style={s.row}><Meta>Mjesto</Meta><Text style={s.body}>{user.city}</Text></View>
      </Card>
      <Button title="Odjava" onPress={() => { void logout() }} />
    </ScrollView>
  )
}
