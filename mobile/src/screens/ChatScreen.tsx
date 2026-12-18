import { useEffect, useState } from 'react'
import { FlatList, KeyboardAvoidingView, Platform, Text, TextInput, View } from 'react-native'
import type { NativeStackScreenProps } from '@react-navigation/native-stack'
import { useQueryClient } from '@tanstack/react-query'
import { post, type Message } from '../api'
import { useAuth } from '../auth'
import { useRealtimeConnected } from '../realtime'
import type { RootStackParamList } from '../navigation'
import { beforeFirst, loadNext, usePaged } from '../paging'
import { Button, colors, Empty, ListFooter, Loading, Notice, s } from '../ui'

type Props = NativeStackScreenProps<RootStackParamList, 'Chat'>

/** Razgovor u okviru jednog zahtjeva. Nove poruke stižu kroz SignalR, a bez veze se dohvaćaju svakih 10 sekundi. */
export default function ChatScreen({ route }: Props) {
  const { jobId, userId } = route.params
  const { user } = useAuth()
  const qc = useQueryClient()
  const live = useRealtimeConnected()
  const [text, setText] = useState('')
  const [error, setError] = useState('')
  const thread = usePaged<Message>(['messages', jobId, userId], `/jobs/${jobId}/messages?withUserId=${userId}`, beforeFirst, live ? false : 10_000)
  // Popis je okrenut: najnovija poruka je prva i na dnu zaslona, a starije se učitavaju listanjem prema gore.
  const messages = thread.data?.pages.flatMap(p => [...p.items].reverse()) ?? []

  // Dohvat razgovora označava poruke pročitanima, pa treba osvježiti i broj nepročitanih.
  useEffect(() => {
    if (thread.dataUpdatedAt) void qc.invalidateQueries({ queryKey: ['conversations'] })
  }, [thread.dataUpdatedAt, qc])

  async function send() {
    const content = text.trim()
    if (!content) return
    setError('')
    try {
      await post(`/jobs/${jobId}/messages`, { recipientId: userId, content })
      setText('')
      await thread.refetch()
    } catch (e) {
      setError((e as Error).message)
    }
  }

  return (
    <KeyboardAvoidingView style={s.screen} behavior={Platform.OS === 'ios' ? 'padding' : undefined} keyboardVerticalOffset={90}>
      {messages.length === 0 && (
        <View style={s.content}>
          {thread.data ? <Empty text="Još nema poruka. Napišite prvu." /> : thread.error ? <Notice text={(thread.error as Error).message} /> : <Loading />}
        </View>
      )}
      <FlatList
        inverted
        style={{ flex: 1 }}
        contentContainerStyle={s.content}
        data={messages}
        keyExtractor={m => String(m.id)}
        onEndReached={loadNext(thread)}
        ListFooterComponent={<ListFooter list={thread} />}
        renderItem={({ item: m }) => {
          const mine = m.senderId === user?.id
          return (
            <View style={{
              alignSelf: mine ? 'flex-end' : 'flex-start', maxWidth: '80%', padding: 10, borderRadius: 16,
              backgroundColor: mine ? colors.accent : colors.card, borderWidth: 1, borderColor: mine ? colors.accent : colors.border,
            }}>
              <Text style={{ color: mine ? '#fff' : colors.text, fontSize: 15 }}>{m.content}</Text>
              <Text style={{ color: mine ? '#dbe4ff' : colors.muted, fontSize: 11, marginTop: 4 }}>
                {new Date(m.sentAt).toLocaleTimeString('hr-HR', { hour: '2-digit', minute: '2-digit' })}
              </Text>
            </View>
          )
        }}
      />
      {error ? <View style={{ paddingHorizontal: 16 }}><Notice text={error} /></View> : null}
      <View style={{ flexDirection: 'row', gap: 8, padding: 12, borderTopWidth: 1, borderTopColor: colors.border, backgroundColor: colors.card }}>
        <TextInput value={text} onChangeText={setText} placeholder="Poruka" maxLength={2000} placeholderTextColor="#9aa1ad"
          style={[s.input, { flex: 1, borderRadius: 22 }]} onSubmitEditing={send} returnKeyType="send" />
        <Button title="Pošalji" primary disabled={!text.trim()} onPress={send} />
      </View>
    </KeyboardAvoidingView>
  )
}
