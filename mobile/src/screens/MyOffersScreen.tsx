import { useState } from 'react'
import { Alert, FlatList, Text, View } from 'react-native'
import { useQuery, useQueryClient } from '@tanstack/react-query'
import { api, eur, paymentText, post, statusLabel, timeAgo, type Job, type MyOffer, type OfferStatus } from '../api'
import { OfferSheet } from '../OfferSheet'
import { successHaptic } from '../haptics'
import { useRootNavigation } from '../navigation'
import { ServiceIcon } from '../icons'
import { PhotoStrip } from '../photos'
import { visitText } from '../visit'
import { LinkButton } from '../VisitBox'
import { Button, Card, EmptyScreen, Meta, Notice, s, Skeleton, Segments, Tag } from '../ui'
import { usePullToRefresh } from '../refresh'

const offerLabel: Record<OfferStatus, string> = { Pending: 'Čeka odluku', Accepted: 'Prihvaćena', Rejected: 'Nije odabrana', Withdrawn: 'Povučena' }
const offerTone: Record<OfferStatus, 'accent' | 'ok' | 'grey'> = { Pending: 'grey', Accepted: 'ok', Rejected: 'grey', Withdrawn: 'grey' }

/** Majstorov pregled poslanih ponuda; ponudu koja čeka odluku može urediti ili povući. */
export default function MyOffersScreen() {
  const qc = useQueryClient()
  const nav = useRootNavigation()
  const [tab, setTab] = useState<'active' | 'closed'>('active')
  const [msg, setMsg] = useState<{ ok: boolean; text: string } | null>(null)
  const [editing, setEditing] = useState<{ offer: MyOffer; job: Job } | null>(null)
  const offers = useQuery({ queryKey: ['my-offers'], queryFn: () => api<MyOffer[]>('/offers/mine') })
  const pull = usePullToRefresh<FlatList<MyOffer>>(() => offers.refetch())

  const all = offers.data ?? []
  const isActive = (o: MyOffer) => o.status === 'Pending' || (o.status === 'Accepted' && o.jobStatus === 'InProgress')
  const active = all.filter(isActive)
  const closed = all.filter(o => !isActive(o))

  async function edit(offer: MyOffer) {
    setMsg(null)
    try {
      const job = await qc.fetchQuery({ queryKey: ['job', String(offer.jobRequestId)], queryFn: () => api<Job>(`/jobs/${offer.jobRequestId}`) })
      setEditing({ offer, job })
    } catch (e) {
      setMsg({ ok: false, text: (e as Error).message })
    }
  }

  function withdraw(o: MyOffer) {
    Alert.alert('Povući ponudu?', `${eur(o.price)} za „${o.jobTitle}”`, [
      { text: 'Odustani', style: 'cancel' },
      {
        text: 'Povuci', style: 'destructive', onPress: async () => {
          setMsg(null)
          try {
            await post(`/offers/${o.id}/withdraw`)
            await Promise.all([qc.invalidateQueries({ queryKey: ['my-offers'] }), qc.invalidateQueries({ queryKey: ['jobs'] })])
            setMsg({ ok: true, text: 'Ponuda je povučena. Dok je zahtjev otvoren, možete poslati novu.' })
          } catch (e) {
            setMsg({ ok: false, text: (e as Error).message })
          }
        },
      },
    ])
  }

  return (
    <>
    {editing ? <OfferSheet job={editing.job} offer={editing.offer} onClose={() => { setEditing(null); void offers.refetch() }} onSent={() => {
      successHaptic()
      setEditing(null)
      setMsg({ ok: true, text: 'Ponuda je promijenjena, klijent je obaviješten.' })
      void offers.refetch()
      pull.ref.current?.scrollToOffset({ offset: 0 })
    }} /> : null}
    <FlatList
      style={s.screen}
      contentContainerStyle={s.content}
      data={tab === 'active' ? active : closed}
      keyExtractor={o => String(o.id)}
      {...pull}
      ListHeaderComponent={
        <View style={{ gap: 12 }}>
          <Segments value={tab} onChange={setTab} items={[['active', offers.data ? `Aktivne (${active.length})` : 'Aktivne'], ['closed', offers.data ? `Zatvorene (${closed.length})` : 'Zatvorene']]} />
          {msg ? <Notice text={msg.text} ok={msg.ok} /> : null}
          {offers.error ? <Notice text={(offers.error as Error).message} /> : null}
          {offers.isLoading ? <Skeleton kind="cards" /> : null}
        </View>
      }
      ListEmptyComponent={offers.data ? tab === 'active'
        ? <EmptyScreen scene="wall" title="Nemate aktivnih ponuda" text="Pronađite posao u svojem gradu i pošaljite ponudu." action="Pogledaj poslove" onPress={() => nav.navigate('Tabs', { screen: 'BrowseJobs' })} />
        : <EmptyScreen scene="door" title="Još nema zatvorenih ponuda" text="Ovdje će biti završeni poslovi te odbijene i povučene ponude." /> : undefined}
      renderItem={({ item: o }) => (
        <Card>
          <View style={{ flexDirection: 'row', gap: 12, alignItems: 'center' }}>
            <ServiceIcon name={o.serviceCategory} size={50} />
            <View style={{ flex: 1, gap: 2 }}><Text style={s.h3}>{o.jobTitle}</Text><Meta>{o.clientName}, {o.city}, {timeAgo(o.createdAt)}</Meta></View>
          </View>
          <Text style={s.body}>{o.jobDescription}</Text>
          {o.jobStatus === 'Cancelled' && o.cancelReason ? <Text style={s.body}>Razlog otkazivanja: {o.cancelReason}</Text> : null}
          <Meta>{paymentText(o.paymentMethod)}</Meta>
          <PhotoStrip ids={o.photoIds} />
          {o.status === 'Pending' && o.offeredVisitAt ? <Meta>Ponuđeni dolazak: {visitText(o.offeredVisitAt)}</Meta> : null}
          {o.status === 'Accepted' && o.jobStatus === 'InProgress' ? (
            <View style={{ gap: 4 }}>
              <Text style={s.body}>{o.visitAt ? `Dolazak: ${visitText(o.visitAt)}` : 'Termin još nije dogovoren'}</Text>
              <LinkButton title="Termin i adresa" onPress={() => nav.navigate('Tabs', { screen: 'Visits' })} />
            </View>
          ) : null}
          <View style={s.row}>
            <Text style={s.price}>{eur(o.price)}</Text>
            <Tag tone={offerTone[o.status]}>{offerLabel[o.status]}</Tag>
          </View>
          {o.status === 'Accepted' ? <Button title="Poruke" onPress={() => nav.navigate('Chat', { jobId: o.jobRequestId, userId: o.clientId, name: o.clientName })} /> : null}
          {o.status === 'Pending' && o.jobStatus === 'Open' ? (
            <View style={s.row}>
              <View style={{ flex: 1 }}><Button title="Uredi ponudu" onPress={() => { void edit(o) }} /></View>
              <View style={{ flex: 1 }}><Button title="Povuci ponudu" onPress={() => withdraw(o)} /></View>
            </View>
          ) : null}
        </Card>
      )}
    />
    </>
  )
}
