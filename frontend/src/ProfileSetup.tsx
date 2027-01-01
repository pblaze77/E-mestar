import { useState } from 'react'
import { Link } from 'react-router-dom'
import { useQuery } from '@tanstack/react-query'
import { getOptional, type ContractorProfile, type Verification } from './api'
import { Icon, type IconName } from './icons'

interface Step { icon: IconName; title: string; done: boolean; text: string; to: string }

const hiddenKey = (userId: number) => `erez.setup.hidden.${userId}`

const isSent = (p: ContractorProfile, v: Verification | null) => p.isVerified || v?.status === 'Approved' || v?.status === 'Pending'

function verificationText(p: ContractorProfile, v: Verification | null) {
  if (p.isVerified || v?.status === 'Approved') return 'Profil je provjeren'
  if (v?.status === 'Pending') return 'Poslano, čeka obradu'
  if (v?.status === 'Rejected') return `Zahtjev je odbijen: ${v.adminNote}`
  if (v?.status === 'Revoked') return 'Oznaka je ukinuta. Možete poslati novi zahtjev.'
  return 'Oznaka uz ime i prvi u pretrazi'
}

/** Popis onoga što novom majstoru nedostaje na profilu, isti kao na mobitelu. Sakriti se može tek kad su usluge odabrane. */
export function ProfileSetup({ p }: { p: ContractorProfile }) {
  const verification = useQuery({ queryKey: ['verification', 'me'], queryFn: () => getOptional<Verification>('/contractors/me/verification') })
  const [hidden, setHidden] = useState(() => localStorage.getItem(hiddenKey(p.userId)) !== null)
  if (verification.data === undefined) return null
  const v = verification.data
  const hasServices = p.services.length > 0
  const hasPrices = p.priceList.length > 0
  const steps: Step[] = [
    { icon: 'wrench', title: 'Usluge', done: hasServices, text: hasServices ? p.services.map(x => x.otherService ?? x.category).join(', ') : 'Po njima vas klijenti nalaze', to: '#usluge' },
    // Stavka cjenika pripada usluzi, pa se bez usluga prvo otvaraju one.
    { icon: 'euro', title: 'Cjenik', done: hasPrices, text: hasPrices ? `Broj stavki: ${p.priceList.length}` : 'Klijent unaprijed vidi vaše cijene', to: hasServices ? '#cjenik' : '#usluge' },
    { icon: 'camera', title: 'Profilna slika', done: !!p.photoId, text: p.photoId ? 'Dodana' : 'Klijent vidi tko mu dolazi', to: '/postavke' },
    { icon: 'check', title: 'Provjera profila', done: isSent(p, v), text: verificationText(p, v), to: '#provjera' },
  ]
  const done = steps.filter(x => x.done).length
  if (done === steps.length || (hidden && hasServices)) return null
  return (
    <section className="card setup" aria-label="Dovršite profil">
      <div className="row">
        <h2>Dovršite profil</h2>
        <span className="meta">{done} od {steps.length} gotovo</span>
        {hasServices && <button type="button" className="link-btn" onClick={() => { localStorage.setItem(hiddenKey(p.userId), '1'); setHidden(true) }}>Sakrij popis</button>}
      </div>
      <ul>
        {steps.map(x => {
          const body = <><span className="setup-icon"><Icon name={x.done ? 'tick' : x.icon} size={21} width={x.done ? 2.6 : 1.9} /></span><span><b>{x.title}</b><span className="meta">{x.text}</span></span></>
          return <li key={x.title}>{x.done ? <div className="setup-step done">{body}</div> : <Link to={x.to} className="setup-step">{body}</Link>}</li>
        })}
      </ul>
    </section>
  )
}
