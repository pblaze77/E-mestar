import { useQuery } from '@tanstack/react-query'
import { api, type Conversation } from './api'
import { afterLastMessage, usePaged } from './paging'
import { useRealtimeConnected } from './useRealtimeConnected'

/** Razgovori prijavljenog korisnika. Osvježava ih SignalR obavijest, a bez veze se dohvaćaju svakih 30 sekundi. */
export function useConversations() {
  const live = useRealtimeConnected()
  return usePaged<Conversation>(['conversations', 'list'], '/messages?', afterLastMessage, live ? false : 30_000)
}

/** Broj nepročitanih poruka u svim razgovorima, i onima koji još nisu učitani. */
export function useUnreadCount() {
  const live = useRealtimeConnected()
  return useQuery({
    queryKey: ['conversations', 'unread'],
    queryFn: () => api<{ count: number }>('/messages/unread'),
    select: r => r.count,
    refetchInterval: live ? false : 30_000,
  })
}
