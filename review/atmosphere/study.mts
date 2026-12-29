import {readFileSync} from 'node:fs'
import type {Page,JSHandle} from 'playwright'
import {renderBands,renderThread} from './driver.mts'
import {interpolate,liquid} from './material.mts'
import type {Film} from './film.mts'

export type Route='A'|'B1'|'B2'|'B3'|'C1'|'C1 shift'|'C2'|'C3 hold'|'C3 blend'|'C3 motion'
const css=readFileSync(new URL('bands.css',import.meta.url),'utf8')
export async function installTrial(page:Page,id:Route,data:Film,seq:string){
  // This module is a Playwright entry. Never include it in a Loader ZIP.
  const driver=await page.evaluateHandle('('+renderBands.toString()+')') as JSHandle<typeof renderBands>
  const source=id==='B2'||id==='B3'?liquid:interpolate
  const script=id==='B3'?'('+renderThread.toString()+')('+renderBands.toString()+')':''
  const textures=id.startsWith('C')?
    {tile:data.tile,film:id.startsWith('C1')?'':data.film,flow:id==='C3 motion'?data.flow:''}:undefined
  try{
    return await page.locator('dialog.settings[open] .sheet').evaluateHandle(attachStudy,
      {id,seq,driver,source,script,css,textures})
  }finally{await driver.dispose()}
}

