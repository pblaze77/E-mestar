import { useState } from 'react'
import { Alert, FlatList, Pressable, ScrollView, Text, View } from 'react-native'
import { keepPreviousData, useQuery, useQueryClient } from '@tanstack/react-query'
import {
  api, businessTypeLabel, dateHr, eur, post, timeAgo,
  type AdminReview, type Statistics, type Verification, type VerificationStatus,
} from '../api'
import { successHaptic } from '../haptics'
import { useRootNavigation } from '../navigation'
import { PhotoStrip } from '../photos'
import { Button, Card, Chip, colors, Empty, Field, Loading, Meta, Notice, s, Segments, Tag } from '../ui'
import { ReplyText } from '../ReviewReply'
import { usePullToRefresh } from '../refresh'

const verificationTabs: [VerificationStatus, string][] = [['Pending', 'Čekaju obradu'], ['Approved', 'Odobreni'], ['Rejected', 'Odbijeni'], ['Revoked', 'Ukinuti']]

const useVerifications = (status: VerificationStatus) => useQuery({
  queryKey: ['admin', 'verifications', status],
  queryFn: () => api<Verification[]>(`/admin/verifications?status=${status}`),
  refetchInterval: status === 'Pending' ? 60_000 : false, // o novim zahtjevima poslužitelj ne šalje obavijest
})

/** Broj zahtjeva koji čekaju obradu, za oznaku na kartici. */
export const usePendingCount = () => useVerifications('Pending').data?.length

/** Izvodi administratorsku radnju, osvježava popise i pamti poruku o ishodu. */
function useAction() {
  const qc = useQueryClient()
  const [msg, setMsg] = useState<{ ok: boolean; text: string } | null>(null)
  const [busy, setBusy] = useState(false)
  async function act(path: string, body: object | undefined, text: string) {
    setMsg(null); setBusy(true)
    try {
      await post(path, body)
      await Promise.all(['admin', 'contractor', 'contractors'].map(key => qc.invalidateQueries({ queryKey: [key] })))
      successHaptic()
      setMsg({ ok: true, text })
      return true
    } catch (e) {
      setMsg({ ok: false, text: (e as Error).message })
      return false
    } finally {
      setBusy(false)
    }
  }
  return { msg, setMsg, busy, act }
}

/** Obvezno obrazloženje prije odbijanja zahtjeva ili skrivanja recenzije. */
function ReasonForm({ label, placeholder, maxLength, action, busy, onCancel, onSend }: {
  label: string; placeholder: string; maxLength: number; action: string; busy: boolean; onCancel: () => void; onSend: (reason: string) => void
}) {
  const [reason, setReason] = useState('')
  return (
    <View style={{ gap: 10 }}>
      <Field label={label} value={reason} onChangeText={setReason} maxLength={maxLength} multiline placeholder={placeholder} />
      <View style={[s.row, { justifyContent: 'flex-end' }]}>
        <Button small title="Odustani" onPress={onCancel} />
        <Button small primary title={action} disabled={busy || !reason.trim()} onPress={() => onSend(reason.trim())} />
      </View>
    </View>
  )
}

function ContractorLink({ profileId, name }: { profileId: number; name: string }) {
  const nav = useRootNavigation()
  return (
    <Pressable accessibilityRole="link" hitSlop={10} style={{ flexShrink: 1 }} onPress={() => nav.navigate('ContractorProfile', { profileId, name })}>
      <Text style={[s.h3, { color: colors.accent }]}>{name}</Text>
    </Pressable>
  )
}

const Detail = ({ label, value }: { label: string; value: string }) => (
  <View style={s.row}><Meta>{label}</Meta><Text selectable style={{ flexShrink: 1, textAlign: 'right', fontSize: 15, fontWeight: '600', color: colors.text }}>{value}</Text></View>
)

