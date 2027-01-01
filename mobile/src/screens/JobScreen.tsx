import { useState } from 'react'
import { Alert, ScrollView, Text, View } from 'react-native'
import { useSafeAreaInsets } from 'react-native-safe-area-context'
import type { NativeStackScreenProps } from '@react-navigation/native-stack'
import { useQuery, useQueryClient } from '@tanstack/react-query'
import { api, ApiError, eur, offersText, paymentLabel, post, timeAgo, urgencyLabel, type Job } from '../api'
import { successHaptic } from '../haptics'
import { ServiceIcon } from '../icons'
import type { RootStackParamList } from '../navigation'
import { OfferSheet } from '../OfferSheet'
import { PhotoStrip } from '../photos'
import { Button, Card, colors, EmptyScreen, Loading, Meta, Notice, PriceRangeBox, s, Tag, usePriceRange } from '../ui'
import { LinkButton } from '../VisitBox'

/** Otvoreni posao kako ga vidi majstor: opis, fotografije, podaci i uobičajena cijena, a ponuda i poruke na dnu. */
export default function JobScreen({ route, navigation: nav }: NativeStackScreenProps<RootStackParamList, 'Job'>) {
  const { jobId, job: seed } = route.params
  const key = ['job', String(jobId)]
  const qc = useQueryClient()
  const insets = useSafeAreaInsets()
  const job = useQuery({ queryKey: key, queryFn: () => api<Job>(`/jobs/${jobId}`), placeholderData: seed })
  const j = job.data ?? seed
  const range = usePriceRange(j?.serviceCategoryId, j?.city, jobId)
  const [offering, setOffering] = useState(false)
  const [msg, setMsg] = useState<{ ok: boolean; text: string } | null>(null)
  const gone = (job.error instanceof ApiError && [403, 404].includes(job.error.status)) || (j && j.status !== 'Open')
  const refresh = () => Promise.all([['jobs'], key, ['my-offers']].map(queryKey => qc.invalidateQueries({ queryKey })))

  function decline(j: Job) {
    Alert.alert('Odbiti zahtjev?', `${j.clientName} će „${j.title}” moći objaviti drugim majstorima.`, [
      { text: 'Odustani', style: 'cancel' },
      { text: 'Odbij', style: 'destructive', onPress: async () => {
        setMsg(null)
        try {
          await post(`/jobs/${j.id}/decline`)
          void qc.invalidateQueries({ queryKey: ['jobs'] })
          nav.goBack()
        } catch (e) {
          setMsg({ ok: false, text: (e as Error).message })
          await refresh()
        }
      } },
    ])
  }

  if (gone) return (
    <View style={[s.screen, { justifyContent: 'center', padding: 16 }]}>
      <EmptyScreen scene="door" title="Zahtjev više nije otvoren" text="Klijent ga je otkazao ili je odabrao majstora." action="Svi poslovi" onPress={() => nav.goBack()} />
    </View>
  )

  if (!j) return job.error ? <View style={s.content}><Notice text={job.error.message} /><Button title="Pokušaj ponovno" onPress={() => { void job.refetch() }} /></View> : <Loading />

  const fact = (label: string, value: string, first = false) => (
    <View style={[s.row, { paddingVertical: 11, borderTopWidth: first ? 0 : 1, borderColor: colors.border }]}>
      <Text style={{ fontSize: 15, color: colors.muted }}>{label}</Text>
      <Text style={{ flexShrink: 1, textAlign: 'right', fontSize: 15, fontWeight: '600', color: colors.text }}>{value}</Text>
    </View>
  )
  const sent = j.hasMyOffer || msg?.ok
  return (
    <View style={s.screen}>
      <ScrollView contentContainerStyle={[s.content, { gap: 14 }]}>
        <View style={{ flexDirection: 'row', alignItems: 'center', gap: 12 }}>
          <ServiceIcon name={j.serviceCategory} size={50} />
          <View style={{ flex: 1, gap: 2 }}>
            <Text accessibilityRole="header" style={{ fontSize: 20, lineHeight: 25, fontWeight: '800', color: colors.text }}>{j.title}</Text>
            <Meta>{j.serviceCategory}, {j.city}, {timeAgo(j.createdAt)}</Meta>
          </View>
          <View style={{ gap: 4, alignItems: 'flex-end' }}>{j.isDirect ? <Tag tone="ok">Samo vama</Tag> : null}{j.urgency === 'Urgent' ? <Tag tone="warn">Hitno</Tag> : null}</View>
        </View>
        {msg ? <Notice text={msg.text} ok={msg.ok} /> : null}
        <Text style={[s.body, { fontSize: 16, lineHeight: 23 }]}>{j.description}</Text>
        <PhotoStrip ids={j.photoIds} size={108} />
        <Card style={{ paddingVertical: 4, gap: 0 }}>
          {fact('Klijent', j.clientName, true)}
          {j.urgency === 'Urgent' ? null : fact('Kada', urgencyLabel[j.urgency])}
          {fact('Plaćanje', paymentLabel[j.paymentMethod])}
          {fact('Ponude', j.offerCount ? offersText(j.offerCount) : 'Još nema ponuda')}
        </Card>
        {range.data ? <Card><PriceRangeBox compact range={range.data} /></Card> : null}
        {j.isDirect && !sent ? <View style={{ alignSelf: 'center' }}><LinkButton danger title="Odbij zahtjev" onPress={() => decline(j)} /></View> : null}
      </ScrollView>
      <View style={{ flexDirection: 'row', alignItems: 'center', gap: 10, paddingHorizontal: 16, paddingTop: 12, paddingBottom: insets.bottom + 12, backgroundColor: '#fff', borderTopWidth: 1, borderColor: colors.border }}>
        <Button title="Poruke" onPress={() => nav.navigate('Chat', { jobId: j.id, userId: j.clientId, name: j.clientName })} />
        <View style={{ flex: 1, alignItems: sent ? 'center' : 'stretch' }}>{sent ? <Tag tone="ok">Ponuda poslana</Tag> : <Button primary title="Pošalji ponudu" onPress={() => { setMsg(null); setOffering(true) }} />}</View>
      </View>
      {offering ? <OfferSheet job={j} onClose={() => setOffering(false)} onSent={price => {
        successHaptic()
        setOffering(false)
        setMsg({ ok: true, text: `Ponuda od ${eur(price)} je poslana.` })
        void refresh()
      }} /> : null}
    </View>
  )
}
