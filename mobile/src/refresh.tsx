import { useCallback, useRef, useState } from 'react'
import { RefreshControl, type NativeScrollEvent, type NativeSyntheticEvent, type ScrollViewInstance } from 'react-native'
import { useFocusEffect } from '@react-navigation/native'

/** Brz odgovor bi ugasio kružić dok ga iOS još crta, a prekinuta animacija zna ostaviti popis povučenim. */
const MIN_MS = 700
/** Bez odgovora poslužitelja kružić se ne vrti unedogled. */
const MAX_MS = 10_000

const wait = (ms: number) => new Promise(done => setTimeout(done, ms))

/**
 * Osvježavanje povlačenjem; vraćena svojstva idu na ScrollView, FlatList ili SectionList.
 * Kružić se prikazuje samo kad korisnik povuče popis, a ne i pri osvježavanju u pozadini.
 *
 * Kad se zaslon promijeni, navigacija ga odspoji od prozora, a iOS pritom prekine animaciju kružića i popis ostane
 * povučen. Zato popis koji je bio povučen pri povratku dobiva novi kružić i vraća se na vrh.
 */
export function usePullToRefresh<T extends object = ScrollViewInstance>(refetch: () => Promise<unknown>) {
  const ref = useRef<T>(null)
  const [pulling, setPulling] = useState(false)
  const [version, setVersion] = useState(0)
  const run = useRef(0) // povećava se svakim povlačenjem i povratkom, pa staro povlačenje više ne mijenja stanje
  const pulled = useRef(false) // je li popis povučen otkad je zaslon zadnji put otvoren
  const y = useRef(0)

  useFocusEffect(useCallback(() => {
    if (!pulled.current && y.current >= 0) return
    pulled.current = false
    run.current++
    setPulling(false)
    setVersion(v => v + 1)
    if (y.current > 0) return // korisnik je u međuvremenu otišao niže; mjesto na popisu ostaje
    y.current = 0
    const timer = setTimeout(() => {
      const list = ref.current as { getScrollResponder?: () => unknown } | null
      const scroll = list?.getScrollResponder?.() as Pick<ScrollViewInstance, 'scrollTo'> | null | undefined
      scroll?.scrollTo({ y: 0, animated: false })
    }, 50) // nakon što je novi kružić postavljen
    return () => clearTimeout(timer)
  }, []))

  const onScroll = useCallback((e: NativeSyntheticEvent<NativeScrollEvent>) => { y.current = e.nativeEvent.contentOffset.y }, [])

  async function onRefresh() {
    const id = ++run.current
    pulled.current = true
    setPulling(true)
    await Promise.all([Promise.race([refetch().catch(() => undefined), wait(MAX_MS)]), wait(MIN_MS)])
    if (run.current === id) setPulling(false)
  }

  return {
    ref, onScroll, scrollEventThrottle: 16,
    refreshControl: <RefreshControl key={version} refreshing={pulling} onRefresh={() => { void onRefresh() }} />,
  }
}
