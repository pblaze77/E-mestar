import { useEffect, useState } from 'react'
import { FlatList, KeyboardAvoidingView, Platform, Pressable, Text, TextInput, View } from 'react-native'
import { useSafeAreaInsets } from 'react-native-safe-area-context'
import type { NativeStackScreenProps } from '@react-navigation/native-stack'
import { useQuery, useQueryClient } from '@tanstack/react-query'
import { api, dateHr, eur, post, todayIso, type Job, type Message, type Offer } from '../api'
import { useAuth } from '../auth'
import { Icon, ServiceIcon } from '../icons'
import { useKeyboardOpen } from '../keyboard'
import { useRealtimeConnected } from '../realtime'
import type { RootStackParamList } from '../navigation'
import { askForPhotos, LocalPhotos, MAX_PHOTOS, PhotoStrip, sendPhotoMessage } from '../photos'
import { beforeFirst, loadNext, usePaged } from '../paging'
import { colors, ListFooter, Loading, Meta, Notice, s } from '../ui'

type Props = NativeStackScreenProps<RootStackParamList, 'Chat'>

/** Dan poruke po vremenu uređaja, u obliku 2026-12-19. */
const dayOf = (m: Message) => todayIso(new Date(m.sentAt))

/** Sistemska poruka na početku razgovora; ne sprema se u bazu i ne broji kao nepročitana. */
function SystemMessage() {
  return (
    <View style={{ alignSelf: 'flex-start', maxWidth: '80%', paddingVertical: 9, paddingHorizontal: 14, borderRadius: 20, borderBottomLeftRadius: 6, backgroundColor: colors.accentSoft }}>
      <Text style={{ fontSize: 13, fontWeight: '700', color: colors.accent }}>M Meštar</Text>
      <Text style={{ color: colors.text, fontSize: 16, lineHeight: 22 }}>Broj telefona šaljete na vlastitu odgovornost.</Text>
    </View>
  )
}

/** Posao o kojem se razgovara, uvijek vidljiv iznad poruka. */
function JobStrip({ job, offer }: { job: Job; offer?: Offer }) {
  return (
    <View style={{ flexDirection: 'row', alignItems: 'center', gap: 12, paddingHorizontal: 16, paddingVertical: 9, backgroundColor: colors.card, borderTopWidth: 1, borderBottomWidth: 1, borderColor: colors.border }}>
      <ServiceIcon name={job.serviceCategory} size={38} />
      <View style={{ flex: 1 }}>
        <Text numberOfLines={1} style={{ fontSize: 16, fontWeight: '700', color: colors.text }}>{job.title}</Text>
        <Meta>{offer ? `${offer.status === 'Accepted' ? 'Prihvaćena ponuda' : 'Ponuda'}, ${eur(offer.price)}` : job.serviceCategory}</Meta>
      </View>
    </View>
  )
}

