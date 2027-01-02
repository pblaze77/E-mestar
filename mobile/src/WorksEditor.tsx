import { useState } from 'react'
import { Alert, Keyboard, KeyboardAvoidingView, Modal, Platform, Pressable, ScrollView, StyleSheet, Text, View } from 'react-native'
import { useSafeAreaInsets } from 'react-native-safe-area-context'
import { useQueryClient } from '@tanstack/react-query'
import { api, put, type WorkPhoto } from './api'
import { successHaptic } from './haptics'
import { MAX_WORKS, PhotoButtons, PhotoStrip, uploadWork, WorkPhotos } from './photos'
import { Button, Card, Field, Meta, Notice, s } from './ui'
import { LinkButton } from './VisitBox'

/** Slike radova na profilu majstora. Svaka se sprema odmah, pa ovdje nema zajedničkog gumba za spremanje. */
export function WorksEditor({ works }: { works: WorkPhoto[] }) {
  const qc = useQueryClient()
  const [progress, setProgress] = useState('')
  const [open, setOpen] = useState<WorkPhoto | null>(null)
  const refresh = () => qc.invalidateQueries({ queryKey: ['contractor'] })

  async function add(uris: string[]) {
    try {
      for (const [i, uri] of uris.entries()) {
        setProgress(uris.length > 1 ? `Šalje se ${i + 1} od ${uris.length}…` : 'Šalje se…')
        await uploadWork(uri)
      }
      successHaptic()
    } finally {
      setProgress('')
      await refresh() // i nakon greške, jer je dio slika možda spremljen
    }
  }

  return (
    <Card>
      <View style={s.row}><Text style={s.h3}>Slike radova</Text><Meta>{works.length} od {MAX_WORKS}</Meta></View>
      <Meta>{works.length ? 'Dodirnite sliku za opis ili brisanje.' : 'Klijent ih vidi na vrhu vašeg profila i lakše se odluči.'}</Meta>
      <WorkPhotos works={works} onPress={setOpen} />
      {progress ? <Meta>{progress}</Meta> : null}
      {works.length < MAX_WORKS ? <PhotoButtons wide count={works.length} max={MAX_WORKS} onAdd={add} /> : <Meta>Dodali ste najveći broj slika.</Meta>}
      {open ? <WorkSheet key={open.id} work={open} onClose={() => setOpen(null)} onChanged={() => { setOpen(null); void refresh() }} /> : null}
    </Card>
  )
}

/** Opis i brisanje jedne slike. */
function WorkSheet({ work, onClose, onChanged }: { work: WorkPhoto; onClose: () => void; onChanged: () => void }) {
  const insets = useSafeAreaInsets()
  const [caption, setCaption] = useState(work.caption)
  const [error, setError] = useState('')
  const [busy, setBusy] = useState(false)
  const unchanged = caption.trim() === work.caption
  const path = `/contractors/me/works/${work.id}`

  async function act(fn: () => Promise<unknown>) {
    setError(''); setBusy(true)
    try {
      await fn()
      onChanged()
    } catch (e) {
      setError((e as Error).message)
      setBusy(false)
    }
  }
  const remove = () => Alert.alert('Obrisati sliku?', 'Klijenti je više neće vidjeti na vašem profilu.', [
    { text: 'Odustani', style: 'cancel' },
    { text: 'Obriši', style: 'destructive', onPress: () => { void act(() => api(path, { method: 'DELETE' })) } },
  ])

  return (
    <Modal visible transparent animationType="fade" onRequestClose={() => { if (!busy) onClose() }}>
      <KeyboardAvoidingView behavior={Platform.OS === 'ios' ? 'padding' : undefined} style={{ flex: 1, justifyContent: 'flex-end', paddingTop: insets.top + 20 }}>
        <Pressable accessibilityRole="button" accessibilityLabel="Zatvori" onPress={() => { Keyboard.dismiss(); if (unchanged && !busy) onClose() }} style={[StyleSheet.absoluteFill, { backgroundColor: 'rgba(20,23,31,0.45)' }]} />
        <View accessibilityViewIsModal style={{ flexShrink: 1, backgroundColor: '#fff', borderTopLeftRadius: 22, borderTopRightRadius: 22 }}>
          <View style={[s.row, { paddingHorizontal: 20, paddingTop: 18, paddingBottom: 12 }]}>
            <Text accessibilityRole="header" style={s.h2}>Slika rada</Text>
            <LinkButton title="Odustani" onPress={() => { if (!busy) onClose() }} />
          </View>
          <ScrollView keyboardShouldPersistTaps="handled" contentContainerStyle={{ gap: 14, paddingHorizontal: 20, paddingBottom: insets.bottom + 16 }}>
            <View style={{ alignItems: 'center' }}><PhotoStrip ids={[work.id]} path="/works" label="Slika rada" size={200} /></View>
            <Field label="Opis (nije obavezno)" value={caption} onChangeText={setCaption} maxLength={80} autoCapitalize="sentences" placeholder="npr. Zamjena bojlera" />
            {error ? <Notice text={error} /> : null}
            <Button primary title="Spremi opis" disabled={busy || unchanged} onPress={() => { void act(() => put(path, { caption: caption.trim() })) }} />
            <Button danger title="Obriši sliku" disabled={busy} onPress={remove} />
          </ScrollView>
        </View>
      </KeyboardAvoidingView>
    </Modal>
  )
}
