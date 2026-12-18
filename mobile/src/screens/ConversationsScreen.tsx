import { FlatList, Pressable, RefreshControl, Text, View } from 'react-native'
import { timeAgo } from '../api'
import { useConversations } from '../conversations'
import { useRootNavigation } from '../navigation'
import { loadNext } from '../paging'
import { Avatar, Card, colors, Empty, ListFooter, Loading, Meta, Notice, s } from '../ui'

/** Svi razgovori korisnika; nepročitani su istaknuti. */
export default function ConversationsScreen() {
  const nav = useRootNavigation()
  const list = useConversations()
  return (
    <FlatList
      style={s.screen}
      contentContainerStyle={s.content}
      data={list.data?.pages.flatMap(p => p.items) ?? []}
      onEndReached={loadNext(list)}
      ListFooterComponent={<ListFooter list={list} />}
      keyExtractor={c => `${c.jobRequestId}-${c.withUserId}`}
      refreshControl={<RefreshControl refreshing={list.isRefetching} onRefresh={() => { void list.refetch() }} />}
      ListHeaderComponent={list.error ? <Notice text={(list.error as Error).message} /> : list.isLoading ? <Loading /> : undefined}
      ListEmptyComponent={list.data ? <Empty text="Još nemate poruka." /> : undefined}
      renderItem={({ item: c }) => (
        <Pressable accessibilityRole="button" onPress={() => nav.navigate('Chat', { jobId: c.jobRequestId, userId: c.withUserId, name: c.withName })}>
          <Card style={c.unread ? { borderColor: colors.accent } : undefined}>
            <View style={{ flexDirection: 'row', gap: 12, alignItems: 'center' }}>
              <Avatar name={c.withName} />
              <View style={{ flex: 1, gap: 2 }}>
                <View style={s.row}><Text style={s.h3}>{c.withName}</Text><Meta>{timeAgo(c.lastAt)}</Meta></View>
                <Meta>{c.jobTitle}</Meta>
                <Text numberOfLines={1} style={[s.body, c.unread ? { fontWeight: '600', color: colors.text } : undefined]}>
                  {c.lastFromMe ? 'Vi: ' : ''}{c.lastMessage}
                </Text>
                {c.unread > 0 && <Text style={{ color: colors.accent, fontWeight: '600', fontSize: 13 }}>Nepročitano: {c.unread}</Text>}
              </View>
            </View>
          </Card>
        </Pressable>
      )}
    />
  )
}
