import { useQuery } from '@tanstack/react-query'
import { getOptional, type PriceRange } from './api'

export function usePriceRange(categoryId: number | undefined, city?: string, excludeJobId?: number) {
  const params = new URLSearchParams()
  if (categoryId) params.set('categoryId', String(categoryId))
  if (city) params.set('city', city)
  if (excludeJobId) params.set('excludeJobId', String(excludeJobId))
  return useQuery({
    queryKey: ['price-range', params.toString()],
    queryFn: () => getOptional<PriceRange>(`/prices/range?${params}`),
    enabled: !!categoryId,
  })
}

export type PricePosition = 'below' | 'within' | 'above'

export function pricePosition(price: number, r: PriceRange): PricePosition {
  return price < r.low ? 'below' : price > r.high ? 'above' : 'within'
}

export const positionLabel: Record<PricePosition, string> = {
  below: 'ispod uobičajenog',
  within: 'uobičajena cijena',
  above: 'iznad uobičajenog',
}
