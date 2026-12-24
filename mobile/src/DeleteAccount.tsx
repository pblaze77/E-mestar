import { useState } from 'react'
import { Alert, Text } from 'react-native'
import { useAuth } from './auth'
import { Button, Card, Meta, Notice, s } from './ui'

/** Trajno brisanje računa, uz potvrdu. Nakon brisanja na ovom uređaju ne ostaje ništa od starog računa. */
export function DeleteAccount() {
  const { user, deleteAccount } = useAuth()
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState('')
  if (!user) return null
  const { email, role } = user

  async function remove() {
    setBusy(true); setError('')
    try {
      await deleteAccount()
      Alert.alert('Račun je izbrisan', `Potvrdu šaljemo na ${email}.`)
    } catch (e) {
      setError((e as Error).message)
      setBusy(false)
    }
  }

  const ask = () => Alert.alert('Jeste li sigurni?',
    `Trajno se brišu vaš profil, ${role === 'Contractor' ? 'ponude, recenzije' : 'zahtjevi'} i svi razgovori. To se ne može poništiti.${role === 'Client' ? ' Recenzije koje ste napisali ostaju majstorima, potpisane kao „Anonimni korisnik”.' : ''}`, [
      { text: 'Odustani', style: 'cancel' },
      { text: 'Da, izbriši', style: 'destructive', onPress: () => { void remove() } },
    ])

  return (
    <Card>
      <Text style={s.h2}>Brisanje računa</Text>
      <Meta>Trajno briše vaš profil i sve podatke. Kasnije se možete ponovno registrirati, ali ispočetka.</Meta>
      {error ? <Notice text={error} /> : null}
      <Button title={busy ? 'Brisanje…' : 'Izbriši račun'} danger disabled={busy} onPress={ask} />
    </Card>
  )
}
