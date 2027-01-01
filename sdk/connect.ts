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

export interface LoaderWindow extends Window {
  modUtils?: {
    getModListName():string[]
    getMod(id:string):{version:string}|undefined
  }
}

// 0.1.6 and older can claim the slot but cannot mount on the Thalia sidebar.
function compatible(host:unknown):host is StoneFree {
  return typeof host==='object' && host!==null &&
    'apiVersion' in host && host.apiVersion===1 &&
    'version' in host && typeof host.version==='string' && /^0\.1\.([7-9]|[1-9]\d+)$/.test(host.version) &&
    ['createDialog','createLayer','mountGraphic','fragment','registerPanel','registerInterface']
      .every(key=>typeof Reflect.get(host,key)==='function')
}

function verifiedHost(id:string, version:string):StoneFree|undefined {
  const win:LoaderWindow=window
  const loader=win.modUtils
  const host:unknown=Reflect.get(win,Symbol.for('stone-free.next.host'))
  if(loader && typeof loader.getModListName==='function' && typeof loader.getMod==='function' && compatible(host)){
    const list=loader.getModListName()
    if(!Array.isArray(list) || !list.every(name=>typeof name==='string'))return
    const self=list.indexOf(id)
    const standalone=list.indexOf('StoneFreeNext')
    const bundled=list.indexOf('SoftWetNext')
    // A late standalone package cannot take ownership from an earlier bootstrap.
    const ordered=standalone<0 ? bundled>=0 && bundled<=self && bundled===list.lastIndexOf('SoftWetNext') :
      standalone<self && standalone===list.lastIndexOf('StoneFreeNext') &&
      (bundled<0 || standalone<bundled) && loader.getMod('StoneFreeNext')?.version===host.version
    if(ordered && self>=0 && self===list.lastIndexOf(id) && loader.getMod(id)?.version===version &&
       !list.includes('StoneFreeHost') && !list.includes('DoLGameUI'))return host
  }
}

export function connect(id:string, version:string):StoneFree|undefined {
  // Only initial ownership needs the loader. A partial API cannot prove it.
  try{
    const host=verifiedHost(id,version)
    if(host)return host
  }catch{ /* A loader upgrade may leave the registry unreadable. */ }
  console.warn('[Stone Free] Inactive: check the matching Host and load order.',id)
  function notice(){
    const parent=document.querySelector('#ui-bar-body')
    if(!parent || document.getElementById('sf-dependency'))return
    const hint=document.createElement('details')
    hint.id='sf-dependency'
    const summary=document.createElement('summary')
    summary.textContent='部分界面未启用'
    hint.append(summary,'SoftWetNext 可单独安装。若另装 StoneFreeNext，请使用 0.1.7 起的 0.1.x 并放在最前，扩展放在提供框架的包之后。请勿混装旧版。')
    parent.prepend(hint)
  }
  if(document.readyState==='loading')document.addEventListener('DOMContentLoaded',notice,{once:true})
  else notice()
}
