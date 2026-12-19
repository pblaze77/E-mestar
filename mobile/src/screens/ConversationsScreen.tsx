import { FlatList, Pressable, RefreshControl, Text, View } from 'react-native'
import { timeAgo } from '../api'
import { useConversations } from '../conversations'
import { useRootNavigation } from '../navigation'
import { loadNext } from '../paging'
import { Avatar, colors, Empty, ListFooter, Loading, Meta, Notice, s } from '../ui'

/** Svi razgovori korisnika; nepročitani su istaknuti. */
export default function ConversationsScreen() {
  const nav = useRootNavigation()
  const list = useConversations()
  return (
    <FlatList
      style={s.screen}
      contentContainerStyle={{ backgroundColor: '#fff' }}
      data={list.data?.pages.flatMap(p => p.items) ?? []}
      onEndReached={loadNext(list)}
      ListFooterComponent={<ListFooter list={list} />}
      keyExtractor={c => `${c.jobRequestId}-${c.withUserId}`}
      refreshControl={<RefreshControl refreshing={list.isRefetching} onRefresh={() => { void list.refetch() }} />}
      ListHeaderComponent={list.error ? <Notice text={(list.error as Error).message} /> : list.isLoading ? <Loading /> : undefined}
      ListEmptyComponent={list.data ? <View style={[s.content, { backgroundColor: colors.bg }]}><Empty text="Još nemate poruka." /></View> : undefined}
      renderItem={({ item: c }) => (
        <Pressable accessibilityRole="button" onPress={() => nav.navigate('Chat', { jobId: c.jobRequestId, userId: c.withUserId, name: c.withName })}>
          <View style={{ paddingLeft: 16 }}>
            <View style={{ flexDirection: 'row', gap: 12, alignItems: 'center' }}>
              <Avatar name={c.withName} size={52} />
              <View style={{ flex: 1, gap: 2, paddingVertical: 14, paddingRight: 16, borderBottomWidth: 1, borderBottomColor: colors.border }}>
                <View style={s.row}><Text style={s.h3}>{c.withName}</Text><Meta>{timeAgo(c.lastAt)}</Meta></View>
                <View style={s.row}><Meta style={{ flexShrink: 1 }}>{c.jobTitle}</Meta>{c.unread > 0 && <Text accessibilityLabel={`Nepročitano: ${c.unread}`} style={{ minWidth: 22, textAlign: 'center', paddingHorizontal: 6, lineHeight: 22, borderRadius: 11, overflow: 'hidden', backgroundColor: colors.accent, color: '#fff', fontWeight: '700', fontSize: 13 }}>{c.unread}</Text>}</View>
                <Text numberOfLines={1} style={[s.body, c.unread ? { fontWeight: '600', color: colors.text } : undefined]}>
                  {c.lastFromMe ? 'Vi: ' : ''}{c.lastMessage}
                </Text>
              </View>
            </View>
          </View>
        </Pressable>
      )}
    />
  )
}
