import { useEffect, useState } from 'react'
import { useLocation, useNavigate } from 'react-router-dom'

/**
 * Korak obrasca zapisan u povijesti preglednika, pa tipka za natrag vraća jedan korak, a upisano ostaje.
 * Nakon ponovnog učitavanja upisanog više nema, zato se kreće od prvog koraka.
 */
export function useSteps(first = 0) {
  const navigate = useNavigate()
  const { state, search } = useLocation()
  const [reached, setReached] = useState(0)
  const saved = (state as { step?: number } | null)?.step ?? 0
  const step = Math.max(Math.min(saved, reached), first)

  useEffect(() => {
    if (saved) navigate({ search }, { replace: true })
    // eslint-disable-next-line react-hooks/exhaustive-deps -- samo pri otvaranju stranice
  }, [])
  useEffect(() => { window.scrollTo(0, 0) }, [step])

  const go = (to: number) => {
    if (to < step) { navigate(to - step); return }
    setReached(Math.max(reached, to))
    navigate({ search }, { state: { step: to } })
  }
  return { step, go }
}
