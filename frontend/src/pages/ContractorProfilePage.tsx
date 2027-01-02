import type { ReactNode } from 'react'
import { Link, useParams } from 'react-router-dom'
import { useQuery } from '@tanstack/react-query'
import { api, dateHr, eur, plural, unitLabel, workDaysText, type ContractorProfile } from '../api'
import { Avatar } from '../Avatar'
import { PhotoStrip, Works } from '../PhotoStrip'
import { ReviewReply } from '../ReviewReply'
import { useAuth } from '../useAuth'
import { AvailabilityTag, Skeleton } from '../components'

export function ProfileView({ p, own = false, children }: { p: ContractorProfile; own?: boolean; children?: ReactNode }) {
  const groups = p.services.map(s => ({ ...s, items: p.priceList.filter(i => i.categoryId === s.categoryId) }))
  return (
    <div className="two-col">
      <section className="main" style={{ display: 'flex', flexDirection: 'column', gap: 20 }}>
        <div style={{ display: 'flex', gap: 18, alignItems: 'center' }}>
          <Avatar name={p.fullName} photoId={p.photoId} large />
          <div style={{ display: 'flex', flexDirection: 'column', gap: 6 }}>
            <h1 style={{ fontSize: 28 }}>{p.fullName}</h1>
            <span className="meta">{p.services.map(s => s.category).join(', ') || 'Usluge nisu navedene'} · {p.serviceArea || p.city}</span>
            <div className="chips">
              {p.isVerified && <span className="tag ok">Provjeren profil</span>}
              <AvailabilityTag p={p} />
              {p.acceptsUrgent && <span className="tag warn">Prima hitne intervencije</span>}
            </div>
          </div>
        </div>
        <div className="stats">
          <div className="stat"><b>{p.averageRating?.toFixed(1) ?? '–'}</b><span>ocjena</span></div>
          <div className="stat"><b>{p.reviewCount}</b><span>{plural(p.reviewCount, 'recenzija', 'recenzije', 'recenzija')}</span></div>
          <div className="stat"><b>{p.yearsOfExperience} god.</b><span>iskustva</span></div>
        </div>
        {children}
        <div>
          <h2 style={{ fontSize: 18, marginBottom: 8 }}>O meni</h2>
          <p className="desc" style={{ margin: 0, lineHeight: 1.6 }}>{p.bio || 'Majstor još nije dodao opis.'}</p>
        </div>
        <Works works={p.works} />
        <div>
          <h2 style={{ fontSize: 18, marginBottom: 8 }}>Cjenik</h2>
          {p.priceList.length === 0
            ? <div className="empty">Majstor još nije objavio cjenik. Okvirne cijene po usluzi navedene su desno.</div>
            : (
              <div className="card" style={{ padding: 0 }}>
                <table className="table">
                  <thead><tr><th>Usluga</th><th>Jedinica</th><th style={{ textAlign: 'right' }}>Cijena</th></tr></thead>
                  <tbody>
                    {groups.filter(g => g.items.length > 0).flatMap(g => [
                      <tr key={`g${g.categoryId}`}><td colSpan={3} style={{ fontWeight: 700, background: '#fafbfc' }}>{g.category}</td></tr>,
                      ...g.items.map(i => (
                        <tr key={i.id}><td>{i.name}</td><td className="meta">{unitLabel[i.unit]}</td><td style={{ textAlign: 'right', fontWeight: 600 }}>{eur(i.price)}</td></tr>
                      )),
                    ])}
                  </tbody>
                </table>
              </div>
            )}
          <p className="meta" style={{ marginTop: 8 }}>Konačna cijena dogovara se kroz ponudu za konkretan posao.</p>
        </div>
        <div>
          <h2 id="recenzije" style={{ fontSize: 18, marginBottom: 8, scrollMarginTop: 80 }}>Recenzije</h2>
          {p.reviews.length === 0 && <div className="empty">Još nema recenzija.</div>}
          <div style={{ display: 'flex', flexDirection: 'column', gap: 10 }}>
            {p.reviews.map(r => (
              <div key={r.id} className="card">
                <b style={{ fontSize: 14 }}>{'★'.repeat(r.rating)}{'☆'.repeat(5 - r.rating)} {r.clientName}</b>
                <p className="desc">{r.comment}</p>
                <PhotoStrip ids={r.photoIds} path="/reviews/photos" label="Slika završenog rada" />
                <span className="meta">{new Date(r.createdAt).toLocaleDateString('hr-HR')}</span>
                <ReviewReply review={r} editable={own} />
              </div>
            ))}
          </div>
        </div>
      </section>
      <aside className="side" style={{ display: 'flex', flexDirection: 'column', gap: 10 }}>
        <h2 style={{ fontSize: 18 }}>Dostupnost</h2>
        <div className="list">
          <div><span>Radni dani</span><b>{workDaysText(p.workDays)}</b></div>
          <div><span>Hitne intervencije</span><b>{p.acceptsUrgent ? 'da' : 'ne'}</b></div>
          {p.unavailableUntil && <div><span>Nedostupan do</span><b>{dateHr(p.unavailableUntil)}</b></div>}
        </div>
        <h2 style={{ fontSize: 18, marginTop: 10 }}>Usluge i okvirne cijene</h2>
        <div className="list">
          {p.services.map(s => (
            <div key={s.categoryId}><span>{s.category}</span><b>{s.priceFrom ? `od ${eur(s.priceFrom)}` : 'po dogovoru'}</b></div>
          ))}
          {p.services.length === 0 && <div><span className="meta">Nema navedenih usluga</span></div>}
        </div>
      </aside>
    </div>
  )
}

export default function ContractorProfilePage() {
  const { id } = useParams()
  const { user } = useAuth()
  const { data, isLoading } = useQuery({ queryKey: ['contractor', id], queryFn: () => api<ContractorProfile>(`/contractors/${id}`) })
  if (isLoading) return <Skeleton kind="page" />
  if (!data) return <div className="error">Profil nije pronađen.</div>
  // Vrsta usluge unaprijed se odabire samo kad majstor nudi jednu; inače bira klijent.
  const only = data.services.length === 1 ? `?usluga=${data.services[0].categoryId}` : ''
  return (
    <ProfileView p={data}>
      {user?.role === 'Client' && (
        <div className="card" style={{ alignItems: 'flex-start' }}>
          <h3>Trebate popravak?</h3>
          <p className="desc">{data.services.length > 0 && 'Pošaljite zahtjev samo ovom majstoru ili ga objavite svima. '}Kad ga objavite svima, {data.fullName} i drugi mogu poslati ponudu.</p>
          <div className="chips">
            {data.services.length > 0 && <Link to={`/zahtjevi/novi?majstor=${data.id}`} className="btn primary">Pošalji zahtjev ovom majstoru</Link>}
            <Link to={`/zahtjevi/novi${only}`} className="btn">Objavi zahtjev svima</Link>
          </div>
        </div>
      )}
    </ProfileView>
  )
}
