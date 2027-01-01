import { lazy, Suspense } from 'react'
import { seasonalScene } from './scenes'
const ParticleField = lazy(() => import('./particles'))

// Shares server-selected settings and existing art. Never participates in startup readiness.
export default function SeasonalLoaderScene({ theme, reduced }) {
  const national = ['madaraka', 'mashujaa', 'jamhuri'].includes(theme.id)
  const islamic = ['ramadan', 'eid'].includes(theme.id)
  return <div className="loader-season-scene" aria-hidden="true">
    {theme.effects.atmosphere && <>
      <img className="loader-season-backdrop" src={seasonalScene(theme)} alt="" decoding="async" />
      <div className="loader-season-grade" />
      <div className="loader-season-haze" />
      {theme.id === 'halloween' && <div className="loader-season-fog" />}
    </>}
    {!reduced && theme.intensity > 0 && <Suspense fallback={null}><ParticleField theme={theme} fireworks viewport /></Suspense>}
    {theme.effects.logo && national && <div className="loader-season-flag"><img src="/seasonal/kenya-flag.svg" alt="" /></div>}
    {theme.effects.lights && islamic && <div className="loader-season-lantern"><img src="/seasonal/cinematic/brass-lantern.webp" alt="" /></div>}
    {theme.effects.lights && theme.id === 'halloween' && <>
      <img className="loader-season-pumpkin loader-season-pumpkin-a" src="/seasonal/halloween/pumpkin-round.webp" alt="" />
      <img className="loader-season-pumpkin loader-season-pumpkin-b" src="/seasonal/halloween/pumpkin-tall.webp" alt="" />
    </>}
    {theme.effects.lights && theme.id === 'christmas' && <div className="loader-season-lights">{Array.from({ length: 12 }, (_, i) => <i key={i} style={{ '--i': i }} />)}</div>}
  </div>
}
