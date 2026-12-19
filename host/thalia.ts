import {createDialog} from './dialog'
import {gameVersion,type GameWindow} from './dol'

type Back=(event:Event)=>unknown
type Channel={type:string;handlers:Record<string,Back>}
interface Thalia extends GameWindow {
  cordova?: {platformId:string;version:string;require(name:string):{backbutton?:Channel}}
}

// Thalia 20261211, custom_cordova_additions.js. Match only its backbutton handler.
// Other Cordova channels, subscribers and unverified builds stay untouched.
const supported='208d915de77079ac661852ef7589c8dddd40f3f6c87fba28bbc440c7de859eb5'
async function bind(win:Thalia,signal:AbortSignal,consume:()=>boolean){
  const platform=win.cordova
  if(win.StartConfig?.version!==gameVersion || platform?.platformId!=='android' || platform.version!=='14.0.1')return
  const channel=platform.require('cordova/channel').backbutton
  if(channel?.type!=='backbutton')return
  const slots=channel.handlers
  const [item,other]=Object.entries(slots)
  if(!item||other)return
  const [id,native]=item
  const source=Function.prototype.toString.call(native).replaceAll('\r\n','\n')
  const bytes=await win.crypto.subtle.digest('SHA-256',new TextEncoder().encode(source))
  const hash=Array.from(new Uint8Array(bytes),n=>n.toString(16).padStart(2,'0')).join('')
  if(hash!==supported||signal.aborted||slots[id]!==native||Object.keys(slots).length!==1||
     !Object.getOwnPropertyDescriptor(slots,id)?.writable)return

  // Cordova calls every subscriber even after preventDefault. A second
  // subscription would also arm the game's double-back exit on the first tap.
  function routed(this:unknown,event:Event) {
    if(!signal.aborted && slots[id]===routed && Object.keys(slots).length===1 &&
       event.type==='backbutton' && !event.defaultPrevented && consume()){
      event.preventDefault()
      return false
    }
    return native.call(this,event)
  }
  slots[id]=routed
  signal.addEventListener('abort',()=>{if(slots[id]===routed)slots[id]=native},{once:true})
}

// One connection for the active surfaces. A modal always gets first refusal,
// including while composing or closing. Never also dismiss the surface below.
export function gameSurfaces(win:Thalia) {
  const stack=new Map<HTMLDialogElement,()=>boolean>()
  const disclosures=new Set<()=>boolean>()
  let bridge:AbortController|undefined
  function update(){
    if(!stack.size && !disclosures.size){
      bridge?.abort()
      bridge=undefined
    }else if(!bridge){
      bridge=new AbortController()
      const last=()=>[...(stack.size ? stack.values() : disclosures)].at(-1)?.()??false
      void bind(win,bridge.signal,last).catch(()=>console.warn('[Stone Free] Native back retained.'))
    }
  }
  function onBack(dismiss:()=>boolean){
    const request=()=>dismiss()
    disclosures.add(request)
    update()
    return ()=>{disclosures.delete(request);update()}
  }
  const modal:typeof createDialog=(doc,css,label,cancel,closed,effect,root)=>{
    function detach(){stack.delete(surface.panel);update()}
    const surface=createDialog(doc,css,label,cancel,()=>{detach();closed()},effect,root)
    const {show,panel,dispose}=surface
    let composing=false
    panel.addEventListener('compositionstart',()=>{composing=true})
    panel.addEventListener('compositionend',()=>{composing=false})
    panel.addEventListener('focusout',()=>{composing=false})
    surface.show=from=>{
      show(from)
      if(!panel.open || doc!==win.document || stack.has(panel))return
      stack.set(panel,()=>{
        const root=panel.getRootNode()
        if(!panel.open||!panel.isConnected||!(root instanceof ShadowRoot))return false
        if(!surface.closing && (doc.activeElement!==root.host || !panel.contains(root.activeElement)))return false
        if(!composing && !surface.closing)cancel()
        return true
      })
      update()
    }
    surface.dispose=()=>{detach();dispose()}
    return surface
  }
  return {createDialog:modal,onBack}
}
