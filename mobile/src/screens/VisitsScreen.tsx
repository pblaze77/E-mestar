import { Linking, SectionList, Text, View } from 'react-native'
import { useQuery } from '@tanstack/react-query'
import { api, eur, type MyOffer } from '../api'
import { ServiceIcon } from '../icons'
import { useRootNavigation } from '../navigation'
import { Button, Card, EmptyScreen, Meta, Notice, s, Skeleton } from '../ui'
import { groupVisits, mapUrl, visitTime } from '../visit'
import { LinkButton, VisitBox } from '../VisitBox'
import { usePullToRefresh } from '../refresh'

/** Majstorov raspored: poslovi u izvršenju poredani po danu i satu dolaska. */
export default function VisitsScreen() {
  const nav = useRootNavigation()
  const offers = useQuery({ queryKey: ['my-offers'], queryFn: () => api<MyOffer[]>('/offers/mine') })
  const pull = usePullToRefresh<SectionList<any>>(() => offers.refetch())
  return (
    <SectionList
      style={s.screen}
      contentContainerStyle={s.content}
      sections={groupVisits(offers.data ?? [])}
      keyExtractor={o => String(o.id)}
      stickySectionHeadersEnabled={false}
      keyboardShouldPersistTaps="handled"
      {...pull}
      ListHeaderComponent={offers.error ? <Notice text={(offers.error as Error).message} /> : offers.isLoading ? <Skeleton kind="cards" /> : undefined}
      ListEmptyComponent={offers.data ? <EmptyScreen scene="door" title="Nemate dogovorenih termina" text="Ovdje će biti poslovi za koje je klijent prihvatio vašu ponudu." action="Pogledaj ponude" onPress={() => nav.navigate('Tabs', { screen: 'MyOffers' })} /> : undefined}
      renderSectionHeader={({ section }) => <Text style={[s.h2, { marginTop: 6 }]}>{section.title}</Text>}
      renderItem={({ item: o }) => (
        <Card>
          <View style={{ flexDirection: 'row', gap: 12, alignItems: 'center' }}>
            <ServiceIcon name={o.serviceCategory} size={50} />
            <View style={{ flex: 1, gap: 2 }}><Text style={s.h3}>{o.jobTitle}</Text><Meta>{o.clientName}, {eur(o.price)}</Meta></View>
            {o.visitAt ? <Text style={s.price}>{visitTime(o.visitAt)}</Text> : null}
          </View>
          {o.address
            ? <LinkButton title={`${o.address}, ${o.city}`} onPress={() => { void Linking.openURL(mapUrl(o.address!, o.city)) }} />
            : <Meta>{o.city}, klijent još nije upisao adresu</Meta>}
          <VisitBox jobId={o.jobRequestId} visit={o} isClient={false} />
          <Button title="Poruke" onPress={() => nav.navigate('Chat', { jobId: o.jobRequestId, userId: o.clientId, name: o.clientName })} />
        </Card>
      )}
    />
  )
}
