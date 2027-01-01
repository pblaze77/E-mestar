import { useState } from 'react'
import { Keyboard, Modal, Pressable, ScrollView, StyleSheet, Text, View } from 'react-native'
import { useSafeAreaInsets } from 'react-native-safe-area-context'
import { Icon, type IconName } from './icons'
import { colors, s } from './ui'

/** Jedno polje s odabranom vrijednošću; dodir otvara popis s dna zaslona, pa radi jednako za dvije i za dvadeset stavki. */
export function Picker<T extends string>({ title, icon, items, value, placeholder = '', onChange }: {
  title: string; icon: IconName; items: [T, string][]; value: T | null; placeholder?: string; onChange: (value: T) => void
}) {
  const [open, setOpen] = useState(false)
  const insets = useSafeAreaInsets()
  const label = items.find(([v]) => v === value)?.[1] ?? value
  const shown = label || placeholder
  const close = () => setOpen(false)
  return (
    <>
      <Pressable accessibilityRole="button" accessibilityLabel={label ? `${title}: ${label}. Promijeni` : `${title}: ${placeholder}`} onPress={() => { Keyboard.dismiss(); setOpen(true) }}
        style={({ pressed }) => [s.input, { flexDirection: 'row', alignItems: 'center', gap: 10 }, pressed && { opacity: 0.6 }]}>
        <Icon name={icon} color={colors.accent} size={20} />
        <Text numberOfLines={1} style={{ flex: 1, fontSize: 16, fontWeight: label ? '600' : '400', color: label ? colors.text : '#9aa1ad' }}>{shown}</Text>
        <Icon name="down" color={colors.muted} size={20} />
      </Pressable>
      <Modal visible={open} transparent animationType="fade" onRequestClose={close}>
        <View style={{ flex: 1, justifyContent: 'flex-end' }}>
          <Pressable accessibilityRole="button" accessibilityLabel="Zatvori" onPress={close} style={[StyleSheet.absoluteFill, { backgroundColor: 'rgba(20,23,31,0.45)' }]} />
          <View accessibilityViewIsModal style={{ maxHeight: '70%', backgroundColor: '#fff', borderTopLeftRadius: 22, borderTopRightRadius: 22, paddingTop: 18, paddingBottom: insets.bottom + 8 }}>
            <Text accessibilityRole="header" style={[s.h2, { paddingHorizontal: 20, paddingBottom: 8 }]}>{title}</Text>
            <ScrollView>
              {items.map(([v, text], i) => {
                const on = v === value
                return (
                  <Pressable key={v} accessibilityRole="button" accessibilityState={{ selected: on }} onPress={() => { close(); onChange(v) }}
                    style={({ pressed }) => [{ minHeight: 54, marginHorizontal: 20, flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', borderTopWidth: i ? 1 : 0, borderColor: colors.border }, pressed && { opacity: 0.6 }]}>
                    <Text style={{ fontSize: 17, fontWeight: on ? '700' : '400', color: on ? colors.accent : colors.text }}>{text}</Text>
                    {on ? <Icon name="check" color={colors.accent} size={22} /> : null}
                  </Pressable>
                )
              })}
            </ScrollView>
          </View>
        </View>
      </Modal>
    </>
  )
}
