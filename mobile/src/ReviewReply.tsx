import { useState } from 'react'
import { Alert, Text, View } from 'react-native'
import { useQueryClient } from '@tanstack/react-query'
import { api, put, type Review } from './api'
import { Button, colors, Field, Meta, Notice, s } from './ui'
import { LinkButton } from './VisitBox'

/** Tekst majstorova odgovora ispod recenzije. */
export function ReplyText({ text }: { text: string }) {
  return (
    <View style={{ gap: 4, padding: 12, borderRadius: 12, backgroundColor: colors.bg }}>
      <Text style={{ fontSize: 15, fontWeight: '700', color: colors.text }}>Odgovor majstora</Text>
      <Text style={s.body}>{text}</Text>
    </View>
  )
}

/** Majstorov javni odgovor na recenziju; uz editable ga majstor upisuje, mijenja i briše na svojem profilu. */
export function ReviewReply({ review, editable }: { review: Review; editable: boolean }) {
  const qc = useQueryClient()
  const [text, setText] = useState<string | null>(null) // null dok se ne uređuje
  const [error, setError] = useState('')
  const [busy, setBusy] = useState(false)
  const path = `/contractors/reviews/${review.id}/reply`

  async function run(fn: () => Promise<unknown>) {
    setError(''); setBusy(true)
    try { await fn(); await qc.invalidateQueries({ queryKey: ['contractor'] }); setText(null) } catch (e) { setError((e as Error).message) }
    setBusy(false)
  }

  const remove = () => Alert.alert('Izbrisati odgovor?', undefined, [
    { text: 'Odustani', style: 'cancel' },
    { text: 'Izbriši', style: 'destructive', onPress: () => { void run(() => api(path, { method: 'DELETE' })) } },
  ])

  if (text !== null) return (
    <View style={{ gap: 10 }}>
      <Field label="Vaš odgovor" value={text} onChangeText={setText} maxLength={1000} multiline autoFocus />
      <Meta>Odgovor je javan i vide ga svi na vašem profilu.</Meta>
      {error ? <Notice text={error} /> : null}
      <View style={{ flexDirection: 'row', gap: 8 }}>
        <Button small primary title={review.reply ? 'Spremi' : 'Objavi odgovor'} disabled={busy || !text.trim() || text.trim() === review.reply} onPress={() => { void run(() => put(path, { text })) }} />
        <Button small title="Odustani" onPress={() => { setText(null); setError('') }} />
      </View>
    </View>
  )
  return (
    <>
      {review.reply ? <ReplyText text={review.reply} /> : null}
      {error ? <Notice text={error} /> : null}
      {editable ? (
        <View style={{ flexDirection: 'row', gap: 20 }}>
          <LinkButton title={review.reply ? 'Uredi odgovor' : 'Odgovori'} onPress={() => setText(review.reply ?? '')} />
          {review.reply ? <LinkButton title="Izbriši" danger onPress={remove} /> : null}
        </View>
      ) : null}
    </>
  )
}
