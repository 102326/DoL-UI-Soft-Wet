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
  if(!bytes || bytes.length>350000 || !/^UklGR[A-Za-z0-9+/]+={0,2}$/.test(bytes) ||
    atob(bytes.slice(0,16)).slice(8)!=='WEBP')throw Error('Missing weather ribbon')
  const url='data:image/webp;base64,'+bytes
  const image=new Image()
  const cancel=()=>image.removeAttribute('src')
  signal.addEventListener('abort',cancel,{once:true})
  try{
    image.src=url
    await image.decode()
    signal.throwIfAborted()
    if(image.naturalWidth!==256 || image.naturalHeight!==1024)throw Error('Unexpected weather image')
    return url
  }finally{
    signal.removeEventListener('abort',cancel)
    cancel()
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
  let layer:HTMLElement|undefined,style:HTMLStyleElement|undefined
  let passages:HTMLElement|undefined,rail:HTMLElement|undefined
  let queued=false

  function layout(){
    if(!layer || !passages || !rail)return
    const paper=passages.getBoundingClientRect(),bar=rail.getBoundingClientRect()
    // Stay in the gutters. Fade out within 10px of either text boundary.
    const x=bar.left<=0 && bar.right>0 && bar.right<=paper.left+1?bar.right:0
    // A reserved scrollbar gutter is part of clientWidth on the root,
    // but not part of the actual fixed-position containing block.
    const viewport=layer.clientWidth
    const width=(gap:number)=>Math.min(128,Math.max(0,gap+10),viewport*.17)+'px'
    layer.style.setProperty('--sww-x',x+'px')
    layer.style.setProperty('--sww-left',width(paper.left-x))
    layer.style.setProperty('--sww-right',width(viewport-paper.right))
  }
  const sizes=new ResizeObserver(layout)
  function clear(){
    active=undefined
    request?.abort()
    request=undefined
    sizes.disconnect()
    layer?.style.removeProperty('--sww-tile')
    layer?.remove()
    style?.remove()
    layer=style=undefined
  }
  function pause(){
    if(layer)layer.hidden=document.hidden
  }
  function paint(url:string,kind:Effect){
    if(document.getElementById('sw-weather-ribbons'))throw Error('Weather layer already exists')
    const node=document.createElement('div')
    node.id='sw-weather-ribbons'
    node.inert=true
    node.setAttribute('aria-hidden','true')
    node.dataset.sfOwner='SoftWetWeather'
    node.dataset.mode=p.mode
    node.dataset.effect=kind
    node.style.setProperty('--sww-tile','url("'+url+'")')
    node.append(document.createElement('div'),document.createElement('div'))
    style=document.createElement('style')
    style.dataset.swwRules=''
    style.textContent=css
    layer=node
    pause()
    update()
    document.head.append(style)
    document.body.append(node)
    layout()
    sizes.observe(node)
    if(passages)sizes.observe(passages)
    if(rail)sizes.observe(rail)
  }
  function update(){
    if(!layer)return
    layer.dataset.mode=p.mode
    layer.style.setProperty('--sww-strength',String(p.strength/100))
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
      if(root)anchor.observe(root,{attributes:true,attributeFilter:['data-sw-next'],childList:true})
      if(bar)anchor.observe(bar,{attributes:true,attributeFilter:['data-sw-next','class']})
    }
    const kind=bar?.hasAttribute('data-sw-next')?scene(root):undefined
    if(active===kind){
      layout()
      return
    }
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
  window.addEventListener('resize',layout,{signal})
  window.addEventListener('pagehide',e=>{if(!e.persisted)dispose()},{signal})
  schedule()
  return {dispose,get active(){return layer?active:undefined},update(next:Preference){
    p=next
    update()
    schedule()
  }}
}
