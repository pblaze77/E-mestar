export const MIN_PASSWORD = 8

/** Je li `longer` isto što i `shorter` s jednim dodanim znakom na bilo kojem mjestu. */
function differsByOne(longer: string, shorter: string) {
  if (longer.length !== shorter.length + 1) return false
  let i = 0
  while (i < shorter.length && longer[i] === shorter[i]) i++
  return longer.slice(i + 1) === shorter.slice(i)
}

/**
 * Tekst skrivene lozinke nakon izmjene na iOS-u. Nakon skrivanja ili povratka u polje iOS pri prvoj
 * izmjeni sam obriše sve upisano, pa se njegovu tekstu vjeruje samo ako se od prijašnjeg razlikuje za
 * jedan znak. Inače se na prijašnji tekst primjenjuje pritisnuta tipka.
 */
export function nextHiddenPassword(before: string, after: string, key: string | null): string {
  if (key === 'Backspace') return differsByOne(before, after) ? after : before.slice(0, -1)
  if (key?.length === 1) return differsByOne(after, before) ? after : before + key
  // Bez tipke: upravitelj lozinki ili lijepljenje upisuje cijeli tekst, a kraći ostatak je iOS-ovo brisanje.
  return after.length > 1 ? after : before || after
}
