import type { ReactNode } from 'react'
import { Pressable, Text, View } from 'react-native'
import { Icon } from './icons'
import { PAGE_SIZE, pageNumbers } from './paging'
import { colors, Meta } from './ui'

interface Props { page: number; pages: number; total: number; setPage: (page: number) => void }

function PageButton({ label, on, disabled, onPress, children }: {
  label: string; on?: boolean; disabled?: boolean; onPress: () => void; children: ReactNode
}) {
  return (
    <Pressable accessibilityRole="button" accessibilityLabel={label} accessibilityState={{ selected: on, disabled }} disabled={disabled} onPress={onPress}
      style={{
        width: 44, height: 44, borderRadius: 12, borderWidth: 1, alignItems: 'center', justifyContent: 'center', opacity: disabled ? 0.4 : 1,
        borderColor: on ? colors.accent : colors.borderStrong, backgroundColor: on ? colors.accent : colors.card,
      }}>
      {children}
    </Pressable>
  )
}

/** Brojevi stranica ispod popisa; ne prikazuju se kad sve stane na jednu stranicu. */
export function Pagination({ page, pages, total, setPage }: Props) {
  if (pages === 1) return null
  return (
    <View style={{ alignItems: 'center', gap: 10, paddingVertical: 10 }}>
      <View style={{ flexDirection: 'row', alignItems: 'center', gap: 6 }}>
        <PageButton label="Prethodna stranica" disabled={page === 1} onPress={() => setPage(page - 1)}><Icon name="back" color={colors.text} size={20} /></PageButton>
        {pageNumbers(page, pages, 0).map((n, i) => n === null
          ? <Meta key={`razmak-${i}`}>…</Meta>
          : (
            <PageButton key={n} label={`Stranica ${n}`} on={n === page} onPress={() => setPage(n)}>
              <Text style={{ fontSize: 16, fontWeight: '600', color: n === page ? '#ffffff' : colors.text }}>{n}</Text>
            </PageButton>
          ))}
        <PageButton label="Sljedeća stranica" disabled={page === pages} onPress={() => setPage(page + 1)}><Icon name="next" color={colors.text} size={20} /></PageButton>
      </View>
      <Meta>Prikazano {(page - 1) * PAGE_SIZE + 1}–{Math.min(page * PAGE_SIZE, total)} od {total}</Meta>
    </View>
  )
}
