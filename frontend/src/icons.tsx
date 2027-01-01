/** Crteži na mreži 24 × 24, isti kao u mobilnoj aplikaciji. */
const paths = {
  back: 'M14.5 5.5L8 12l6.5 6.5',
  next: 'M9.5 5.5L16 12l-6.5 6.5',
  check: 'M12 3.5a8.5 8.5 0 1 1 0 17 8.5 8.5 0 0 1 0-17zM8.3 12.3l2.6 2.6 4.8-5.3',
  wrench: 'M14.7 6.3a4 4 0 0 0-5.4 5.4L3 18l3 3 6.3-6.3a4 4 0 0 0 5.4-5.4l-2.5 2.5-2.4-.6-.6-2.4z',
  euro: 'M18 6.8a7 7 0 1 0 0 10.4M3.5 10.5H13M3.5 13.5H13',
  camera: 'M8.5 6.5L10 4h4l1.5 2.5H20a1 1 0 0 1 1 1V19a1 1 0 0 1-1 1H4a1 1 0 0 1-1-1V7.5a1 1 0 0 1 1-1zM12 9.5a3.5 3.5 0 1 1 0 7 3.5 3.5 0 0 1 0-7z',
  tick: 'M5 12.5l4.5 4.5L19 7.5',
  drop: 'M12 3s6.5 6.8 6.5 11.3a6.5 6.5 0 0 1-13 0C5.5 9.8 12 3 12 3z',
  bolt: 'M13 2.5L4.8 13.5H11L10 21.5l8.2-11H12z',
  hammer: 'M11 5.5L14.5 2l7 7-3.5 3.5zM13.8 8.8L4 18.6a1.7 1.7 0 0 0 2.4 2.4l9.8-9.8',
  roller: 'M5 3h12a1 1 0 0 1 1 1v4a1 1 0 0 1-1 1H5a1 1 0 0 1-1-1V4a1 1 0 0 1 1-1zM18 6h3v6h-9v3M10.5 15h3v6h-3z',
  cabinet: 'M5 3h14a1 1 0 0 1 1 1v14a1 1 0 0 1-1 1H5a1 1 0 0 1-1-1V4a1 1 0 0 1 1-1zM12 3v16M9 10v2.5M15 10v2.5M7 19v2.5M17 19v2.5',
  toolbox: 'M4 9h16a1 1 0 0 1 1 1v9a1 1 0 0 1-1 1H4a1 1 0 0 1-1-1v-9a1 1 0 0 1 1-1zM8 9V5h8v4M3 14h6M15 14h6M9 12.5h6v3H9z',
}
export type IconName = keyof typeof paths

export function Icon({ name, size = 24, width = 1.9 }: { name: IconName; size?: number; width?: number }) {
  return <svg width={size} height={size} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth={width} strokeLinecap="round" strokeLinejoin="round" aria-hidden="true"><path d={paths[name]} /></svg>
}