/** Zahtjevi majstora za provjeru: odobravanje, odbijanje i ukidanje oznake. */
export function AdminVerificationsScreen() {
  const [status, setStatus] = useState<VerificationStatus>('Pending')
  const [rejecting, setRejecting] = useState<number | null>(null)
  const { msg, setMsg, busy, act } = useAction()
  const list = useVerifications(status)
  const pull = usePullToRefresh<FlatList<Verification>>(() => list.refetch())

  const revoke = (v: Verification) => Alert.alert('Ukloniti oznaku?', `${v.contractorName} više neće biti označen kao provjeren majstor.`, [
    { text: 'Odustani', style: 'cancel' },
    { text: 'Ukloni', style: 'destructive', onPress: () => { void act(`/admin/contractors/${v.contractorProfileId}/revoke-verification`, undefined, `Oznaka provjere je uklonjena za ${v.contractorName}.`) } },
  ])

  return (
    <FlatList
      style={s.screen}
      contentContainerStyle={s.content}
      data={list.data ?? []}
      keyExtractor={v => String(v.id)}
      keyboardShouldPersistTaps="handled"
      automaticallyAdjustKeyboardInsets
      {...pull}
      ListHeaderComponent={
        <View style={{ gap: 10 }}>
          <Meta>Sustav provjerava samo da OIB ima 11 znamenki. Prije odobravanja provjerite naziv i OIB u obrtnom ili sudskom registru.</Meta>
          <ScrollView horizontal showsHorizontalScrollIndicator={false} keyboardShouldPersistTaps="handled" style={{ marginHorizontal: -16 }} contentContainerStyle={{ gap: 8, paddingHorizontal: 16 }}>
            {verificationTabs.map(([value, label]) => <Chip key={value} title={label} on={status === value} onPress={() => { setStatus(value); setRejecting(null); setMsg(null) }} />)}
          </ScrollView>
          {msg ? <Notice text={msg.text} ok={msg.ok} /> : null}
          {list.error ? <Notice text={list.error.message} /> : null}
          {list.isLoading ? <Loading /> : null}
        </View>
      }
      ListEmptyComponent={list.data ? <Empty text="Nema zahtjeva u ovoj skupini." /> : undefined}
      renderItem={({ item: v }) => (
        <Card>
          <View style={s.row}><ContractorLink profileId={v.contractorProfileId} name={v.contractorName} /><Meta>{timeAgo(v.submittedAt)}</Meta></View>
          <Detail label="Oblik" value={businessTypeLabel[v.businessType]} />
          <Detail label="Naziv" value={v.businessName} />
          <Detail label="OIB" value={v.oib} />
          <Detail label="E-mail" value={v.contractorEmail} />
          {v.note ? <Text style={s.body}>{v.note}</Text> : null}
          {v.adminNote ? <Text style={s.body}><Text style={{ fontWeight: '700' }}>Razlog odbijanja:</Text> {v.adminNote}</Text> : null}
          {v.status === 'Approved' ? <View style={s.row}><Tag tone="ok">Odobreno</Tag><Button small title="Ukloni oznaku" disabled={busy} onPress={() => revoke(v)} /></View> : null}
          {v.status !== 'Pending' ? null : rejecting === v.id ? (
            <ReasonForm label="Razlog odbijanja (vidi ga majstor)" placeholder="npr. naziv obrta ne odgovara OIB-u" maxLength={1000} action="Odbij zahtjev" busy={busy}
              onCancel={() => setRejecting(null)}
              onSend={async note => { if (await act(`/admin/verifications/${v.id}/reject`, { note }, `Zahtjev majstora ${v.contractorName} je odbijen.`)) setRejecting(null) }} />
          ) : (
            <View style={s.row}>
              <Button title="Odbij" disabled={busy} onPress={() => { setRejecting(v.id); setMsg(null) }} />
              <View style={{ flex: 1 }}><Button primary title="Odobri" disabled={busy} onPress={() => { void act(`/admin/verifications/${v.id}/approve`, undefined, `${v.contractorName} je sada provjeren majstor.`) }} /></View>
            </View>
          )}
        </Card>
      )}
    />
  )
}

