import type { ReactNode } from 'react'
import { BrandMark } from './App'
import { House, Scene, type SceneName } from './House'
import { sceneColor } from './services'

/** Okvir stranica prije ulaska u aplikaciju: crtež na jednoj strani, obrazac na drugoj. Uz scene prikazuje jednu sobu umjesto cijele kuće. */
export function AuthFrame({ scene, children }: { scene?: SceneName; children: ReactNode }) {
  return (
    <div className="auth">
      <div className={`auth-art ${scene ? 'scene' : ''}`} style={scene && { background: sceneColor(scene) }}>
        <div className="brand"><BrandMark />E Meštar</div>
        {scene ? <Scene name={scene} /> : <><p className="auth-slogan">Majstor za svaki kvar u kući</p><House /></>}
      </div>
      <main className="auth-side">{children}</main>
    </div>
  )
}
