import { useState } from 'react'

/** Profilna slika, a bez nje (ili ako se ne učita) inicijali. */
export function Avatar({ name, photoId, large }: { name: string; photoId?: string | null; large?: boolean }) {
  const [failed, setFailed] = useState<string>()
  return (
    <div className={`avatar ${large ? 'lg' : ''}`}>
      {photoId && photoId !== failed
        ? <img src={`/api/avatars/${photoId}`} alt="" onError={() => setFailed(photoId)} />
        : name.split(' ').map(s => s[0]).join('')}
    </div>
  )
}