// No imports inside this function. Both the measured window and the
// offline comparison use exactly the same rendering and disposal code.
export async function attachStudy(node:Element,settings:{
  id:Route,seq:string,driver:typeof renderBands,source:string,script:string,css:string,
  textures?:Pick<Film,'tile'|'film'|'flow'>
}){
  const {id,driver,source,script,css,seq,textures}=settings
  const root=node.getRootNode()
  if(!(root instanceof ShadowRoot) || !(node instanceof HTMLElement) ||
     !node.matches('.sw-glass') || !node.closest('dialog.settings:modal') ||
     root.querySelector('[data-rim-study]') || document.querySelector('style[data-sww-rules]'))
    throw Error('Expected a single open settings window without a weather provider')
  const style=document.createElement('style')
  style.textContent=css
  const layer=document.createElement('div')
  layer.dataset.rimStudy=seq
  layer.setAttribute('aria-hidden','true')
  const sides=[0,1].map(()=>{
    const edge=document.createElement('section')
    layer.append(edge)
    return edge
  })
  const resources:HTMLImageElement[]=[]
  const animations:Animation[]=[]
  const waiting=new AbortController()
  const begin=performance.now()
  let bands:ReturnType<typeof driver>|undefined
  let worker:Worker|undefined,frame:number|undefined,done=false,failure='',pending=0,ack=0
  let start=0,calls=0,stale=0,byteCount=0,transferred=0
  let paused:((n:number)=>void)|undefined
  const density=Math.min(devicePixelRatio,1.5)
  const w=Math.round(56*density),h=Math.round(node.clientHeight*density)
  const glass=()=>node.isConnected && node.matches('.sw-glass') && layer.parentElement===node && node.closest('dialog.settings:modal')
  const add=(side:HTMLElement,name:string,url?:string)=>{
    const i=document.createElement('i')
    i.className=name
    if(url)i.style.backgroundImage='url("'+url+'")'
    side.append(i)
    return i
  }
  function move(el:HTMLElement,to:Keyframe,duration:number,index:number,steps?:number){
    const from='transform' in to?{transform:'translateY(0px)'}:
      {backgroundPosition:'0px 0px',...('maskPosition' in to?{maskPosition:'0px 0px'}:{})}
    const a=el.animate([from,to],
      {duration,delay:-duration*.39*index,iterations:Infinity,easing:steps?'steps('+steps+',end)':'linear'})
    a.pause()
    a.currentTime=0
    animations.push(a)
  }
  function stop(){
    if(frame!==undefined)cancelAnimationFrame(frame)
    frame=undefined
    for(const a of animations)a.cancel()
    animations.length=0
    bands?.release();bands=undefined
    if(worker){
      try{worker.postMessage({kind:'stop',seq})}catch{/* already closed */}
      worker.terminate()
      worker=undefined
    }
    paused?.(0)
    for(const img of resources.splice(0))img.removeAttribute('src')
    for(const side of sides)side.replaceChildren()
  }
  function release(){
    if(done)return
    done=true
    observer.disconnect()
    waiting.abort()
    stop()
    layer.remove()
    style.remove()
  }
  function base(){
    sides.forEach((side,i)=>{
      add(side,'dust').style.backgroundPosition='0px '+(i*83)+'px'
      if(id==='A'||failure)add(side,'fall').style.backgroundPosition='0px '+(i*63)+'px'
    })
  }
  function fallback(reason:string){
    if(done || failure)return
    failure=reason
    stop()
    if(glass())base()
  }
  const observer=new MutationObserver(()=>{if(!glass())release()})
  const dialog=node.closest('dialog')!
  observer.observe(dialog,{childList:true,attributes:true,attributeFilter:['open']})
  observer.observe(dialog.parentNode!,{childList:true})
  observer.observe(node,{childList:true,attributes:true,attributeFilter:['class']})
  observer.observe(root,{childList:true})
  if(root.host.parentNode)observer.observe(root.host.parentNode,{childList:true})
  const signal=waiting.signal
  document.addEventListener('visibilitychange',()=>{if(document.hidden)release()},{signal})
  root.append(style)
  node.append(layer)
  base()
  function make(side:HTMLElement){
    const c=document.createElement('canvas')
    c.width=w;c.height=h
    c.addEventListener('webglcontextlost',()=>fallback('context lost'),{signal})
    side.append(c)
    return c
  }
  async function decoded(src:string){
    const img=new Image()
    resources.push(img)
    byteCount+=atob(src.split(',')[1]!).length
    img.src=src
    await img.decode()
    signal.throwIfAborted()
    return img
  }
  async function transfer(){
    const url=URL.createObjectURL(new Blob([script],{type:'text/javascript'}))
    try{
      await new Promise<void>((resolve,reject)=>{
        const stopTimer=()=>clearTimeout(pending)
        worker=new Worker(url)
        pending=window.setTimeout(()=>reject(Error('worker timeout')),3500)
        signal.addEventListener('abort',()=>{stopTimer();reject(Error('closed'))},{once:true})
        worker.onerror=event=>{event.preventDefault();stopTimer();reject(Error('worker refused'));fallback('worker refused')}
        worker.onmessage=event=>{
          const m=event.data
          if(m.seq!==seq || !glass() || failure || done){stale++;return}
          if(m.kind==='ready'){
            stopTimer()
            resolve()
          }else if(m.kind==='paused'){
            ack=m.calls
            paused?.(m.calls)
          }else if(m.kind==='fault'){
            stopTimer()
            reject(Error('worker draw'))
            fallback('worker draw')
          }
        }
        // Transfer before any getContext. Never reuse a transferred
        // canvas if the worker fails to initialise.
        const targets=sides.map(side=>make(side).transferControlToOffscreen())
        transferred=targets.length
        worker.postMessage({seq,kind:'start',targets,source,density,t:0},targets)
      })
    }finally{clearTimeout(pending);URL.revokeObjectURL(url)}
  }
  try{
    if(id==='B1'){
      sides.forEach((side,i)=>{
        move(add(side,'slant'),{backgroundPosition:'0px 124px,0px 189px',maskPosition:'0px 124px'},1210,i)
        move(add(side,'fall'),{backgroundPosition:'0px 192px'},1890,i)
      })
    }
    if(id==='B2'){
      bands=driver(sides.map(make),source,density,[],0)
      bands.draw(0)
    }
    if(id==='B3')await transfer()
    if(textures){
      const [tile,...sheets]=await Promise.all([textures.tile,textures.film,textures.flow].filter(Boolean).map(decoded))
      if(!tile || !glass())throw Error('surface retired')
      sides.forEach((side,i)=>{
        function rain(name:string,duration:number,offset:number){
          const strip=add(side,name,tile!.src)
          if(id==='C1 shift'){
            // A whole tile starts just outside the clip. Keep the same
            // velocities, anchor, texture, delay and visible pixel budget.
            strip.style.top='-384px'
            strip.style.height='auto'
            move(strip,{transform:'translateY(384px)'},duration,offset)
          }else move(strip,{backgroundPosition:'0px 384px'},duration,offset)
        }
        rain('far',4000,i)
        if(id.startsWith('C1'))rain('tile',2450,1-i)
        if(id==='C2')move(add(side,'film',sheets[0]!.src),{backgroundPosition:'-2240px 0px'},4000,i,40)
        if(!id.startsWith('C1'))move(add(side,'glint'),{backgroundPosition:'0px 384px'},6330,i)
      })
      if(id.startsWith('C3')){
        bands=driver(sides.map(make),source,density,sheets,id==='C3 hold'?0:id==='C3 blend'?1:2)
        bands.draw(0)
      }
    }
  }catch(e){fallback(e instanceof Error?e.message:'unavailable')}
  if(!glass())release()
  const setup=performance.now()-begin
  const state=()=>({id,seq,done,failure,stale,setup,byteCount,animations:animations.length,
    canvases:layer.querySelectorAll('canvas').length,pixels:w*h*layer.querySelectorAll('canvas').length,
    threads:Number(!!worker),calls:worker?ack:calls,transferred,scheduled:frame!==undefined})
  function tick(){
    if(!bands || !glass() || done)return release()
    try{bands.draw(performance.now()-start);calls++;frame=requestAnimationFrame(tick)}
    // A draw can see isContextLost() before the queued DOM event.
    catch(error){fallback(error instanceof Error && error.message==='context lost'?'context lost':'draw')}
  }
  function play(t:number){
    if(done || failure || !glass())return
    for(const a of animations){a.currentTime=t;a.play()}
    calls=0
    start=performance.now()-t
    if(bands && frame===undefined)tick()
    try{worker?.postMessage({kind:'play',seq,t})}catch{fallback('worker play')}
  }
  async function still(t:number){
    if(frame!==undefined)cancelAnimationFrame(frame)
    frame=undefined
    if(done || failure || !glass())return state()
    for(const a of animations){a.pause();a.currentTime=t}
    try{
      bands?.draw(t)
      if(worker)await new Promise<void>(resolve=>{
        const timer=setTimeout(()=>{fallback('ack timeout');resolve()},2000)
        paused=()=>{clearTimeout(timer);paused=undefined;resolve()}
        worker!.postMessage({kind:'still',seq,t})
      })
    }catch{fallback('still')}
    return state()
  }
  return {state,release,play,still}
}
