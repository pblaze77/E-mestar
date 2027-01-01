import { useState } from 'react'
import { Keyboard, KeyboardAvoidingView, Modal, Platform, Pressable, ScrollView, StyleSheet, Text, View } from 'react-native'
import { useSafeAreaInsets } from 'react-native-safe-area-context'
import { parsePrice, post, timeAgo, type Job } from './api'
import { ServiceIcon } from './icons'
import { PhotoStrip } from './photos'
import { Button, colors, Field, Meta, Notice, PriceRangeBox, s, usePriceRange } from './ui'
import { LinkButton, VisitPicker } from './VisitBox'

/** Obrazac za ponudu preko popisa ili posla. Upisano se ne gubi slučajnim dodirom izvan obrasca. */
export function OfferSheet({ job, onClose, onSent }: { job: Job; onClose: () => void; onSent: (price: number) => void }) {
  const [price, setPrice] = useState('')
  const [note, setNote] = useState('')
  const [visitAt, setVisitAt] = useState('')
  const [error, setError] = useState('')
  const [busy, setBusy] = useState(false)
  const insets = useSafeAreaInsets()
  const range = usePriceRange(job.serviceCategoryId, job.city, job.id)

  async function send() {
    const value = parsePrice(price)
    if (!value) { setError('Upišite cijenu u eurima, npr. 1200 ili 49,50.'); return }
    setError(''); setBusy(true)
    try {
      await post(`/jobs/${job.id}/offers`, { price: value, note, visitAt })
      onSent(value)
    } catch (e) {
      setError((e as Error).message)
      setBusy(false)
    }
  }

  function outside() {
    Keyboard.dismiss()
    if (!price && !note && !visitAt && !busy) onClose()
  }

  return (
    <Modal visible transparent animationType="fade" onRequestClose={() => { if (!busy) onClose() }}>
      <KeyboardAvoidingView behavior={Platform.OS === 'ios' ? 'padding' : undefined} style={{ flex: 1, justifyContent: 'flex-end', paddingTop: insets.top + 20 }}>
        <Pressable accessibilityRole="button" accessibilityLabel="Zatvori" onPress={outside} style={[StyleSheet.absoluteFill, { backgroundColor: 'rgba(20,23,31,0.45)' }]} />
        <View accessibilityViewIsModal style={{ flexShrink: 1, backgroundColor: '#fff', borderTopLeftRadius: 22, borderTopRightRadius: 22 }}>
          <View style={{ flexDirection: 'row', alignItems: 'center', gap: 12, paddingHorizontal: 20, paddingTop: 18, paddingBottom: 12 }}>
            <ServiceIcon name={job.serviceCategory} size={46} />
            <View style={{ flex: 1 }}>
              <Text accessibilityRole="header" numberOfLines={2} style={s.h2}>{job.title}</Text>
              <Meta>{job.clientName}, {timeAgo(job.createdAt)}</Meta>
            </View>
            <LinkButton title="Odustani" onPress={() => { if (!busy) onClose() }} />
          </View>
          <ScrollView keyboardShouldPersistTaps="handled" contentContainerStyle={{ gap: 14, paddingHorizontal: 20, paddingBottom: insets.bottom + 16 }}>
            <Text style={s.body}>{job.description}</Text>
            <PhotoStrip ids={job.photoIds} size={76} />
            {range.data ? <View style={{ backgroundColor: colors.bg, borderRadius: 12, padding: 14 }}><PriceRangeBox compact range={range.data} /></View> : null}
            <Field label="Cijena (€)" value={price} onChangeText={setPrice} keyboardType="decimal-pad" />
            <VisitPicker label="Kada možete doći" value={visitAt} onChange={setVisitAt} />
            <Field label="Napomena" value={note} onChangeText={setNote} maxLength={1000} multiline placeholder="Što je uključeno u cijenu" />
            {error ? <Notice text={error} /> : null}
            <Button primary title="Pošalji" disabled={busy || !price || !visitAt} onPress={() => { void send() }} />
          </ScrollView>
        </View>
      </KeyboardAvoidingView>
    </Modal>
  )
}
