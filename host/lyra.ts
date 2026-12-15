import {createDialog} from './dialog'
import type {GameWindow} from './dol'

type Back=(event:Event)=>unknown
type Channel={type:string;handlers:Record<string,Back>}
interface Lyra extends GameWindow {
  cordova?: {platformId:string;version:string;require(name:string):{backbutton?:Channel}}
}

// Signature of the sole game listener observed on the 0.5.12.13 Android build.
// Other Cordova channels, subscribers and unverified builds stay untouched.
const supported='a914159d8b73c8924b1b9d66f2c9857fb6eca5208df6a482d01d7ed95563119a'
async function bind(win:Lyra,signal:AbortSignal,consume:()=>boolean){
  const platform=win.cordova
  if(win.StartConfig?.version!=='0.5.12.13' || platform?.platformId!=='android' || platform.version!=='11.0.0')return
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

// Only installed for the Loader entry, for the lifetime of an open native
// dialog. The browser-only surface API and any underlying game menus survive.
export function gameDialogs(win:Lyra):typeof createDialog {
  const stack=new Map<HTMLDialogElement,()=>boolean>()
  let bridge:AbortController|undefined
  return (doc,css,label,cancel,closed,effect)=>{
    function detach(){
      stack.delete(surface.panel)
      if(!stack.size){bridge?.abort();bridge=undefined}
    }
    const surface=createDialog(doc,css,label,cancel,()=>{detach();closed()},effect)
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
        if(!surface.closing && !root.host.contains(doc.activeElement))return false
        if(!composing && !surface.closing)cancel()
        return true
      })
      if(!bridge){
        bridge=new AbortController()
        const last=()=>[...stack.values()].at(-1)?.()??false
        void bind(win,bridge.signal,last).catch(()=>console.warn('[Stone Free] Native back retained.'))
      }
    }
    surface.dispose=()=>{detach();dispose()}
    return surface
  }
}
