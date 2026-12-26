import type { Preferences } from './preferences'

// The handle measures the available strip. Only the owner knows how to
// accommodate it and when the underlying content has been replaced.
export interface GripLane {
  node:HTMLElement
  reserve(side:Preferences['edgeSide'],inset:number,alongside:boolean):void
  clear():void
}

export interface AvoidTargets {
  controls: HTMLElement[]
  reading: HTMLElement[]
  swipes?: HTMLElement[]
  folded?: HTMLElement[]
  // A full column of clickable rows can make room if no vertical gap exists.
  lane?: GripLane
}
export const gripWidth=44
const half = 42
export function foldedRailEdge(rail:HTMLElement){
  const r=rail.matches('.stowed:not([data-swn-overview])')?rail.getBoundingClientRect():null
  return r && r.left<0?r.right:0
}
export function clampY(y: number, height: number) {
  const margin = Math.min(half+6, height/2)
  return Math.max(margin,Math.min(height-margin,y))
}

// Choose the nearest free centre. If text fills the viewport, keep controls usable first.
export function restingPosition(p: Pick<Preferences,'edgeY'|'edgeSide'>, width: number, height: number, targets: AvoidTargets, move?: {from:number; step:number}) {
  const desired = clampY(move ? move.from + move.step*32 : p.edgeY * height,height)
  const bands: [number,number][] = []
  const area=targets.lane?.node
  const frame=area?.ownerDocument.documentElement.getBoundingClientRect()
  const left=p.edgeSide==='left'
  const edge=left ? (frame?.left ?? 0)+gripWidth : (frame?.right ?? width)-gripWidth
  const lane=area?.getBoundingClientRect()
  let best = move?.from ?? desired
  const groups=[targets.controls]
  if(targets.swipes)groups.unshift(targets.swipes)
  // Preserve the left slot between the scrollable meters and the closed
  // overview even if there is no other full-height gap in the viewport.
  if(left && targets.folded)groups.unshift(targets.folded)
  if(area)groups.push([area])
  groups.push(targets.reading)
  for (const group of groups) {
    // A finger near the edge of a scrolling strip can be routed to
    // the grip even when its centre falls outside the button.
    const swipe=group===targets.swipes
    const buffer=swipe?12:0
    const margin=half+(swipe?12:4)
    for (const element of group) {
      const r = element===area && lane ? lane : element.getBoundingClientRect()
      if (!r.width || !r.height || r.bottom<=0 || r.top>=height) continue
      if (left ? r.left>=edge+buffer : r.right<=edge-buffer) continue
      bands.push([r.top-margin, r.bottom+margin])
    }
    const free = [desired,...bands.flat()]
      .filter(y => clampY(y,height)===y && bands.every(([a,b])=>y<=a || y>=b))
    if (!free.length) break
    const candidates = move ? free.filter(y=>(y-move.from)*move.step>0.5) : free
    if (!candidates.length && move) {best=move.from;break}
    best = candidates.reduce((a,b)=>Math.abs(a-desired)<=Math.abs(b-desired)?a:b)
  }
  const inset=lane?.width && lane.height
    ? Math.max(0,Math.ceil(left ? edge-lane.left : lane.right-edge)) : 0
  const alongside=!!lane && best+half>lane.top && best-half<lane.bottom
  return {y:best,inset,alongside}
}
