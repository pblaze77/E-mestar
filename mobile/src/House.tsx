import type { ReactNode } from 'react'
import Svg, { Circle, G, Path, Rect } from 'react-native-svg'
import { other, services } from './icons'

const palette = {
  tap: services['Vodoinstalater'], lamp: services['Električar'], wall: services['Ličilac'],
  wardrobe: services['Montaža namještaja'], door: services['Stolar'],
}

/** Soba: podloga i crtež u bojama usluge kojoj pripada. */
function Room({ x, y, w, of, children }: { x: number; y: number; w: number; of: keyof typeof palette; children: ReactNode }) {
  const [, bg, fg] = palette[of]
  return (
    <G x={x} y={y}>
      <Rect width={w} height={94} rx={6} fill={bg} />
      <G stroke={fg} strokeWidth={2.4} strokeLinecap="round" strokeLinejoin="round" fill="none">{children}</G>
    </G>
  )
}

const Tap = () => (
  <>
    <Path d="M30 58h56v6a16 16 0 0 1-16 16H46a16 16 0 0 1-16-16zM58 80v14" fill="#fff" />
    <Path d="M80 58V34a9 9 0 0 0-18 0v5M74 45h12" />
    <Path d="M62 45.5s3.5 3.7 3.5 6a3.5 3.5 0 0 1-7 0c0-2.3 3.5-6 3.5-6z" fill={palette.tap[2]} strokeWidth={0} />
    <Rect x={108} y={18} width={26} height={34} rx={13} fill="#fff" />
  </>
)
const Lamp = () => (
  <>
    <Path d="M66 0v20" /><Path d="M46 40a20 20 0 0 1 40 0z" fill="#fff" /><Path d="M66 47v5M52 45l-5 6M80 45l5 6" />
    <Path d="M124 66v-8a8 8 0 0 1 8-8h64a8 8 0 0 1 8 8v8M116 72a7 7 0 0 1 14 0v6h68v-6a7 7 0 0 1 14 0v17h-96zM124 89v5M204 89v5" fill="#fff" />
  </>
)
const Wall = () => (
  <>
    <Path d="M0 6a6 6 0 0 1 6-6h50v52a5 5 0 0 1-10 0v-6a5 5 0 0 0-10 0v18a5 5 0 0 1-10 0V50a5 5 0 0 0-10 0v8a5 5 0 0 1-10 0z" fill="#e9a9c0" strokeWidth={0} />
    <Path d="M74 94L88 28h12l14 66M80 68h28M84 48h20" fill="none" />
    <Path d="M52 12h26v12H52zM78 18h6v14H65v8" fill="#fff" />
  </>
)
const Wardrobe = () => (
  <>
    <Path d="M24 18h52v70H24zM50 18v70M44 50v8M56 50v8M30 88v6M70 88v6" fill="#fff" />
    <Path d="M86 94V64h20v30M86 74h20" fill="#fff" />
  </>
)
const Door = () => (
  <>
    <Path d="M44 94V26a4 4 0 0 1 4-4h36a4 4 0 0 1 4 4v68" fill="#fff" /><Circle cx={78} cy={60} r={2} />
    <Path d="M44 40l12-3M44 80l12 3" /><Path d="M104 94V74M104 78c-9 0-10-10-10-10s10 0 10 10c0-9 10-9 10-9s0 9-10 9" />
  </>
)

/** Presjek kuće: u svakoj sobi nešto za popraviti. Samo ukras, pa ga čitač zaslona preskače. */
export function House({ width }: { width: number }) {
  return (
    <Svg width={width} height={width * 300 / 398} viewBox="0 0 398 300" accessibilityElementsHidden importantForAccessibility="no-hide-descendants">
      <Path d="M296 80V24h28v56z" fill="#cfd4dc" />
      <Path d="M12 92L193 11a14 14 0 0 1 12 0l181 81z" fill="#e1e5ea" />
      <G x={170} y={42} stroke={other[2]} strokeWidth={2.4} strokeLinejoin="round" strokeLinecap="round" fill="#fff"><Path d="M4 16h50v28H4zM18 16V6h22v10M4 28h18M36 28h18M22 24h14v9H22z" /></G>
      <Room x={12} y={100} w={146} of="tap"><Tap /></Room>
      <Room x={166} y={100} w={220} of="lamp"><Lamp /></Room>
      <Room x={12} y={202} w={122} of="wall"><Wall /></Room>
      <Room x={142} y={202} w={118} of="wardrobe"><Wardrobe /></Room>
      <Room x={268} y={202} w={118} of="door"><Door /></Room>
    </Svg>
  )
}

/** Jedna soba kao samostalan crtež (izbor uloge, prazni popisi). */
const scenes = { tap: { w: 146, art: <Tap /> }, wall: { w: 122, art: <Wall /> }, wardrobe: { w: 118, art: <Wardrobe /> }, door: { w: 118, art: <Door /> } }
export type SceneName = keyof typeof scenes
export const sceneColor = (name: SceneName) => palette[name][1]

export function Scene({ name, height }: { name: SceneName; height: number }) {
  const { w, art } = scenes[name]
  return (
    <Svg width={height * w / 94} height={height} viewBox={`0 0 ${w} 94`} accessibilityElementsHidden importantForAccessibility="no-hide-descendants">
      <Room x={0} y={0} w={w} of={name}>{art}</Room>
    </Svg>
  )
}
