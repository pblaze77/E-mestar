import type { IconName } from './icons'

/** Svaka vrsta usluge ima svoju ikonu i boje (podloga, crtež), pa se posao prepoznaje i bez čitanja. */
export const services = {
  'Vodoinstalater': ['drop', '#dff1f6', '#0b6179'], 'Električar': ['bolt', '#fdf1c9', '#7d5800'], 'Stolar': ['hammer', '#f3e6d8', '#774619'],
  'Ličilac': ['roller', '#f8e2ea', '#962a53'], 'Montaža namještaja': ['cabinet', '#e7e6f6', '#4d4689'],
} satisfies Record<string, [IconName, string, string]>
export const other: [IconName, string, string] = ['toolbox', '#e9ecef', '#48505c']
export const serviceStyle = (name: string) => (services as Record<string, [IconName, string, string]>)[name] ?? other

/** Boje soba u crtežu kuće: svaka soba pripada jednoj usluzi. */
export const palette = {
  tap: services['Vodoinstalater'], lamp: services['Električar'], wall: services['Ličilac'],
  wardrobe: services['Montaža namještaja'], door: services['Stolar'],
}
export const sceneColor = (name: keyof typeof palette) => palette[name][1]