/** Moderiranje recenzija. */
export function AdminReviewsScreen() {
  const [filter, setFilter] = useState<'all' | 'hidden'>('all')
  const [hiding, setHiding] = useState<number | null>(null)
  const { msg, setMsg, busy, act } = useAction()
  const list = useQuery({ queryKey: ['admin', 'reviews', filter], queryFn: () => api<AdminReview[]>(`/admin/reviews?hiddenOnly=${filter === 'hidden'}`) })
  const pull = usePullToRefresh<FlatList<AdminReview>>(() => list.refetch())

  return (
    <FlatList
      style={s.screen}
      contentContainerStyle={s.content}
      data={list.data ?? []}
      keyExtractor={r => String(r.id)}
      keyboardShouldPersistTaps="handled"
      automaticallyAdjustKeyboardInsets
      {...pull}
      ListHeaderComponent={
        <View style={{ gap: 10 }}>
          <Meta>Skrivaju se samo recenzije koje krše pravila (uvrede, oglašavanje, osobni podaci), a ne one s niskom ocjenom. Skrivena recenzija ne ulazi u prosječnu ocjenu.</Meta>
          <Segments items={[['all', 'Sve'], ['hidden', 'Skrivene']]} value={filter} onChange={value => { setFilter(value); setHiding(null); setMsg(null) }} />
          {msg ? <Notice text={msg.text} ok={msg.ok} /> : null}
          {list.error ? <Notice text={list.error.message} /> : null}
          {list.isLoading ? <Loading /> : null}
        </View>
      }
      ListEmptyComponent={list.data ? <Empty text="Nema recenzija." /> : undefined}
      renderItem={({ item: r }) => (
        <Card>
          <View style={s.row}>
            <ContractorLink profileId={r.contractorProfileId} name={r.contractorName} />
            <Text accessibilityLabel={`Ocjena ${r.rating} od 5`} style={{ fontSize: 16, letterSpacing: 1, color: colors.text }}>{'★'.repeat(r.rating)}{'☆'.repeat(5 - r.rating)}</Text>
          </View>
          <Meta>{r.clientName}, {dateHr(r.createdAt)}, {r.jobTitle}</Meta>
          <Text style={s.body}>{r.comment || 'Bez komentara.'}</Text>
          <PhotoStrip ids={r.photoIds} path="/reviews/photos" label="Slika završenog rada" />
          {r.reply ? <ReplyText text={r.reply} /> : null}
          {r.isHidden ? <Meta>Skrivena: {r.hiddenReason}</Meta> : null}
          {hiding === r.id ? (
            <ReasonForm label="Razlog skrivanja" placeholder="npr. oglašavanje, uvredljiv sadržaj" maxLength={500} action="Sakrij" busy={busy}
              onCancel={() => setHiding(null)}
              onSend={async reason => { if (await act(`/admin/reviews/${r.id}/hide`, { reason }, 'Recenzija je skrivena.')) setHiding(null) }} />
          ) : r.isHidden
            ? <Button small title="Ponovno prikaži" disabled={busy} onPress={() => { void act(`/admin/reviews/${r.id}/show`, undefined, 'Recenzija je ponovno vidljiva.') }} />
            : <Button small title="Sakrij recenziju" disabled={busy} onPress={() => { setHiding(r.id); setMsg(null) }} />}
        </Card>
      )}
    />
  )
}

const decimal = (n: number) => String(Math.round(n * 10) / 10).replace('.', ',')
function duration(minutes: number | null) {
  if (minutes === null) return '–'
  if (minutes < 60) return `${Math.round(minutes)} min`
  const hours = minutes / 60
  return hours < 48 ? `${decimal(hours)} h` : `${decimal(hours / 24)} dana`
}
const dayMonth = (iso: string) => `${Number(iso.slice(8, 10))}. ${Number(iso.slice(5, 7))}.`

