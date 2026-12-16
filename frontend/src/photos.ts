import { api } from './api'

export const MAX_PHOTOS = 3
const MAX_SIDE = 1600

/**
 * Smanjuje sliku na najviše 1600 px i pretvara je u JPEG prije slanja. Zapis kroz canvas uzima u obzir
 * orijentaciju iz EXIF-a, a sam EXIF (s mogućom GPS lokacijom) izostavlja. Poslužitelj ga dodatno uklanja.
 */
export async function preparePhoto(file: File): Promise<Blob> {
  let bitmap: ImageBitmap
  try {
    bitmap = await createImageBitmap(file)
  } catch {
    throw new Error(`Datoteku „${file.name}” preglednik ne može otvoriti kao sliku. Odaberite JPEG ili PNG.`)
  }
  const scale = Math.min(1, MAX_SIDE / Math.max(bitmap.width, bitmap.height))
  const canvas = document.createElement('canvas')
  canvas.width = Math.max(1, Math.round(bitmap.width * scale))
  canvas.height = Math.max(1, Math.round(bitmap.height * scale))
  const ctx = canvas.getContext('2d')!
  ctx.fillStyle = '#fff' // prozirni dijelovi PNG-a inače bi postali crni
  ctx.fillRect(0, 0, canvas.width, canvas.height)
  ctx.drawImage(bitmap, 0, 0, canvas.width, canvas.height)
  bitmap.close()
  return new Promise((resolve, reject) =>
    canvas.toBlob(b => (b ? resolve(b) : reject(new Error('Sliku nije moguće obraditi.'))), 'image/jpeg', 0.85))
}

export function uploadPhoto(jobId: number, photo: Blob) {
  const body = new FormData()
  body.append('file', photo, 'kvar.jpg')
  return api<{ id: number }>(`/jobs/${jobId}/photos`, { method: 'POST', body })
}

export const deletePhoto = (id: number) => api<void>(`/photos/${id}`, { method: 'DELETE' })
