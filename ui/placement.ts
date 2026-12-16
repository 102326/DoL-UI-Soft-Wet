import type { Preferences } from './preferences'

export interface AvoidTargets { controls: HTMLElement[]; reading: HTMLElement[] }
export const gripWidth=44
const half = 42
export function clampY(y: number, height: number) {
  const margin = Math.min(half+6, height/2)
  return Math.max(margin,Math.min(height-margin,y))
}

// Choose the nearest free centre. If text fills the viewport, keep controls usable first.
export function restingY(p: Pick<Preferences,'edgeY'|'edgeSide'>, width: number, height: number, targets: AvoidTargets, move?: {from:number; step:number}) {
  const desired = clampY(move ? move.from + move.step*32 : p.edgeY * height,height)
  const bands: [number,number][] = []
  let best = move?.from ?? desired
  for (const group of [targets.controls, targets.reading]) {
    for (const element of group) {
      const r = element.getBoundingClientRect()
      if (!r.width || !r.height || r.bottom<=0 || r.top>=height) continue
      if (p.edgeSide==='left' ? r.left>=gripWidth : r.right<=width-gripWidth) continue
      bands.push([r.top-half-4, r.bottom+half+4])
    }
    const free = [desired,...bands.flat()]
      .filter(y => clampY(y,height)===y && bands.every(([a,b])=>y<=a || y>=b))
    if (!free.length) break
    const candidates = move ? free.filter(y=>(y-move.from)*move.step>0.5) : free
    if (!candidates.length && move) return move.from
    best = candidates.reduce((a,b)=>Math.abs(a-desired)<=Math.abs(b-desired)?a:b)
  }
  return best
}
