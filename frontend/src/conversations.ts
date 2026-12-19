import { useQuery } from '@tanstack/react-query'
import { api, type Conversation } from './api'
import { usePages } from './paging'
import { useRealtimeConnected } from './useRealtimeConnected'

/** Razgovori prijavljenog korisnika. Osvježava ih SignalR obavijest, a bez veze se dohvaćaju svakih 30 sekundi. */
export function useConversations(initialPage: number) {
  const live = useRealtimeConnected()
  return usePages<Conversation>('conversations', '/messages?', { initialPage, refetchInterval: live ? false : 30_000 })
}

/** Broj nepročitanih poruka u svim razgovorima, i onima na drugim stranicama. */
export function useUnreadCount() {
  const live = useRealtimeConnected()
  return useQuery({
    queryKey: ['conversations', 'unread'],
    queryFn: () => api<{ count: number }>('/messages/unread'),
    select: r => r.count,
    refetchInterval: live ? false : 30_000,
  })
}
