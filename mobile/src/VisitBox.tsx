import { useState } from 'react'
import { Keyboard, Pressable, Text, View } from 'react-native'
import { useQueryClient } from '@tanstack/react-query'
import { dateHr, post, put } from './api'
import { Calendar } from './Calendar'
import { successHaptic } from './haptics'
import { Icon } from './icons'
import { Button, Chip, colors, Field, Meta, Notice, s } from './ui'
import { visitText } from './visit'

const times = Array.from({ length: 29 }, (_, i) => `${String(7 + Math.floor(i / 2)).padStart(2, '0')}:${i % 2 ? '30' : '00'}`) // 07:00 do 21:00
const toDate = (day: string, time: string) => new Date(`${day}T${time}:00`)

/** Odabir dana i sata dolaska; vrijednost je ISO vrijeme ili prazna dok nije odabrano oboje. */
export function VisitPicker({ label, value, onChange }: { label: string; value: string; onChange: (iso: string) => void }) {
  const [open, setOpen] = useState(false)
  const [day, setDay] = useState('')
  const [time, setTime] = useState('')

  const hours = day ? times.filter(t => toDate(day, t) > new Date()) : []

  function pick(nextDay: string, nextTime: string) {
    const at = nextDay && nextTime ? toDate(nextDay, nextTime) : null
    const valid = at !== null && at > new Date()
    setDay(nextDay); setTime(valid ? nextTime : '')
    onChange(valid ? at.toISOString() : '')
    if (valid) setOpen(false)
  }

  return (
    <View style={{ gap: 8 }}>
      <Text style={s.label}>{label}</Text>
      <Pressable accessibilityRole="button" accessibilityLabel={`${label}: ${value ? visitText(value) : 'Odaberi dan i sat'}`} accessibilityState={{ expanded: open }} onPress={() => { Keyboard.dismiss(); setOpen(!open) }}
        style={({ pressed }) => [s.input, { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' }, pressed && { opacity: 0.6 }]}>
        <Text style={{ fontSize: 16, color: value ? colors.text : '#9aa1ad' }}>{value ? visitText(value) : 'Odaberi dan i sat'}</Text>
        <Icon name="calendar" color={colors.muted} size={20} />
      </Pressable>
      {open && !day ? <Calendar value="" onChange={d => pick(d, '')} /> : null}
      {open && day ? (
        <>
          <View style={s.row}><Text style={s.h3}>{dateHr(day)}</Text><LinkButton title="Drugi dan" onPress={() => pick('', '')} /></View>
          <View style={s.wrap}>
            {hours.map(t => <Chip key={t} title={t} on={time === t} onPress={() => pick(day, t)} />)}
          </View>
          {hours.length === 0 ? <Meta>Za taj dan više nema slobodnih sati. Odaberite drugi dan.</Meta> : null}
        </>
      ) : null}
    </View>
  )
}

const divider = { gap: 10, borderTopWidth: 1, borderTopColor: colors.grey, paddingTop: 12 }

export function LinkButton({ title, onPress, danger = false }: { title: string; onPress: () => void; danger?: boolean }) {
  return (
    <Pressable accessibilityRole="button" hitSlop={10} onPress={onPress} style={{ alignSelf: 'flex-start', paddingVertical: 4 }}>
      <Text style={{ fontSize: 15, fontWeight: '600', color: danger ? colors.danger : colors.accent }}>{title}</Text>
    </Pressable>
  )
}

interface Visit { visitAt: string | null; proposedVisitAt: string | null; visitProposedByClient: boolean }

/** Dogovor termina za posao u izvršenju; novi termin vrijedi tek kad ga druga strana prihvati. */
export function VisitBox({ jobId, visit, isClient }: { jobId: number; visit: Visit; isClient: boolean }) {
  const qc = useQueryClient()
  const [picking, setPicking] = useState(false)
  const [value, setValue] = useState('')
  const [error, setError] = useState('')
  const [busy, setBusy] = useState(false)
  const proposed = visit.proposedVisitAt
  const mine = visit.visitProposedByClient === isClient

  async function act(path: string, body?: unknown) {
    setError(''); setBusy(true)
    try {
      await post(`/jobs/${jobId}/visit${path}`, body)
      setPicking(false); setValue('')
      if (path !== '/decline') successHaptic()
    } catch (e) {
      setError((e as Error).message)
    } finally {
      await Promise.all([['job', String(jobId)], ['jobs'], ['my-offers']].map(queryKey => qc.invalidateQueries({ queryKey })))
      setBusy(false)
    }
  }

  return (
    <View style={divider}>
      <View><Meta>Dolazak majstora</Meta><Text style={s.h3}>{visit.visitAt ? visitText(visit.visitAt) : 'Termin još nije dogovoren'}</Text></View>
      {proposed ? (
        <View style={{ gap: 10, padding: 12, borderRadius: 12, backgroundColor: colors.warnSoft }}>
          <Text style={s.body}>
            {mine ? 'Predložili ste' : isClient ? 'Majstor predlaže' : 'Klijent predlaže'} <Text style={{ fontWeight: '700' }}>{visitText(proposed)}</Text>{mine ? '. Čeka se odgovor.' : ''}
          </Text>
          <View style={{ flexDirection: 'row', gap: 8 }}>
            {!mine && <Button small primary title="Prihvati termin" disabled={busy} onPress={() => { void act('/confirm', { at: proposed }) }} />}
            <Button small title={mine ? 'Povuci prijedlog' : 'Odbij'} disabled={busy} onPress={() => { void act('/decline') }} />
          </View>
        </View>
      ) : null}
      {error ? <Notice text={error} /> : null}
      {picking ? (
        <>
          <VisitPicker label="Novi termin" value={value} onChange={setValue} />
          <View style={{ flexDirection: 'row', gap: 8 }}>
            <Button small primary title="Pošalji prijedlog" disabled={!value || busy} onPress={() => { void act('', { at: value }) }} />
            <Button small title="Odustani" onPress={() => { setPicking(false); setValue('') }} />
          </View>
        </>
      ) : <LinkButton title={visit.visitAt || proposed ? 'Predloži drugi termin' : 'Predloži termin'} onPress={() => setPicking(true)} />}
    </View>
  )
}

/** Klijentova adresa na zahtjevu; mijenja se dok je zahtjev otvoren ili u izvršenju. */
export function AddressBox({ jobId, address, city, open, editable, act }: {
  jobId: number; address: string | null; city: string; open: boolean; editable: boolean; act: (fn: () => Promise<unknown>, text: string) => Promise<unknown>
}) {
  const [value, setValue] = useState<string | null>(null)
  if (value !== null) return (
    <View style={divider}>
      <Field label="Ulica i kućni broj" value={value} onChangeText={setValue} maxLength={200} autoFocus />
      <View style={{ flexDirection: 'row', gap: 8 }}>
        <Button small primary title="Spremi" disabled={!value.trim()} onPress={() => { void act(() => put(`/jobs/${jobId}/address`, { address: value }), 'Adresa je spremljena.').then(() => setValue(null)) }} />
        <Button small title="Odustani" onPress={() => setValue(null)} />
      </View>
    </View>
  )
  return (
    <View style={divider}>
      <View><Meta>Adresa</Meta><Text style={s.h3}>{address ? `${address}, ${city}` : 'Nije upisana'}</Text></View>
      {open ? <Meta>Vidi je samo majstor čiju ponudu prihvatite.</Meta> : null}
      {editable ? <LinkButton title={address ? 'Promijeni adresu' : 'Upiši adresu'} onPress={() => setValue(address ?? '')} /> : null}
    </View>
  )
}
