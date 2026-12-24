import {scene,type Effect} from './conditions'
import type {Preference} from './preferences'
import css from './ribbons.css?inline'

interface Pack {
  getZipFile():Promise<{file(path:string):{async(type:'base64'):Promise<string>}|null}>
}
const events=':storyready.sww :passageend.sww :onWeatherChange.sww'

async function ribbon(kind:Effect,signal:AbortSignal){
  const reader:Pack|undefined=Reflect.get(window,'modUtils')?.getModZip?.('SoftWetWeather')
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
    if(image.width!==256 || image.height!==1024)throw Error('Unexpected weather image')
    return 'data:image/webp;base64,'+bytes
  }finally{
    image.close()
  }
}

// Each enabled period owns one series of passage signals and at most one
// texture. Turning it off also cancels an in-flight decompression or decode.
export function weather(p:Preference,failed:()=>void){
  const $=Reflect.get(window,'jQuery')
  if(p.mode==='off' || typeof $!=='function')return
  const hooks=$(document)
  const lifetime=new AbortController()
  const {signal}=lifetime
  let active:Effect|undefined,request:AbortController|undefined
  let style:HTMLStyleElement|undefined
  let passages:HTMLElement|undefined,rail:HTMLElement|undefined
  let queued=false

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
  }
  function pause(){
    if(style)style.media=document.hidden?'not all':'all'
  }
  function paint(url:string,kind:Effect){
    if(document.querySelector('style[data-sww-rules]'))throw Error('Weather material already present')
    style=document.createElement('style')
    style.dataset.swwRules=kind
    style.textContent=css
    pause()
    document.head.append(style)
    const rule=style.sheet?.cssRules[0]
    if(!(rule instanceof CSSStyleRule))throw Error('Missing surface rule')
    rule.style.setProperty('--swn-panel-edge','url("'+url+'")')
    update()
  }
  function update(){
    const rule=style?.sheet?.cssRules[0]
    if(!style || !active || !(rule instanceof CSSStyleRule))return
    style.dataset.mode=p.mode
    rule.style.setProperty('--sww-strength',String(p.strength/100))
    if(p.mode==='light'){
      const period={rain:1.6,snow:5.4,fog:17,condensation:32}
      rule.style.setProperty('--swn-panel-period',period[active]+'s')
    }else rule.style.removeProperty('--swn-panel-period')
  }
  const anchor=new MutationObserver(schedule)
  function refresh(){
    queued=false
    if(signal.aborted)return
    const root=document.querySelector<HTMLElement>('body > #story > #passages')??undefined
    const bar=document.querySelector<HTMLElement>('body > #ui-bar')??undefined
    if(passages!==root || rail!==bar){
      clear()
      anchor.disconnect()
      passages=root
      rail=bar
      if(root)anchor.observe(root,{attributes:true,attributeFilter:['data-sw-next','data-swn-immersive'],childList:true})
      if(bar)anchor.observe(bar,{attributes:true,attributeFilter:['data-sw-next']})
    }
    const kind=bar?.hasAttribute('data-sw-next')?scene(root):undefined
    if(active===kind)return
    clear()
    if(!kind)return
    active=kind
    const current=request=new AbortController()
    ribbon(kind,current.signal).then(url=>{
      if(current.signal.aborted)return
      if(scene(passages)!==kind || !rail?.hasAttribute('data-sw-next'))return refresh()
      paint(url,kind)
    }).catch(()=>{
      if(current.signal.aborted)return
      dispose()
      failed()
    })
  }
  function schedule(){
    if(queued || signal.aborted)return
    queued=true
    queueMicrotask(refresh)
  }
  function dispose(){
    if(signal.aborted)return
    lifetime.abort()
    hooks.off(events,schedule)
    anchor.disconnect()
    clear()
    rail=passages=undefined
  }
  hooks.on(events,schedule)
  document.addEventListener('visibilitychange',pause,{signal})
  window.addEventListener('pagehide',e=>{if(!e.persisted)dispose()},{signal})
  schedule()
  return {dispose,get active(){return style?active:undefined},update(next:Preference){
    p=next
    update()
    schedule()
  }}
}
