import { useEffect, useRef, useState } from 'react'
import { FlatList, KeyboardAvoidingView, Platform, Text, TextInput, View } from 'react-native'
import type { NativeStackScreenProps } from '@react-navigation/native-stack'
import { useQuery, useQueryClient } from '@tanstack/react-query'
import { api, post, type Message } from '../api'
import { useAuth } from '../auth'
import { useRealtimeConnected } from '../realtime'
import type { RootStackParamList } from '../navigation'
import { Button, colors, Empty, Notice, s } from '../ui'

type Props = NativeStackScreenProps<RootStackParamList, 'Chat'>

/** Razgovor u okviru jednog zahtjeva. Nove poruke stižu kroz SignalR, a bez veze se dohvaćaju svakih 10 sekundi. */
export default function ChatScreen({ route }: Props) {
  const { jobId, userId } = route.params
  const { user } = useAuth()
  const qc = useQueryClient()
  const live = useRealtimeConnected()
  const [text, setText] = useState('')
  const [error, setError] = useState('')
  const list = useRef<FlatList<Message>>(null)
  const thread = useQuery({
    queryKey: ['messages', jobId, userId],
    queryFn: () => api<Message[]>(`/jobs/${jobId}/messages?withUserId=${userId}`),
    refetchInterval: live ? false : 10_000,
  })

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
      <FlatList
        ref={list}
        style={{ flex: 1 }}
        contentContainerStyle={[s.content, { flexGrow: 1 }]}
        data={thread.data ?? []}
        keyExtractor={m => String(m.id)}
        onContentSizeChange={() => list.current?.scrollToEnd({ animated: false })}
        ListEmptyComponent={thread.data ? <Empty text="Još nema poruka. Napišite prvu." /> : thread.error ? <Notice text={(thread.error as Error).message} /> : undefined}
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
