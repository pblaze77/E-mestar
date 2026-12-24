import { useState } from 'react'
import { Text, View } from 'react-native'
import { put, urgencyLabel, type Job, type Urgency } from './api'
import { Button, Chip, Field, Meta, s } from './ui'

/** Uređivanje otvorenog zahtjeva. Obrazac se zatvara tek kad je spremljeno, pa se upisano ne gubi zbog pogreške. */
export function EditJobBox({ job, hasOffers, act, onClose }: {
  job: Job; hasOffers: boolean; act: (fn: () => Promise<unknown>, text: string) => Promise<unknown>; onClose: () => void
}) {
  const [title, setTitle] = useState(job.title)
  const [description, setDescription] = useState(job.description)
  const [urgency, setUrgency] = useState<Urgency>(job.urgency)
  const [busy, setBusy] = useState(false)
  const changed = title.trim() !== job.title || description.trim() !== job.description || urgency !== job.urgency

  async function save() {
    setBusy(true)
    await act(async () => { await put(`/jobs/${job.id}`, { title, description, urgency }); onClose() }, 'Zahtjev je spremljen.')
    setBusy(false)
  }

  return (
    <View style={{ gap: 10 }}>
      <Field label="Naslov" value={title} onChangeText={setTitle} maxLength={150} />
      <Field label="Opis" value={description} onChangeText={setDescription} maxLength={2000} multiline />
      <Text style={s.label}>Kada vam odgovara</Text>
      <View style={s.wrap}>
        {(Object.keys(urgencyLabel) as Urgency[]).map(u => <Chip key={u} title={urgencyLabel[u]} on={urgency === u} onPress={() => setUrgency(u)} />)}
      </View>
      <Meta>Vrsta usluge i grad ne mogu se mijenjati.{hasOffers ? ' Majstori koji su poslali ponudu dobit će obavijest o promjeni.' : ''}</Meta>
      <View style={{ flexDirection: 'row', gap: 8 }}>
        <Button small primary title="Spremi" disabled={busy || !changed || !title.trim() || !description.trim()} onPress={() => { void save() }} />
        <Button small title="Odustani" onPress={onClose} />
      </View>
    </View>
  )
}
