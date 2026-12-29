import type {StoneFree} from '../sdk/connect'
import {adoptGlassStyle} from './glass-edges'
import liquid from '../weather/flow.frag?raw'
import css from './glass-rain.css?inline'

// The shader has the same optical function as the B2 study. The two first
// components of Stone Free's uniform carry pixels per CSS px and height.
const source=`#version 300 es
precision highp float;
uniform float time;
uniform vec3 tint;
#define scale tint.xy
#define phase time
out vec4 outputColor;
const float tau=6.283185307;
const float h=384.;
float wave(float k){return sin(tau*k);}
`+liquid
const tools='dialog.settings[open] > .sheet.sw-glass:not([inert]),.anchor:not([inert]) > .tool-frame.sw-glass'
const tabbed=':scope > .passage:not(.passage-out) > '
const panel='div#customOverlayContainer:not(.hidden,[hidden]) > div#customOverlay:not(.hidden,[hidden])'
const native=tabbed+panel+','+tabbed+'div[id^="passage-"] > '+panel+',:scope > dialog#customOverlayContainer:modal'

// Leave the game's first/last children in place. Only the known header
// can host an absolute, non-scrolling, hit-transparent accessory.
function windows(passages:HTMLElement,root:ShadowRoot){
  const list=new Map<HTMLElement,HTMLElement>()
  for(const el of root.querySelectorAll<HTMLElement>(tools))list.set(el,el)
  if(passages.hasAttribute('data-swn-window')){
    const panels=passages.querySelectorAll<HTMLElement>(native)
    const pane=panels[0]
    const target=pane?.querySelector<HTMLElement>(
      pane instanceof HTMLDialogElement?':scope > #customOverlay > h2':
        ':scope > #customOverlayTitle > #overlayTabs.tab')
    if(pane && panels.length===1 && target && !target.closest('[data-sf-owner],[data-sw-owner]'))list.set(pane,target)
  }
  return list
}

function place(host:StoneFree,pane:HTMLElement,parent:HTMLElement,refresh:()=>void,fault:()=>void){
  const layer=document.createElement('span')
  layer.dataset.swnFlow=''
  layer.setAttribute('aria-hidden','true')
  const slots=[0,1].map(()=>{
    const edge=document.createElement('span'),slot=document.createElement('i')
    edge.append(slot)
    layer.append(edge)
    return slot
  })
  const surfaces:{release:()=>void}[]=[]
  let ready=false,done=false
  const valid=()=>layer.isConnected && layer.parentElement===parent && pane.contains(parent) &&
    slots.every(slot=>layer.contains(slot) && slot.firstElementChild instanceof HTMLCanvasElement)
  const observer=new MutationObserver(()=>{if(!done&&!valid())refresh()})
  function dispose(){
    done=true
    observer.disconnect()
    layer.remove()
    for(const s of surfaces.splice(0))try{s.release()}catch(error){console.warn('Rain edge disposal',error)}
  }
  try{
    parent.append(layer)
    if(layer.offsetParent!==pane || !layer.clientWidth || !layer.clientHeight ||
       getComputedStyle(pane).backdropFilter==='none'){
      dispose()
      return
    }
    for(const [i,slot] of slots.entries()){
      const size:[number,number,number]=[1,1,0]
      const paint=host.fragment(source,()=>size,{deferLink:true})
      const surface=host.mountGraphic(slot,canvas=>{
        // Do not create a GPU context while handling a tap, before the
        // pane has even painted, or for a pane which never becomes visible.
        let brush:ReturnType<typeof paint>=null
        return {
          draw(w,h,phase){
            if(!brush){
              brush=paint(canvas)
              if(!brush)throw Error('WebGL unavailable')
              return // Allow the driver to link before the next visible frame.
            }
            size[0]=w/28
            size[1]=h
            brush.draw(w,h,phase)
          },
          release(){
            // The host also releases a brush on context loss or a draw
            // exception. Retiring a pane ourselves never counts as failure.
            try{brush?.release?.()}finally{
              if(ready && !done && layer.isConnected)fault()
            }
          }
        }
      },()=>performance.now()%4000/4000+i*.39,Infinity)
      if(!surface)throw Error('WebGL unavailable')
      surfaces.push(surface)
    }
    // An off-screen canvas may never see another tick. Watch the short
    // ancestor chain, not the descendants of the game or the viewport.
    for(let node:Node|null=layer;node;node=node instanceof ShadowRoot?node.host:node.parentNode)
      observer.observe(node,{childList:true})
    for(const slot of slots){
      observer.observe(slot.parentElement!,{childList:true})
      observer.observe(slot,{childList:true})
    }
    ready=true
    return {parent,layer,valid,dispose}
  }catch(error){
    dispose()
    throw error
  }
}

export function glassRain(host:StoneFree,passages:HTMLElement,root:ShadowRoot,refresh:()=>void){
  const live=new Map<HTMLElement,NonNullable<ReturnType<typeof place>>>()
  let remove:(()=>void)|undefined,reduced:MediaQueryList|undefined,failed=false
  function close(pane:HTMLElement){
    const item=live.get(pane)
    live.delete(pane)
    item?.dispose()
  }
  function clear(){
    for(const pane of live.keys())close(pane)
    remove?.()
    remove=undefined
  }
  function stop(){
    clear()
    reduced?.removeEventListener('change',refresh)
    reduced=undefined
  }
  return {stop,get failed(){return failed},
    update(strength:number|undefined,enabled:boolean){
      if(!enabled)failed=false
      if(strength===undefined){stop();return false}
      if(!reduced){
        reduced=matchMedia('(prefers-reduced-motion: reduce)')
        reduced.addEventListener('change',refresh)
      }
      if(reduced.matches){clear();return false}
      const targets=windows(passages,root)
      for(const [pane,entry] of live){
        if(entry.parent!==targets.get(pane) || !entry.valid())close(pane)
      }
      for(const [pane,parent] of targets){
        if(live.has(pane)||failed)continue
        try{
          if(!remove){
            const sheet=new CSSStyleSheet()
            sheet.replaceSync(css)
            remove=adoptGlassStyle(root,sheet)
          }
          const item=place(host,pane,parent,refresh,()=>{
            failed=true
            close(pane)
            refresh()
          })
          if(item)live.set(pane,item)
        }catch(error){
          failed=true
          console.warn('Rain edges unavailable',error)
        }
      }
      if(!live.size)clear()
      const alpha=String(strength/100)
      for(const {layer} of live.values())if(layer.style.opacity!==alpha)layer.style.opacity=alpha
      // A missing mount point or a failed device gets the original still.
      return live.size>0 && live.size===targets.size
    }}
}
