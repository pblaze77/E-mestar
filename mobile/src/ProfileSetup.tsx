import * as SecureStore from 'expo-secure-store'
import { Pressable, Text, View } from 'react-native'
import { useQuery, useQueryClient } from '@tanstack/react-query'
import type { ContractorProfile, Verification } from './api'
import { Icon, type IconName } from './icons'
import { useRootNavigation } from './navigation'
import { Card, colors, Meta, s } from './ui'

interface Step { icon: IconName; title: string; done: boolean; text: string; open: () => void }

const hiddenKey = (userId: number) => `erez.setup.hidden.${userId}`
export const forgetSetup = (userId: number) => SecureStore.deleteItemAsync(hiddenKey(userId)).catch(() => {})

/** Je li majstor na ovom uređaju sakrio popis; undefined dok se ne pročita. */
export function useSetupHidden(userId: number | undefined) {
  const qc = useQueryClient()
  const queryKey = ['setup-hidden', userId]
  const { data } = useQuery({
    queryKey, enabled: userId !== undefined, staleTime: Infinity,
    queryFn: () => SecureStore.getItemAsync(hiddenKey(userId!)).then(v => v !== null, () => false),
  })
  const hide = () => {
    qc.setQueryData(queryKey, true)
    void SecureStore.setItemAsync(hiddenKey(userId!), '1').catch(() => {})
  }
  return { hidden: data, hide }
}

const isSent = (p: ContractorProfile, v: Verification | null) => p.isVerified || v?.status === 'Approved' || v?.status === 'Pending'

export const isSetupDone = (p: ContractorProfile, v: Verification | null) =>
  p.services.length > 0 && p.priceList.length > 0 && !!p.photoId && isSent(p, v)

function verificationText(p: ContractorProfile, v: Verification | null) {
  if (p.isVerified || v?.status === 'Approved') return 'Profil je provjeren'
  if (v?.status === 'Pending') return 'Poslano, čeka obradu'
  if (v?.status === 'Rejected') return `Zahtjev je odbijen: ${v.adminNote}`
  if (v?.status === 'Revoked') return 'Oznaka je ukinuta. Možete poslati novi zahtjev.'
  return 'Oznaka uz ime i prvi u pretrazi'
}

/** Popis onoga što novom majstoru nedostaje na profilu. Sakriti se može tek kad su usluge odabrane. */
export function ProfileSetup({ p, verification, onHide }: { p: ContractorProfile; verification: Verification | null; onHide: () => void }) {
  const nav = useRootNavigation()
  const hasServices = p.services.length > 0
  const hasPrices = p.priceList.length > 0
  const steps: Step[] = [
    { icon: 'wrench', title: 'Usluge', done: hasServices, text: hasServices ? p.services.map(x => x.otherService ?? x.category).join(', ') : 'Po njima vas klijenti nalaze',
      open: () => nav.navigate('EditProfile', { section: 'services' }) },
    // Stavka cjenika pripada usluzi, pa se bez usluga prvo otvaraju one.
    { icon: 'euro', title: 'Cjenik', done: hasPrices, text: hasPrices ? `Broj stavki: ${p.priceList.length}` : 'Klijent unaprijed vidi vaše cijene',
      open: () => nav.navigate('EditProfile', { section: hasServices ? 'prices' : 'services' }) },
    { icon: 'camera', title: 'Profilna slika', done: !!p.photoId, text: p.photoId ? 'Dodana' : 'Klijent vidi tko mu dolazi', open: () => nav.navigate('Account') },
    { icon: 'check', title: 'Provjera profila', done: isSent(p, verification), text: verificationText(p, verification), open: () => nav.navigate('Verification') },
  ]
  const done = steps.filter(x => x.done).length
  return (
    <Card>
      <View style={s.row}><Text style={s.h2}>Dovršite profil</Text><Meta>{done} od {steps.length} gotovo</Meta></View>
      <View style={{ flexDirection: 'row', gap: 5 }}>
        {steps.map((x, i) => <View key={x.title} style={{ flex: 1, height: 6, borderRadius: 3, backgroundColor: i < done ? colors.ok : colors.border }} />)}
      </View>
      <View>{steps.map((x, i) => <StepRow key={x.title} step={x} first={i === 0} />)}</View>
      {hasServices ? (
        <Pressable accessibilityRole="button" onPress={onHide} style={({ pressed }) => [{ minHeight: 44, alignItems: 'center', justifyContent: 'center' }, pressed && { opacity: 0.6 }]}>
          <Text style={{ color: colors.accent, fontWeight: '600', fontSize: 15 }}>Sakrij popis</Text>
        </Pressable>
      ) : null}
    </Card>
  )
}

function StepRow({ step: { icon, title, done, text, open }, first }: { step: Step; first: boolean }) {
  return (
    <Pressable accessible accessibilityRole={done ? 'text' : 'button'} accessibilityLabel={`${title}, ${done ? 'gotovo' : 'nije gotovo'}. ${text}`} disabled={done} onPress={open}
      style={({ pressed }) => [{ flexDirection: 'row', alignItems: 'center', gap: 12, minHeight: 64, paddingVertical: 8, borderTopWidth: first ? 0 : 1, borderColor: colors.border }, pressed && { opacity: 0.6 }]}>
      <View style={{ width: 40, height: 40, borderRadius: 20, alignItems: 'center', justifyContent: 'center', backgroundColor: done ? colors.okSoft : colors.accentSoft }}>
        {done ? <Text style={{ color: colors.ok, fontSize: 19, fontWeight: '800' }}>✓</Text> : <Icon name={icon} size={21} color={colors.accent} />}
      </View>
      <View style={{ flex: 1, gap: 1 }}><Text style={s.h3}>{title}</Text><Text numberOfLines={done ? 1 : undefined} style={s.meta}>{text}</Text></View>
      {done ? null : <Icon name="next" size={18} color={colors.accent} />}
    </Pressable>
  )
}
