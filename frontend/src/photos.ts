import { api, type User } from './api'

export const MAX_PHOTOS = 3
const MAX_SIDE = 1600
const AVATAR_SIDE = 512

/**
 * Smanjuje sliku na najviše 1600 px i pretvara je u JPEG prije slanja. Zapis kroz canvas uzima u obzir
 * orijentaciju iz EXIF-a, a sam EXIF (s mogućom GPS lokacijom) izostavlja. Poslužitelj ga dodatno uklanja.
 */
export async function preparePhoto(file: File): Promise<Blob> {
  const bitmap = await open(file)
  const scale = Math.min(1, MAX_SIDE / Math.max(bitmap.width, bitmap.height))
  return toJpeg(bitmap, Math.max(1, Math.round(bitmap.width * scale)), Math.max(1, Math.round(bitmap.height * scale)))
}

/** Izrezuje sredinu slike u kvadrat za profilnu sliku. */
export async function prepareAvatar(file: File): Promise<Blob> {
  const bitmap = await open(file)
  const side = Math.min(AVATAR_SIDE, bitmap.width, bitmap.height)
  return toJpeg(bitmap, side, side)
}

async function open(file: File): Promise<ImageBitmap> {
  try {
    return await createImageBitmap(file)
  } catch {
    throw new Error(`Datoteku „${file.name}” preglednik ne može otvoriti kao sliku. Odaberite JPEG ili PNG.`)
  }
}

/** Slika ispunjava zadanu veličinu, a višak s rubova se odreže. */
function toJpeg(bitmap: ImageBitmap, width: number, height: number): Promise<Blob> {
  const canvas = document.createElement('canvas')
  canvas.width = width
  canvas.height = height
  const ctx = canvas.getContext('2d')!
  ctx.fillStyle = '#fff' // prozirni dijelovi PNG-a inače bi postali crni
  ctx.fillRect(0, 0, canvas.width, canvas.height)
  const scale = Math.max(width / bitmap.width, height / bitmap.height)
  const w = bitmap.width * scale, h = bitmap.height * scale
  ctx.drawImage(bitmap, (width - w) / 2, (height - h) / 2, w, h)
  bitmap.close()
  return new Promise((resolve, reject) =>
    canvas.toBlob(b => (b ? resolve(b) : reject(new Error('Sliku nije moguće obraditi.'))), 'image/jpeg', 0.85))
}

export function uploadPhoto(jobId: number, photo: Blob) {
  const body = new FormData()
  body.append('file', photo, 'kvar.jpg')
  return api<{ id: number }>(`/jobs/${jobId}/photos`, { method: 'POST', body })
}

export function uploadAvatar(photo: Blob) {
  const body = new FormData()
  body.append('file', photo, 'profil.jpg')
  return api<User>('/avatars', { method: 'POST', body })
}

export const deleteAvatar = () => api<User>('/avatars', { method: 'DELETE' })

export const deletePhoto = (id: number) => api<void>(`/photos/${id}`, { method: 'DELETE' })
