import { useQuery } from '@tanstack/react-query'
import { api, type Conversation } from './api'
import { useRealtimeConnected } from './useRealtimeConnected'

/** Razgovori prijavljenog korisnika. Osvježava ih SignalR obavijest, a bez veze se dohvaćaju svakih 30 sekundi. */
export function useConversations() {
  const live = useRealtimeConnected()
  return useQuery({
    queryKey: ['conversations'],
    queryFn: () => api<Conversation[]>('/messages'),
    refetchInterval: live ? false : 30_000,
  })
}
