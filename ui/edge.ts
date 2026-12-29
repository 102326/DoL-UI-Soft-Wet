import { createApp } from 'vue'
import type { createLayer } from '../host/dialog'
import type { PreferenceStore } from './preferences'
import type { AvoidTargets } from './placement'
import Edge from './Edge.vue'
import css from './edge.css?inline'

import type {Shortcut} from './shortcuts'
import type {Region,StoneFree} from '../sdk/connect'

type Activate=(origin:HTMLButtonElement)=>void
export type ToolName=Shortcut|'items'|'places'
export interface Tools {
  anchor: HTMLButtonElement
  returnTarget?: () => HTMLElement
  parent: HTMLElement
  root?:ShadowRoot
  actions?:Partial<Record<ToolName,Activate>>
  offer?:(name:Shortcut)=>{target?:HTMLElement;run:Activate}|undefined
  onBack?:StoneFree['onBack']
  windowChanged?:()=>void
  region?:Pick<Region,'rail'|'passages'>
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
    const view=app.mount(host.slot) as unknown as {leave(retire?:boolean):void;refresh():void}
    return Object.assign(dispose,{
      setBlocked(blocked:boolean){
        if(host.slot.hidden===blocked)return
        host.slot.hidden=blocked
        if(blocked)view.leave()
        else view.refresh()
      },
      leave(){
        if(owners.get(anchor)===dispose)view.leave(true)
      },
      refresh(){
        if(!host.slot.hidden && owners.get(anchor)===dispose)view.refresh()
      }
    })
  } catch (e) { dispose(); throw e }
}