/** Razgovor u okviru jednog zahtjeva. Nove poruke stižu kroz SignalR, a bez veze se dohvaćaju svakih 10 sekundi. */
export default function ChatScreen({ route }: Props) {
  const { jobId, userId } = route.params
  const { user } = useAuth()
  const qc = useQueryClient()
  const live = useRealtimeConnected()
  const [text, setText] = useState('')
  const [photos, setPhotos] = useState<string[]>([])
  const [sending, setSending] = useState(false)
  const [error, setError] = useState('')
  const insets = useSafeAreaInsets()
  const keyboard = useKeyboardOpen() // uz otvorenu tipkovnicu ne treba razmak za donju crtu iPhonea
  const job = useQuery({ queryKey: ['job', String(jobId)], queryFn: () => api<Job>(`/jobs/${jobId}`) })
  const offers = useQuery({ queryKey: ['offers', String(jobId)], queryFn: () => api<Offer[]>(`/jobs/${jobId}/offers`) })
  const offer = offers.data?.find(o => o.contractorId === userId || o.contractorId === user?.id)
  const thread = usePaged<Message>(['messages', jobId, userId], `/jobs/${jobId}/messages?withUserId=${userId}`, beforeFirst, live ? false : 10_000)
  // Popis je okrenut: najnovija poruka je prva i na dnu zaslona, a starije se učitavaju listanjem prema gore.
  const messages = thread.data?.pages.flatMap(p => [...p.items].reverse()) ?? []

  // Dohvat razgovora označava poruke pročitanima, pa treba osvježiti i broj nepročitanih.
  useEffect(() => {
    if (thread.dataUpdatedAt) void qc.invalidateQueries({ queryKey: ['conversations'] })
  }, [thread.dataUpdatedAt, qc])

  async function send() {
    const content = text.trim()
    if (sending || (!content && photos.length === 0)) return
    setError('')
    setSending(true)
    try {
      if (photos.length) await sendPhotoMessage(jobId, userId, content, photos)
      else await post(`/jobs/${jobId}/messages`, { recipientId: userId, content })
      // Slanje slika traje, pa ostaje ono što je u međuvremenu dopisano ili dodano.
      setText(current => current === text ? '' : current)
      setPhotos(current => current.filter(uri => !photos.includes(uri)))
      await thread.refetch()
    } catch (e) {
      setError((e as Error).message)
    } finally {
      setSending(false)
    }
  }

  const addPhotos = () => askForPhotos(MAX_PHOTOS - photos.length, uris => setPhotos(current => [...current, ...uris].slice(0, MAX_PHOTOS)))
  const canSend = !sending && (text.trim() !== '' || photos.length > 0)

  return (
    <KeyboardAvoidingView style={s.screen} behavior={Platform.OS === 'ios' ? 'padding' : undefined} keyboardVerticalOffset={insets.top + 44}>
      {job.data ? <JobStrip job={job.data} offer={offer} /> : null}
      {!thread.data && (
        <View style={s.content}>
          {thread.error ? <Notice text={(thread.error as Error).message} /> : <Loading />}
        </View>
      )}
      <FlatList
        inverted
        style={{ flex: 1 }}
        contentContainerStyle={s.content}
        data={messages}
        keyExtractor={m => String(m.id)}
        onEndReached={loadNext(thread)}
        ListFooterComponent={thread.data && !thread.hasNextPage ? <SystemMessage /> : <ListFooter list={thread} />}
        renderItem={({ item: m, index }) => {
          const mine = m.senderId === user?.id
          const older = messages[index + 1]
          const newDay = older ? dayOf(older) !== dayOf(m) : !thread.hasNextPage
          return (
            <View>
            {newDay && <Meta style={{ alignSelf: 'center', paddingTop: 6, paddingBottom: 14 }}>{dayOf(m) === todayIso() ? 'Danas' : dateHr(dayOf(m))}</Meta>}
            <View style={{
              alignSelf: mine ? 'flex-end' : 'flex-start', maxWidth: '80%', paddingVertical: 9, paddingHorizontal: 14, borderRadius: 20,
              borderBottomRightRadius: mine ? 6 : 20, borderBottomLeftRadius: mine ? 20 : 6,
              backgroundColor: mine ? colors.accent : colors.card, borderWidth: 1, borderColor: mine ? colors.accent : colors.border,
            }}>
              {m.photoIds.length > 0 && (
                <View style={{ paddingVertical: 4 }}>
                  <PhotoStrip ids={m.photoIds} path="/messages/photos" label="Slika" size={m.photoIds.length === 1 ? 200 : 112} />
                </View>
              )}
              {m.content !== '' && <Text style={{ color: mine ? '#fff' : colors.text, fontSize: 16, lineHeight: 22 }}>{m.content}</Text>}
              <Text style={{ color: mine ? '#dbe4ff' : colors.muted, fontSize: 12, marginTop: 2, textAlign: 'right' }}>
                {new Date(m.sentAt).toLocaleTimeString('hr-HR', { hour: '2-digit', minute: '2-digit' })}
              </Text>
            </View>
            </View>
          )
        }}
      />
      {error ? <View style={{ paddingHorizontal: 16 }}><Notice text={error} /></View> : null}
      {photos.length > 0 && (
        <View style={{ paddingHorizontal: 16, paddingTop: 10, backgroundColor: colors.card, borderTopWidth: 1, borderTopColor: colors.border }}>
          <LocalPhotos uris={photos} onRemove={uri => setPhotos(current => current.filter(x => x !== uri))} />
          {sending && <Meta style={{ paddingTop: 8 }}>Slanje…</Meta>}
        </View>
      )}
      {offers.data && offer?.status !== 'Accepted' ? (
        <View style={{ padding: 16, paddingBottom: Math.max(insets.bottom, 16), borderTopWidth: 1, borderTopColor: colors.border, backgroundColor: colors.card }}>
          <Meta style={{ textAlign: 'center' }}>Poruke su moguće tek kad klijent prihvati ponudu.</Meta>
        </View>
      ) : <View style={{ flexDirection: 'row', gap: 8, padding: 10, paddingBottom: keyboard ? 10 : Math.max(insets.bottom, 10), borderTopWidth: photos.length ? 0 : 1, borderTopColor: colors.border, backgroundColor: colors.card }}>
        <Pressable accessibilityRole="button" accessibilityLabel="Dodaj sliku" disabled={sending || photos.length >= MAX_PHOTOS} onPress={addPhotos}
          style={({ pressed }) => ({ width: 40, height: 46, alignItems: 'center', justifyContent: 'center', opacity: pressed || sending || photos.length >= MAX_PHOTOS ? 0.5 : 1 })}>
          <Icon name="camera" color={colors.accent} size={26} />
        </Pressable>
        <TextInput value={text} onChangeText={setText} placeholder="Poruka" maxLength={2000} placeholderTextColor="#9aa1ad"
          style={[s.input, { flex: 1, height: 46, borderRadius: 23, backgroundColor: colors.bg }]} onSubmitEditing={send} returnKeyType="send" />
        <Pressable accessibilityRole="button" accessibilityLabel="Pošalji" disabled={!canSend} onPress={send}
          style={({ pressed }) => ({ width: 46, height: 46, borderRadius: 23, alignItems: 'center', justifyContent: 'center', backgroundColor: colors.accent, opacity: pressed || !canSend ? 0.5 : 1 })}>
          <Icon name="send" color="#fff" width={2.6} />
        </Pressable>
      </View>}
    </KeyboardAvoidingView>
  )
}
