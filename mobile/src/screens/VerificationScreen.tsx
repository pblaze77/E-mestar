import { useState } from 'react'
import { ScrollView, Text, View } from 'react-native'
import { useQuery, useQueryClient } from '@tanstack/react-query'
import { businessTypeLabel, dateHr, getOptional, post, type BusinessType, type Verification } from '../api'
import { successHaptic } from '../haptics'
import { useRootNavigation } from '../navigation'
import { Button, Card, Chip, Field, Meta, Notice, s, Tag } from '../ui'

// Ključ je ispod ['contractor', 'me'], pa ga obavijest o ishodu provjere osvježava zajedno s profilom.
const verificationKey = ['contractor', 'me', 'verification']
export const useVerification = () => useQuery({ queryKey: verificationKey, queryFn: () => getOptional<Verification>('/contractors/me/verification') })

/** Stanje provjere na majstorovu profilu. */
export function VerificationCard({ verified }: { verified: boolean }) {
  const nav = useRootNavigation()
  const { data: v, error, refetch } = useVerification()
  const request = (title: string) => <Button title={title} onPress={() => nav.navigate('Verification')} />

  let content
  if (verified || v?.status === 'Approved') {
    content = <><Tag tone="ok">Profil je provjeren</Tag><Meta>Klijenti uz vaše ime vide oznaku provjerenog majstora.</Meta></>
  } else if (v === undefined) {
    if (!error) return null
    content = <><Notice text={error.message} /><Button small title="Pokušajte ponovno" onPress={() => { void refetch() }} /></>
  } else if (v?.status === 'Pending') {
    content = <><Tag tone="warn">Zahtjev čeka obradu</Tag><Meta>{v.businessName}, OIB {v.oib}. Poslano {dateHr(v.submittedAt)}</Meta></>
  } else if (v?.status === 'Rejected') {
    content = <><Notice text={`Prethodni zahtjev je odbijen: ${v.adminNote}`} />{request('Pošalji novi zahtjev')}</>
  } else if (v?.status === 'Revoked') {
    content = <><Notice text="Administrator je ukinuo oznaku provjere. Možete poslati novi zahtjev." />{request('Pošalji novi zahtjev')}</>
  } else {
    content = <><Meta>Provjereni majstori imaju oznaku „Provjeren” i prikazuju se prvi u pretrazi.</Meta>{request('Zatraži provjeru')}</>
  }
  return <Card><Text style={s.h3}>Provjera profila</Text>{content}</Card>
}

/** Obrazac kojim majstor traži provjeru podataka o obrtu ili tvrtki. */
export default function VerificationScreen() {
  const nav = useRootNavigation()
  const qc = useQueryClient()
  const [businessType, setBusinessType] = useState<BusinessType>('Craft')
  const [businessName, setBusinessName] = useState('')
  const [oib, setOib] = useState('')
  const [note, setNote] = useState('')
  const [error, setError] = useState('')
  const [busy, setBusy] = useState(false)

  async function submit() {
    if (oib.length !== 11) { setError('OIB mora imati 11 znamenki.'); return }
    setError(''); setBusy(true)
    try {
      const sent = await post<Verification>('/contractors/me/verification', { businessType, businessName: businessName.trim(), oib, note: note.trim() || null })
      qc.setQueryData(verificationKey, sent)
      successHaptic()
      nav.goBack()
    } catch (e) {
      setError((e as Error).message)
    } finally {
      setBusy(false)
    }
  }

  return (
    <ScrollView style={s.screen} contentContainerStyle={s.content} keyboardShouldPersistTaps="handled" automaticallyAdjustKeyboardInsets>
      <Card>
        <Meta>Administrator provjerava podatke o obrtu ili tvrtki u javnim registrima. O ishodu ćete dobiti obavijest.</Meta>
        <View style={{ gap: 6 }}>
          <Text style={s.label}>Oblik poslovanja</Text>
          <View style={s.wrap}>{(Object.keys(businessTypeLabel) as BusinessType[]).map(b => <Chip key={b} title={businessTypeLabel[b]} on={businessType === b} onPress={() => setBusinessType(b)} />)}</View>
        </View>
        <Field label="Naziv obrta ili tvrtke" value={businessName} onChangeText={setBusinessName} maxLength={200} />
        <Field label="OIB" value={oib} onChangeText={text => setOib(text.replace(/\D/g, '').slice(0, 11))} keyboardType="number-pad" placeholder="11 znamenki" />
        <Field label="Napomena (nije obavezno)" value={note} onChangeText={setNote} maxLength={1000} multiline placeholder="npr. broj obrtnice, poveznica na registar" />
        {error ? <Notice text={error} /> : null}
        <Button title={busy ? 'Slanje…' : 'Zatraži provjeru'} primary disabled={busy || !businessName.trim() || !oib} onPress={() => { void submit() }} />
      </Card>
    </ScrollView>
  )
}
