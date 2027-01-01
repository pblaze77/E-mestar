import { useState } from 'react'
import { Pressable, Text, View } from 'react-native'
import { Icon } from './icons'
import { Button, colors, Field, s } from './ui'

const words = ['Loše', 'Slabo', 'Dobro', 'Vrlo dobro', 'Izvrsno']

/** Ocjena majstora nakon završenog posla: pet zvjezdica i komentar koji nije obavezan. */
export function RateBox({ onSend }: { onSend: (rating: number, comment: string) => Promise<unknown> }) {
  const [rating, setRating] = useState(0) // ništa nije unaprijed odabrano, da ocjena bude klijentova
  const [comment, setComment] = useState('')
  const [busy, setBusy] = useState(false)
  const send = () => { setBusy(true); void onSend(rating, comment).finally(() => setBusy(false)) }
  return (
    <View style={{ gap: 12, borderTopWidth: 1, borderTopColor: colors.border, paddingTop: 16 }}>
      <Text style={[s.h2, { textAlign: 'center' }]}>Koliko ste zadovoljni poslom?</Text>
      <View accessibilityRole="radiogroup" style={{ flexDirection: 'row', justifyContent: 'center' }}>
        {words.map((word, i) => {
          const on = i < rating
          return (
            <Pressable key={word} accessibilityRole="radio" accessibilityState={{ checked: rating === i + 1 }} accessibilityLabel={`${i + 1} od 5, ${word.toLowerCase()}`} onPress={() => setRating(i + 1)}
              style={{ width: 58, height: 58, alignItems: 'center', justifyContent: 'center' }}>
              <Icon name="star" size={46} width={1.4} color={on ? '#f0a300' : '#b4bac5'} fill={on ? '#f0a300' : 'none'} />
            </Pressable>
          )
        })}
      </View>
      <Text accessibilityElementsHidden importantForAccessibility="no" style={{ textAlign: 'center', fontSize: 16, fontWeight: '600', color: colors.muted }}>{rating ? words[rating - 1] : 'Dodirnite zvjezdicu'}</Text>
      {rating ? <Field label="Komentar (nije obavezno)" value={comment} onChangeText={setComment} maxLength={1000} multiline autoCapitalize="sentences" placeholder="Što je bilo dobro, a što bi moglo bolje" /> : null}
      <Button title="Pošalji recenziju" primary disabled={!rating || busy} onPress={send} />
    </View>
  )
}
