import {scene,type Effect} from './conditions'
import type {Preference} from './preferences'
import css from './ribbons.css?inline'

export interface Pack {
  getZipFile():Promise<{file(path:string):{async(type:'base64'):Promise<string>}|null}>
}

async function ribbon(kind:Effect,signal:AbortSignal,reader:Pack|undefined){
  const zip=await reader?.getZipFile()
  signal.throwIfAborted()
  // Thalia permits local data images but rejects blob URLs. Keep the
  // original policy and decode only the selected file from our own ZIP.
  const bytes=await zip?.file('ribbons/'+kind+'.webp')?.async('base64')
  signal.throwIfAborted()
  if(!bytes || bytes.length>350000 || !/^UklGR[A-Za-z0-9+/]+={0,2}$/.test(bytes))
    throw Error('Missing weather ribbon')
  const raw=atob(bytes)
  if(raw.slice(8,12)!=='WEBP')throw Error('Invalid weather ribbon')
  const data=new Uint8Array(raw.length)
  for(let i=0;i<raw.length;i++)data[i]=raw.charCodeAt(i)
  // Detached IMG probes can remain in Blink's viewport listener set even
  // after src is cleared. Decode local bytes without creating a DOM node.
  const image=await createImageBitmap(new Blob([data],{type:'image/webp'}))
  try{
    signal.throwIfAborted()
    // The crop geometry must match the active still. The rain sheet
    // includes narrow frames, while fog only needs half resolution.
    const [width,height]=kind==='rain'?[3824,832]:kind==='fog'?[576,448]:[1440,1120]
    if(image.width!==width||image.height!==height)throw Error('Unexpected weather image')
    return 'data:image/webp;base64,'+bytes
  }finally{
    image.close()
  }
}

// The caller supplies the game lifecycle. A dry window needs no weather
// handlers, observer, timer, bitmap or style. A wet window owns one request.
export function weather(passages:HTMLElement,rail:HTMLElement,read:()=>Pack|undefined,
  report:(state:Effect|'failed'|undefined)=>void){
  let active:Effect|undefined,request:AbortController|undefined
  let style:HTMLStyleElement|undefined
  let failure=false
  function clear(){
    active=undefined
    request?.abort()
    request=undefined
    if(style){
      const rule=style.sheet?.cssRules[0]
      if(rule instanceof CSSStyleRule)rule.style.removeProperty('--swn-panel-edge')
      style.remove()
      style.textContent=''
      style=undefined
    }
    report(undefined)
  }
  function pause(){
    if(style)style.media=document.hidden?'not all':'all'
  }
  function paint(url:string,kind:Effect,p:Preference){
    if(document.querySelector('style[data-sww-rules]'))throw Error('Weather material already present')
    style=document.createElement('style')
    style.dataset.swwRules=kind
    style.textContent=css
    pause()
    document.head.append(style)
    const rule=style.sheet?.cssRules[0]
    if(!(rule instanceof CSSStyleRule))throw Error('Missing surface rule')
    rule.style.setProperty('--swn-panel-kind',kind)
    rule.style.setProperty('--swn-panel-edge','url("'+url+'")')
    update(p)
  }
  function update(p:Preference){
    const rule=style?.sheet?.cssRules[0]
    if(!style || !active || !(rule instanceof CSSStyleRule))return
    style.dataset.mode=p.mode
    rule.style.setProperty('--sww-strength',String(p.strength/100))
    if(p.mode==='light'){
      const period={rain:5,snow:41.6,fog:27,condensation:25}
      rule.style.setProperty('--swn-panel-period',period[active]+'s')
      rule.style.setProperty('--swn-panel-motion','swn-glass-'+active)
    }else{
      rule.style.removeProperty('--swn-panel-period')
      rule.style.removeProperty('--swn-panel-motion')
    }
  }
  let selected:Preference|undefined
  function current(){
    return selected && rail.isConnected && rail.hasAttribute('data-sw-next')?scene(passages):undefined
  }
  function refresh(){
    if(failure)return
    const kind=current()
    if(kind===active){
      if(style && selected)update(selected)
      return
    }
    clear()
    if(!kind)return
    active=kind
    const {signal}=request=new AbortController()
    // The loader and decoder may resolve after a passage change or cancellation.
    Promise.resolve().then(()=>{signal.throwIfAborted();return ribbon(kind,signal,read())}).then(url=>{
      if(signal.aborted)return
      if(!selected || current()!==kind)return refresh()
      paint(url,kind,selected)
      document.addEventListener('visibilitychange',pause,{signal})
      report(kind)
    }).catch(()=>{
      if(signal.aborted)return
      clear()
      failure=true
      report('failed')
    })
  }
  return {refresh,update(p?:Preference){
    selected=p?.mode==='off'?undefined:p
    if(!selected && failure){failure=false;report(undefined)}
    refresh()
  },dispose(){selected=undefined;clear()}}
}
