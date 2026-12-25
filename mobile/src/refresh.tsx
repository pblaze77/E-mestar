import { useCallback, useRef, useState } from 'react'
import { RefreshControl } from 'react-native'
import { useFocusEffect } from '@react-navigation/native'

const MAX_MS = 10_000

/**
 * Osvježavanje povlačenjem. Kružić se prikazuje samo kad korisnik povuče popis, a ne i pri osvježavanju u pozadini:
 * iOS ga zna ostaviti upaljenog ako se upali ili ugasi dok zaslon nije vidljiv.
 */
export function usePullToRefresh(refetch: () => Promise<unknown>) {
  const [pulling, setPulling] = useState(false)
  const [version, setVersion] = useState(0)
  const run = useRef(0) // redni broj povlačenja koje je u tijeku; 0 kad ga nema
  const count = useRef(0)

  // Tko ode sa zaslona usred osvježavanja, pri povratku dobiva novi, ugašeni kružić.
  useFocusEffect(useCallback(() => () => {
    if (!run.current) return
    run.current = 0
    setPulling(false)
    setVersion(v => v + 1)
  }, []))

  async function onRefresh() {
    const id = ++count.current
    run.current = id
    setPulling(true)
    await Promise.race([refetch().catch(() => undefined), new Promise(done => setTimeout(done, MAX_MS))])
    if (run.current !== id) return
    run.current = 0
    setPulling(false)
  }

  return <RefreshControl key={version} refreshing={pulling} onRefresh={() => { void onRefresh() }} />
}
