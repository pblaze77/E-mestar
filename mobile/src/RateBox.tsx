import { useState } from 'react'
import { Pressable, Text, View } from 'react-native'
import { Icon } from './icons'
import { askForPhotos, LocalPhotos, MAX_PHOTOS } from './photos'
import { Button, colors, Field, Meta, s } from './ui'

const words = ['Loše', 'Slabo', 'Dobro', 'Vrlo dobro', 'Izvrsno']

/** Ocjena majstora nakon završenog posla: pet zvjezdica te komentar i slike, koji nisu obavezni. */
export function RateBox({ onSend }: { onSend: (rating: number, comment: string, photos: string[]) => Promise<unknown> }) {
  const [rating, setRating] = useState(0) // ništa nije unaprijed odabrano, da ocjena bude klijentova
  const [comment, setComment] = useState('')
  const [photos, setPhotos] = useState<string[]>([])
  const [busy, setBusy] = useState(false)
  const send = () => { setBusy(true); void onSend(rating, comment, photos).finally(() => setBusy(false)) }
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
      {rating ? (
        <View style={{ gap: 6 }}>
          <Text style={s.label}>Slike završenog rada (nije obavezno)</Text>
          <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 10 }}>
            <LocalPhotos uris={photos} size={88} onRemove={busy ? undefined : uri => setPhotos(photos.filter(x => x !== uri))} />
            {photos.length < MAX_PHOTOS ? (
              <Pressable accessibilityRole="button" accessibilityLabel="Dodaj sliku završenog rada" disabled={busy}
                onPress={() => askForPhotos(MAX_PHOTOS - photos.length, uris => setPhotos(list => [...list, ...uris].slice(0, MAX_PHOTOS)), 'Dodaj sliku')}
                style={({ pressed }) => [{ width: 88, height: 88, borderRadius: 12, borderWidth: 2, borderStyle: 'dashed', borderColor: '#b9c6ee', backgroundColor: '#f6f8fe', alignItems: 'center', justifyContent: 'center' }, pressed && { opacity: 0.6 }]}>
                <Text style={{ fontSize: 15, fontWeight: '600', color: colors.accent }}>+ Dodaj</Text>
              </Pressable>
            ) : null}
          </View>
          <Meta>Najviše {MAX_PHOTOS}. Vide ih svi koji otvore profil majstora.</Meta>
        </View>
      ) : null}
      <Button title="Pošalji recenziju" primary disabled={!rating || busy} onPress={send} />
    </View>
  )
}
