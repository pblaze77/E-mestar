import { useCallback, useEffect, useState, type ReactNode } from 'react'
import { HubConnectionBuilder, LogLevel } from '@microsoft/signalr'
import { useQueryClient, type QueryClient } from '@tanstack/react-query'
import { Link } from 'react-router-dom'
import { getAccessToken, type Notification } from './api'
import { useAuth } from './useAuth'
import { ConnectedContext } from './useRealtimeConnected'

interface Toast extends Notification { id: number }

/** Koje podatke treba osvježiti kad stigne pojedina vrsta obavijesti. */
function invalidate(qc: QueryClient, n: Notification) {
  const job = n.jobId ? String(n.jobId) : undefined
  switch (n.type) {
    case 'MessageReceived':
      return Promise.all([qc.invalidateQueries({ queryKey: ['messages'] }), qc.invalidateQueries({ queryKey: ['conversations'] })])
    case 'VerificationApproved':
    case 'VerificationRejected':
    case 'VerificationRevoked':
      return Promise.all([qc.invalidateQueries({ queryKey: ['verification'] }), qc.invalidateQueries({ queryKey: ['contractor'] })])
    case 'ReviewReceived':
      return qc.invalidateQueries({ queryKey: ['contractor'] })
    default:
      return Promise.all([
        qc.invalidateQueries({ queryKey: ['jobs'] }),
        qc.invalidateQueries({ queryKey: ['my-offers'] }),
        job && qc.invalidateQueries({ queryKey: ['job', job] }),
        job && qc.invalidateQueries({ queryKey: ['offers', job] }),
      ])
  }
}

/** Poveznica na stranicu na koju se obavijest odnosi. */
function linkFor(n: Notification, role: string | undefined): string | null {
  if (n.type === 'ReviewReceived') return '/moj-profil#recenzije'
  if (n.type === 'MessageReceived' && n.jobId && n.fromUserId) return `/poruke/${n.jobId}/${n.fromUserId}`
  if (role === 'Client' && n.jobId) return `/zahtjevi/${n.jobId}`
  if (role === 'Contractor' && n.type === 'JobPosted') return '/poslovi'
  if (role === 'Contractor' && (n.type.startsWith('Visit') || n.type === 'AddressChanged')) return '/moji-termini'
  if (role === 'Contractor' && (n.type.startsWith('Offer') || n.type.startsWith('Job'))) return '/moje-ponude'
  if (n.type.startsWith('Verification')) return '/moj-profil'
  return null
}

/**
 * SignalR veza za obavijesti u stvarnom vremenu. Svaka obavijest osvježava pogođene podatke
 * i prikazuje se kao kratka poruka u kutu ekrana.
 */
export function RealtimeProvider({ children }: { children: ReactNode }) {
  const { user } = useAuth()
  const qc = useQueryClient()
  const [toasts, setToasts] = useState<Toast[]>([])
  const [connected, setConnected] = useState(false)

  const dismiss = useCallback((id: number) => setToasts(ts => ts.filter(t => t.id !== id)), [])

  useEffect(() => {
    if (!user) return
    const connection = new HubConnectionBuilder()
      .withUrl('/hubs/notifications', { accessTokenFactory: async () => (await getAccessToken()) ?? '' })
      .withAutomaticReconnect()
      .configureLogging(LogLevel.Warning)
      .build()

    connection.on('notify', (n: Notification) => {
      void invalidate(qc, n)
      const id = Date.now() + Math.random()
      setToasts(ts => [...ts.slice(-3), { ...n, id }])
      setTimeout(() => dismiss(id), 6000)
    })
    connection.onreconnecting(() => setConnected(false))
    connection.onreconnected(() => { setConnected(true); void qc.invalidateQueries() })
    connection.onclose(() => setConnected(false))

    let stopped = false
    connection.start().then(() => { if (!stopped) setConnected(true) }).catch(() => setConnected(false))
    return () => { stopped = true; setConnected(false); void connection.stop() }
  }, [user, qc, dismiss])

  return (
    <ConnectedContext.Provider value={connected}>
      {children}
      <div className="toasts" role="status" aria-live="polite">
        {toasts.map(t => {
          const to = linkFor(t, user?.role)
          return (
            <div key={t.id} className="toast">
              <span>{t.text}</span>
              <div className="toast-actions">
                {to && <Link to={to} onClick={() => dismiss(t.id)}>Otvori</Link>}
                <button className="link-btn" aria-label="Zatvori obavijest" onClick={() => dismiss(t.id)}>×</button>
              </div>
            </div>
          )
        })}
      </div>
    </ConnectedContext.Provider>
  )
}
