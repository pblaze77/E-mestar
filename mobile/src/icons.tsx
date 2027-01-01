import { View } from 'react-native'
import Svg, { Path } from 'react-native-svg'

/** Crteži na mreži 24 × 24; ključ je isti kao u logotipu na webu. */
const paths = {
  send: 'M12 19V5M5.5 11.5L12 5l6.5 6.5',
  camera: 'M8.5 6.5L10 4h4l1.5 2.5H20a1 1 0 0 1 1 1V19a1 1 0 0 1-1 1H4a1 1 0 0 1-1-1V7.5a1 1 0 0 1 1-1zM12 9.5a3.5 3.5 0 1 1 0 7 3.5 3.5 0 0 1 0-7z',
  pencil: 'M4 20l1-4.2L16.2 4.6a1.7 1.7 0 0 1 2.4 0l.8.8a1.7 1.7 0 0 1 0 2.4L8.2 19zM14.2 6.6l3.2 3.2',
  wrench: 'M14.7 6.3a4 4 0 0 0-5.4 5.4L3 18l3 3 6.3-6.3a4 4 0 0 0 5.4-5.4l-2.5 2.5-2.4-.6-.6-2.4z',
  house: 'M3.5 11L12 3.5l8.5 7.5M5.5 9.5V20h13V9.5M10 20v-5.5h4V20',
  pin: 'M12 21s-7-6.2-7-11.5a7 7 0 0 1 14 0C19 14.8 12 21 12 21zM12 7a2.5 2.5 0 1 1 0 5 2.5 2.5 0 0 1 0-5z',
  back: 'M14.5 5.5L8 12l6.5 6.5',
  next: 'M9.5 5.5L16 12l-6.5 6.5',
  plus: 'M12 5v14M5 12h14',
  chat: 'M21 11.5a8 8 0 0 1-8.2 8H4l1.7-3.1A8 8 0 1 1 21 11.5z',
  person: 'M12 4a4 4 0 1 1 0 8 4 4 0 0 1 0-8zM4.5 20.5a7.5 7.5 0 0 1 15 0z',
  search: 'M11 4a7 7 0 1 1 0 14 7 7 0 0 1 0-14zM16.2 16.2L21 21',
  euro: 'M18 6.8a7 7 0 1 0 0 10.4M3.5 10.5H13M3.5 13.5H13',
  star: 'M12 3.5l2.6 5.4 5.9.8-4.3 4.1 1 5.9-5.2-2.8-5.2 2.8 1-5.9L3.5 9.7l5.9-.8z',
  down: 'M6 9.5l6 6 6-6',
  check: 'M12 3.5a8.5 8.5 0 1 1 0 17 8.5 8.5 0 0 1 0-17zM8.3 12.3l2.6 2.6 4.8-5.3',
  calendar: 'M5 5.5h14a1 1 0 0 1 1 1V19a1 1 0 0 1-1 1H5a1 1 0 0 1-1-1V6.5a1 1 0 0 1 1-1zM4 10h16M8.5 3v4M15.5 3v4',
  chart: 'M4 20.5h16M6.5 17v-5M12 17V5M17.5 17V9',
  drop: 'M12 3s6.5 6.8 6.5 11.3a6.5 6.5 0 0 1-13 0C5.5 9.8 12 3 12 3z',
  bolt: 'M13 2.5L4.8 13.5H11L10 21.5l8.2-11H12z',
  hammer: 'M11 5.5L14.5 2l7 7-3.5 3.5zM13.8 8.8L4 18.6a1.7 1.7 0 0 0 2.4 2.4l9.8-9.8',
  roller: 'M5 3h12a1 1 0 0 1 1 1v4a1 1 0 0 1-1 1H5a1 1 0 0 1-1-1V4a1 1 0 0 1 1-1zM18 6h3v6h-9v3M10.5 15h3v6h-3z',
  cabinet: 'M5 3h14a1 1 0 0 1 1 1v14a1 1 0 0 1-1 1H5a1 1 0 0 1-1-1V4a1 1 0 0 1 1-1zM12 3v16M9 10v2.5M15 10v2.5M7 19v2.5M17 19v2.5',
  toolbox: 'M4 9h16a1 1 0 0 1 1 1v9a1 1 0 0 1-1 1H4a1 1 0 0 1-1-1v-9a1 1 0 0 1 1-1zM8 9V5h8v4M3 14h6M15 14h6M9 12.5h6v3H9z',
}
export type IconName = keyof typeof paths

export function Icon({ name, color, size = 24, fill = 'none', width = 1.9 }: {
  name: IconName; color: string; size?: number; fill?: string; width?: number
}) {
  return (
    <Svg width={size} height={size} viewBox="0 0 24 24" fill={fill} stroke={color} strokeWidth={width} strokeLinecap="round" strokeLinejoin="round">
      <Path d={paths[name]} />
    </Svg>
  )
}

/** Svaka vrsta usluge ima svoju ikonu i boje (podloga, crtež), pa se posao prepoznaje i bez čitanja. */
export const services = {
  'Vodoinstalater': ['drop', '#dff1f6', '#0b6179'], 'Električar': ['bolt', '#fdf1c9', '#7d5800'], 'Stolar': ['hammer', '#f3e6d8', '#774619'],
  'Ličilac': ['roller', '#f8e2ea', '#962a53'], 'Montaža namještaja': ['cabinet', '#e7e6f6', '#4d4689'],
} satisfies Record<string, [IconName, string, string]>
export const other: [IconName, string, string] = ['toolbox', '#e9ecef', '#48505c']
export const serviceStyle = (name: string) => (services as Record<string, [IconName, string, string]>)[name] ?? other

export function ServiceIcon({ name, size = 46 }: { name: string; size?: number }) {
  const [icon, bg, fg] = serviceStyle(name)
  return (
    <View accessible accessibilityLabel={name} style={{ width: size, height: size, borderRadius: size * 0.28, backgroundColor: bg, alignItems: 'center', justifyContent: 'center' }}>
      <Icon name={icon} color={fg} size={size * 0.54} />
    </View>
  )
}
