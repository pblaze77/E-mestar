import { useState } from 'react'
import { Alert, FlatList, RefreshControl, Text, View } from 'react-native'
import { useQuery, useQueryClient } from '@tanstack/react-query'
import { api, eur, post, statusLabel, timeAgo, type MyOffer, type OfferStatus } from '../api'
import { useRootNavigation } from '../navigation'
import { PhotoStrip } from '../photos'
import { Button, Card, Chip, Empty, Loading, Meta, Notice, s, Tag } from '../ui'

const offerLabel: Record<OfferStatus, string> = { Pending: 'Čeka odluku', Accepted: 'Prihvaćena', Rejected: 'Nije odabrana', Withdrawn: 'Povučena' }
const offerTone: Record<OfferStatus, 'accent' | 'ok' | 'grey'> = { Pending: 'accent', Accepted: 'ok', Rejected: 'grey', Withdrawn: 'grey' }

/** Majstorov pregled poslanih ponuda; ponudu koja čeka odluku može povući. */
export default function MyOffersScreen() {
  const qc = useQueryClient()
  const nav = useRootNavigation()
  const [tab, setTab] = useState<'active' | 'closed'>('active')
  const [msg, setMsg] = useState<{ ok: boolean; text: string } | null>(null)
  const offers = useQuery({ queryKey: ['my-offers'], queryFn: () => api<MyOffer[]>('/offers/mine') })

  const all = offers.data ?? []
  const isActive = (o: MyOffer) => o.status === 'Pending' || (o.status === 'Accepted' && o.jobStatus === 'InProgress')
  const active = all.filter(isActive)
  const closed = all.filter(o => !isActive(o))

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
    <FlatList
      style={s.screen}
      contentContainerStyle={s.content}
      data={tab === 'active' ? active : closed}
      keyExtractor={o => String(o.id)}
      refreshControl={<RefreshControl refreshing={offers.isRefetching} onRefresh={() => { void offers.refetch() }} />}
      ListHeaderComponent={
        <View style={{ gap: 12 }}>
          <View style={s.wrap}>
            <Chip title={`Aktivne (${active.length})`} on={tab === 'active'} onPress={() => setTab('active')} />
            <Chip title={`Zatvorene (${closed.length})`} on={tab === 'closed'} onPress={() => setTab('closed')} />
          </View>
          {msg ? <Notice text={msg.text} ok={msg.ok} /> : null}
          {offers.error ? <Notice text={(offers.error as Error).message} /> : null}
          {offers.isLoading ? <Loading /> : null}
        </View>
      }
      ListEmptyComponent={offers.data ? <Empty text="Ovdje nema ponuda." /> : undefined}
      renderItem={({ item: o }) => (
        <Card>
          <View style={s.row}><Tag>{o.serviceCategory}</Tag><Meta>{timeAgo(o.createdAt)}</Meta></View>
          <Text style={s.h3}>{o.jobTitle}</Text>
          <Meta>{o.clientName} · {o.city} · zahtjev: {statusLabel[o.jobStatus].toLowerCase()}</Meta>
          <Text style={s.body}>{o.jobDescription}</Text>
          {o.jobStatus === 'Cancelled' && o.cancelReason ? <Text style={s.body}>Razlog otkazivanja: {o.cancelReason}</Text> : null}
          <PhotoStrip ids={o.photoIds} />
          <View style={s.row}>
            <Text style={s.price}>{eur(o.price)}</Text>
            <Tag tone={offerTone[o.status]}>{offerLabel[o.status]}</Tag>
          </View>
          <View style={[s.row, { justifyContent: 'flex-end' }]}>
            <Button small title="Poruke" onPress={() => nav.navigate('Chat', { jobId: o.jobRequestId, userId: o.clientId, name: o.clientName })} />
            {o.status === 'Pending' && o.jobStatus === 'Open' && <Button small title="Povuci ponudu" onPress={() => withdraw(o)} />}
          </View>
        </Card>
      )}
    />
  )
}
