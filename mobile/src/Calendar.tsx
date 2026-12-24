import { useState } from 'react'
import { Pressable, Text, View } from 'react-native'
import { dateHr, todayIso } from './api'
import { Icon } from './icons'
import { colors, s } from './ui'

const months = ['Siječanj', 'Veljača', 'Ožujak', 'Travanj', 'Svibanj', 'Lipanj', 'Srpanj', 'Kolovoz', 'Rujan', 'Listopad', 'Studeni', 'Prosinac']
const weekDays = ['P', 'U', 'S', 'Č', 'P', 'S', 'N']

/** Mjesečni kalendar za odabir jednog dana, od današnjeg nadalje. Datumi su u obliku GGGG-MM-DD. */
export function Calendar({ value, onChange }: { value: string; onChange: (iso: string) => void }) {
  const today = todayIso()
  const [year, setYear] = useState(Number((value || today).slice(0, 4)))
  const [month, setMonth] = useState(Number((value || today).slice(5, 7)) - 1)

  const offset = (new Date(year, month, 1).getDay() + 6) % 7 // tjedan počinje ponedjeljkom
  const count = new Date(year, month + 1, 0).getDate()
  const cells = [...Array<null>(offset).fill(null), ...Array.from({ length: count }, (_, i) => i + 1)]
  while (cells.length % 7) cells.push(null)
  const weeks = Array.from({ length: cells.length / 7 }, (_, i) => cells.slice(i * 7, i * 7 + 7))
  const isFirst = todayIso(new Date(year, month, 1)).slice(0, 7) <= today.slice(0, 7)

  const move = (by: number) => {
    const d = new Date(year, month + by, 1)
    setYear(d.getFullYear()); setMonth(d.getMonth())
  }
  const arrow = (name: 'back' | 'next', label: string, by: number, disabled = false) => (
    <Pressable accessibilityRole="button" accessibilityLabel={label} disabled={disabled} onPress={() => move(by)}
      style={{ width: 44, height: 44, alignItems: 'center', justifyContent: 'center', opacity: disabled ? 0.3 : 1 }}>
      <Icon name={name} color={colors.accent} />
    </Pressable>
  )

  return (
    <View style={{ borderWidth: 1, borderColor: colors.border, borderRadius: 12, padding: 6 }}>
      <View style={s.row}>
        {arrow('back', 'Prethodni mjesec', -1, isFirst)}
        <Text style={s.h3}>{months[month]} {year}.</Text>
        {arrow('next', 'Sljedeći mjesec', 1)}
      </View>
      <View style={{ flexDirection: 'row' }}>
        {weekDays.map((d, i) => <Text key={i} style={[s.meta, { flex: 1, textAlign: 'center', paddingVertical: 4 }]}>{d}</Text>)}
      </View>
      {weeks.map((week, w) => (
        <View key={w} style={{ flexDirection: 'row' }}>
          {week.map((day, i) => {
            if (!day) return <View key={i} style={{ flex: 1 }} />
            const iso = todayIso(new Date(year, month, day))
            const on = iso === value
            const past = iso < today
            return (
              <Pressable key={i} accessibilityRole="button" accessibilityLabel={dateHr(iso)} accessibilityState={{ selected: on, disabled: past }}
                disabled={past} onPress={() => onChange(iso)} style={{ flex: 1, height: 44, alignItems: 'center', justifyContent: 'center' }}>
                <View style={{ width: 38, height: 38, borderRadius: 19, alignItems: 'center', justifyContent: 'center', backgroundColor: on ? colors.accent : 'transparent' }}>
                  <Text style={{ fontSize: 16, fontWeight: on || iso === today ? '700' : '400', color: on ? '#fff' : past ? '#b4bac4' : colors.text }}>{day}</Text>
                </View>
              </Pressable>
            )
          })}
        </View>
      ))}
    </View>
  )
}
