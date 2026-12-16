// Lightweight consumer helper. No host implementation or UI runtime is bundled.
import type * as Surfaces from '../host/dialog'
import type { InterfaceSpec } from '../host/interfaces'
import type { PanelHandle, PanelSpec } from '../host/panels'
export type { PanelContent, PanelHandle, PanelSpec, Palette } from '../host/panels'
export type { InterfaceSpec } from '../host/interfaces'
export type { Region, Attachment, CharacterArea } from '../host/dol'

export type StoneFree = typeof Surfaces & {
  readonly version:string
  readonly apiVersion:1
  /** One reversible track scoped to a native subtree. Stop it on withdrawal. */
  surfaceMotion?:typeof import('../host/motion').surfaceMotion
  /** Active non-modal surface on a supported Android shell. Release when hidden. */
  onBack?(dismiss:()=>boolean):()=>void
  /** Present an existing light-DOM subtree without moving it. Call the
   * disposer on replacement or navigation. The owner resolves return focus. */
  presentSheet?(node:HTMLElement,entry:HTMLElement,label:string,request:()=>boolean):
    {dispose:()=>void;signal:AbortSignal}|undefined
  registerPanel(spec:PanelSpec):PanelHandle
  registerInterface(spec:InterfaceSpec):()=>void
}

interface LoaderWindow extends Window {
  modUtils?: {
    getModListName():string[]
    getMod(id:string):{version:string}|undefined
  }
}

export function connect(id:string, version:string):StoneFree|undefined {
  const win:LoaderWindow=window
  const loader=win.modUtils
  const host:StoneFree|undefined=Reflect.get(win,Symbol.for('stone-free.next.host'))
  if(loader && typeof loader.getModListName==='function' && typeof loader.getMod==='function'
    && host?.apiVersion===1 && /^0\.1\.(0|[1-9]\d*)$/.test(host.version)
    && typeof host.createDialog==='function' && typeof host.createLayer==='function'
    && typeof host.registerPanel==='function' && typeof host.registerInterface==='function'){
    const list=loader.getModListName()
    const order=list.filter(name=>name==='StoneFreeNext'||name===id)
    if(!list.includes('StoneFreeHost') && !list.includes('DoLGameUI')
      && order.length===2 && order[0]==='StoneFreeNext' && order[1]===id &&
      loader.getMod(id)?.version===version && loader.getMod('StoneFreeNext')?.version===host.version)return host
  }
  console.warn('[Stone Free] Inactive: check the matching Host and load order.',id)
  function notice(){
    const parent=document.querySelector('#ui-bar-body')
    if(!parent || document.getElementById('sf-dependency'))return
    const hint=document.createElement('details')
    hint.id='sf-dependency'
    const summary=document.createElement('summary')
    summary.textContent='部分界面未启用'
    hint.append(summary,'请先加载 StoneFreeNext 0.1.x，再加载配套界面和扩展。请勿混装旧版。')
    parent.prepend(hint)
  }
  if(document.readyState==='loading')document.addEventListener('DOMContentLoaded',notice,{once:true})
  else notice()
}
