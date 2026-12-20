import { useRef } from 'react'
import { FlatList, Pressable, RefreshControl, Text, View } from 'react-native'
import { plural, timeAgo, type Conversation } from '../api'
import { useConversations } from '../conversations'
import { useRootNavigation } from '../navigation'
import { Pagination } from '../Pagination'
import { Avatar, colors, Empty, Loading, Meta, Notice, s } from '../ui'

/** Svi razgovori korisnika; nepročitani su istaknuti. */
export default function ConversationsScreen() {
  const nav = useRootNavigation()
  const { list, page, pages, total, setPage } = useConversations()
  const top = useRef<FlatList<Conversation>>(null)
  const go = (n: number) => { setPage(n); top.current?.scrollToOffset({ offset: 0, animated: false }) }
  return (
    <FlatList
      ref={top}
      style={s.screen}
      contentContainerStyle={{ backgroundColor: '#fff' }}
      data={list.data?.items ?? []}
      ListFooterComponent={<Pagination page={page} pages={pages} total={total} setPage={go} />}
      keyExtractor={c => `${c.jobRequestId}-${c.withUserId}`}
      refreshControl={<RefreshControl refreshing={list.isRefetching && !list.isPlaceholderData} onRefresh={() => { void list.refetch() }} />}
      ListHeaderComponent={
        <>
          {list.error ? <Notice text={(list.error as Error).message} /> : list.isLoading ? <Loading /> : null}
          {total > 0 && <View style={{ paddingHorizontal: 16, paddingTop: 12 }}><Meta>{total} {plural(total, 'razgovor', 'razgovora', 'razgovora')}{pages > 1 ? `, stranica ${page} od ${pages}` : ''}</Meta></View>}
        </>
      }
      ListEmptyComponent={list.data ? <View style={[s.content, { backgroundColor: colors.bg }]}><Empty text="Još nemate poruka." /></View> : undefined}
      renderItem={({ item: c }) => (
        <Pressable accessibilityRole="button" onPress={() => nav.navigate('Chat', { jobId: c.jobRequestId, userId: c.withUserId, name: c.withName })}>
          <View style={{ paddingLeft: 16 }}>
            <View style={{ flexDirection: 'row', gap: 12, alignItems: 'center' }}>
              <Avatar name={c.withName} photoId={c.withPhotoId} size={52} />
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
