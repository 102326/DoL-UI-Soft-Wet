import { createApp } from 'vue'
import type { createLayer } from '../host/dialog'
import type { PreferenceStore } from './preferences'
import type { AvoidTargets } from './placement'
import Edge from './Edge.vue'
import css from './edge.css?inline'

export interface Tools {
  anchor: HTMLButtonElement
  returnTarget?: () => HTMLElement
  parent: HTMLElement
  root?:ShadowRoot
  actions: Partial<Record<'character'|'items'|'journal'|'places'|'history'|'immersion', (origin: HTMLButtonElement) => void>>
    & {settings:(origin:HTMLButtonElement)=>void}
  available?: (name:keyof Tools['actions']) => boolean
  // Resolved again after layout changes. The owner supplies interactive targets first.
  avoid: () => AvoidTargets
}
const owners = new WeakMap<HTMLButtonElement, () => void>()
export function mountEdge(layer: typeof createLayer, store: PreferenceStore, tools: Tools) {
  const {anchor} = tools
  owners.get(anchor)?.()
  const host = layer(anchor.ownerDocument, css, tools.parent, tools.root)
  const app = createApp(Edge,{store,tools,motion:host.motion})
  function dispose() {
    if (owners.get(anchor)!==dispose) return
    owners.delete(anchor)
    try { app.unmount() } finally { host.dispose() }
  }
  owners.set(anchor,dispose)
  try {
    const view=app.mount(host.slot)
    return Object.assign(dispose,{setBlocked(blocked:boolean){host.slot.hidden=blocked},refresh(){
      if(owners.get(anchor)===dispose && 'refresh' in view && typeof view.refresh==='function')view.refresh()
    }})
  } catch (e) { dispose(); throw e }
}
