import { createContext, useContext, useEffect, useRef, useState, type ReactNode } from 'react'
import { AppState, Keyboard, Pressable, Text, View } from 'react-native'
import { useSafeAreaInsets } from 'react-native-safe-area-context'
import { HubConnectionBuilder, LogLevel, type HubConnection } from '@microsoft/signalr'
import { useQueryClient, type QueryClient } from '@tanstack/react-query'
import { API_URL, getAccessToken, type Notification } from './api'
import { useAuth } from './auth'
import { isOpen, openTarget, targetFor } from './navigation'
import { colors } from './ui'

const ConnectedContext = createContext(false)
export const useRealtimeConnected = () => useContext(ConnectedContext)

function invalidate(qc: QueryClient, n: Notification) {
  const job = n.jobId ? String(n.jobId) : undefined
  if (n.type === 'MessageReceived') {
    return Promise.all([qc.invalidateQueries({ queryKey: ['messages'] }), qc.invalidateQueries({ queryKey: ['conversations'] })])
  }
  if (n.type.startsWith('Verification') || n.type === 'ReviewReceived') return qc.invalidateQueries({ queryKey: ['contractor', 'me'] })
  return Promise.all([
    qc.invalidateQueries({ queryKey: ['jobs'] }),
    qc.invalidateQueries({ queryKey: ['my-offers'] }),
    qc.invalidateQueries({ queryKey: ['conversations'] }),
    job && qc.invalidateQueries({ queryKey: ['job', job] }),
    job && qc.invalidateQueries({ queryKey: ['offers', job] }),
  ])
}

/** Spajanje se ponavlja dok ne uspije, sve rjeđe, a najviše svakih 30 sekundi. */
const retryDelay = (attempt: number) => Math.min(30_000, 2000 * 2 ** attempt)

/**
 * Obavijesti u stvarnom vremenu dok je aplikacija otvorena (SignalR preko WebSocketa).
 * Kad aplikacija ode u pozadinu, veza se zatvara, a po povratku se ponovno otvara i podaci osvježavaju.
 */
export function RealtimeProvider({ children }: { children: ReactNode }) {
  const user = useAuth().user
  const userId = user?.id
  const role = user?.role
  const qc = useQueryClient()
  const insets = useSafeAreaInsets()
  const [banner, setBanner] = useState<Notification | null>(null)
  const [connected, setConnected] = useState(false)
  const timer = useRef<ReturnType<typeof setTimeout> | null>(null)

  useEffect(() => {
    if (!userId) return
    let connection: HubConnection | null = null

    const start = () => {
      const hub = connection = new HubConnectionBuilder()
        .withUrl(`${API_URL}/hubs/notifications`, { accessTokenFactory: async () => (await getAccessToken()) ?? '' })
        .withAutomaticReconnect({ nextRetryDelayInMilliseconds: c => retryDelay(c.previousRetryCount) })
        .configureLogging(LogLevel.None)
        .build()
      connection.on('notify', (n: Notification) => {
        void invalidate(qc, n)
        const target = targetFor(n, role)
        if (n.type === 'MessageReceived' && target && isOpen(target)) return // poruka se već vidi u otvorenom razgovoru
        setBanner(n)
        if (timer.current) clearTimeout(timer.current)
        timer.current = setTimeout(() => setBanner(null), 6000)
      })
      connection.onreconnecting(() => setConnected(false))
      connection.onreconnected(() => { setConnected(true); void qc.invalidateQueries() })
      connection.onclose(() => setConnected(false))
      // Nakon stop() ova veza više nije trenutna, pa njezin ishod ne mijenja ništa.
      const open = (attempt: number) => {
        hub.start().then(() => {
          if (hub !== connection) return
          setConnected(true)
          if (attempt) void qc.invalidateQueries() // dok veze nije bilo, obavijesti nisu stizale
        }).catch(() => { if (hub === connection) setTimeout(() => { if (hub === connection) open(attempt + 1) }, retryDelay(attempt)) })
      }
      open(0)
    }
    const stop = () => { void connection?.stop(); connection = null; setConnected(false) }

    start()
    const sub = AppState.addEventListener('change', state => {
      if (state === 'active' && !connection) { start(); void qc.invalidateQueries() }
      if (state === 'background') stop()
    })
    return () => { sub.remove(); stop(); setBanner(null); if (timer.current) clearTimeout(timer.current) } // obavijest ne ostaje nakon odjave
  }, [userId, role, qc])

  const target = banner && targetFor(banner, role)
  return (
    <ConnectedContext.Provider value={connected}>
      {children}
      {banner && (
        <View accessibilityRole="alert"
          style={{ position: 'absolute', left: 12, right: 12, top: insets.top + 8, flexDirection: 'row', alignItems: 'center', backgroundColor: colors.text, borderRadius: 16 }}>
          <Pressable accessibilityRole="button" style={{ flex: 1, paddingVertical: 13, paddingLeft: 14 }}
            onPress={() => { setBanner(null); if (target) { Keyboard.dismiss(); openTarget(target) } }}>
            <Text style={{ color: '#fff', fontSize: 15, lineHeight: 20 }}>{banner.text}</Text>
            {target ? <Text style={{ color: '#b9cbf5', fontSize: 15, fontWeight: '700', marginTop: 5 }}>Otvori</Text> : null}
          </Pressable>
          <Pressable accessibilityRole="button" accessibilityLabel="Zatvori obavijest" onPress={() => setBanner(null)}
            style={{ width: 52, alignSelf: 'stretch', alignItems: 'center', justifyContent: 'center' }}>
            <Text style={{ color: '#c9ced7', fontSize: 26, lineHeight: 30 }}>×</Text>
          </Pressable>
        </View>
      )}
    </ConnectedContext.Provider>
  )
}