/** Broj zahtjeva po danima; dodir na stupac ispisuje točnu vrijednost. */
function DailyChart({ daily }: { daily: Statistics['daily'] }) {
  const [picked, setPicked] = useState<string | null>(null)
  const peak = Math.max(...daily.map(d => d.jobs), 1)
  const day = daily.find(d => d.date === picked)
  return (
    <View style={{ gap: 6 }}>
      <Meta>{day ? `${dateHr(day.date)} Zahtjevi: ${day.jobs}` : `Najviše u jednom danu: ${peak}. Dodirnite stupac za točan broj.`}</Meta>
      <View style={{ flexDirection: 'row', height: 140, borderBottomWidth: 1, borderBottomColor: colors.borderStrong }}>
        {daily.map(d => (
          <Pressable key={d.date} accessibilityRole="button" accessibilityLabel={`${dateHr(d.date)} Zahtjevi: ${d.jobs}`} onPress={() => setPicked(d.date)}
            style={{ flex: 1, justifyContent: 'flex-end', paddingHorizontal: 1, backgroundColor: d.date === picked ? colors.accentSoft : 'transparent' }}>
            <View style={{ height: `${(d.jobs / peak) * 100}%`, backgroundColor: colors.accent, borderTopLeftRadius: 3, borderTopRightRadius: 3 }} />
          </Pressable>
        ))}
      </View>
      <View style={s.row}><Meta>{dayMonth(daily[0].date)}</Meta><Meta>{dayMonth(daily[daily.length - 1].date)}</Meta></View>
    </View>
  )
}

function Stat({ label, value, note }: { label: string; value: string; note: string }) {
  return <Card style={{ flexBasis: '47%', flexGrow: 1, gap: 4 }}><Meta>{label}</Meta><Text style={s.price}>{value}</Text><Meta>{note}</Meta></Card>
}

/** Pokazatelji za zahtjeve objavljene u odabranom razdoblju. */
export function AdminStatisticsScreen() {
  const [days, setDays] = useState<'7' | '14' | '30'>('30')
  const stats = useQuery({ queryKey: ['admin', 'statistics', days], queryFn: () => api<Statistics>(`/admin/statistics?days=${days}`), placeholderData: keepPreviousData })
  const pull = usePullToRefresh(() => stats.refetch())
  const d = stats.data
  return (
    <ScrollView style={s.screen} contentContainerStyle={s.content}
      {...pull}>
      <Segments items={[['7', '7 dana'], ['14', '14 dana'], ['30', '30 dana']]} value={days} onChange={setDays} />
      {stats.error ? <Notice text={stats.error.message} /> : null}
      {stats.isLoading ? <Loading /> : null}
      {d ? (
        <>
          <Meta>Zahtjevi objavljeni od {dateHr(d.from)} do {dateHr(d.to)} i ponude poslane na njih. Povučene ponude se ne broje.</Meta>
          <View style={[s.wrap, { gap: 12 }]}>
            <Stat label="Objavljeni zahtjevi" value={String(d.jobs)} note={`završeno: ${d.completedJobs}`} />
            <Stat label="Poslane ponude" value={String(d.offers)} note={d.jobs ? `${decimal(d.offers / d.jobs)} po zahtjevu` : 'nema zahtjeva'} />
            <Stat label="Zahtjevi s ponudom" value={d.jobs ? `${Math.round((d.jobsWithOffer / d.jobs) * 100)} %` : '–'} note={`${d.jobsWithOffer} od ${d.jobs}`} />
            <Stat label="Do prve ponude" value={duration(d.averageMinutesToFirstOffer)} note="prosječno vrijeme" />
          </View>
          <Card>
            <Text style={s.h3}>Novi zahtjevi po danima</Text>
            {d.jobs ? <DailyChart key={days} daily={d.daily} /> : <Meta>U ovom razdoblju nema zahtjeva.</Meta>}
          </Card>
          <Card>
            <Text style={s.h3}>Po vrsti usluge</Text>
            {d.categories.map(c => (
              <View key={c.categoryId} style={[s.row, { paddingVertical: 6 }]}>
                <View style={{ flex: 1, gap: 2 }}>
                  <Text style={{ fontSize: 16, fontWeight: '600', color: colors.text }}>{c.category}</Text>
                  <Meta>zahtjevi: {c.jobs}, s ponudom: {c.jobsWithOffer}, ponude: {c.offers}</Meta>
                </View>
                <Text style={{ fontSize: 16, fontWeight: '700', color: colors.text }}>{c.medianPrice === null ? '–' : eur(c.medianPrice)}</Text>
              </View>
            ))}
            <Meta>Desno je medijan cijene. Prikazuje se kad za uslugu postoje barem tri ponude.</Meta>
          </Card>
        </>
      ) : null}
    </ScrollView>
  )
}
