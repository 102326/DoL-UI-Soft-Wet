import type { CharacterArea, Region, StoneFree } from '../sdk/connect'
import type { AvoidTargets } from './placement'
import { resizeOnFrame } from './resize'
import { meterTouch } from './status-meters'
import { daylight } from '../weather/conditions'

// Keep SugarCube's button and stowed flag as the only collapse operation.
// In particular, no canvas moves and no second rendering of StoryCaption.
function bind(host:StoneFree,{rail,passages}:Region,area:CharacterArea,changed:()=>void,keepContent:()=>boolean) {
  const {toggle,sky,image,stats,content}=area
  const doc=rail.ownerDocument
  const events=new AbortController()
  const {signal}=events
  const refreshMeter=meterTouch(rail,signal)
  const shade=doc.createElement('div')
  shade.dataset.swnShade=''
  shade.setAttribute('aria-hidden','true')
  const original=new Map<string,string|null>()
  const applied=new Map<string,string>()
  function label(name:string,value:string){
    if(!original.has(name))original.set(name,toggle.getAttribute(name))
    if(toggle.getAttribute(name)!==value)toggle.setAttribute(name,value)
    applied.set(name,value)
  }
  function restore(){
    for(const [name,value] of original){
      if(toggle.getAttribute(name)!==applied.get(name))continue
      if(value===null)toggle.removeAttribute(name)
      else toggle.setAttribute(name,value)
    }
    original.clear()
    applied.clear()
  }

  function time(){
    const value=stats.querySelector('.clockContainer')?.parentElement?.textContent?.trim()
    const next=value && /^\d{1,2}:\d{2}$/.test(value)?value:undefined
    const last=toggle.dataset.swnTime
    if(last===next)return false
    if(next)toggle.dataset.swnTime=next
    else delete toggle.dataset.swnTime
    return skyChanged && daylight(last)!==daylight(next)
  }
  // The native sky updates its tooltip on same-page weather changes.
  // Share the existing clock observer. Do not subscribe to jQuery or scan
  // the passage tree. Restore the original scope on disable.
  let skyChanged:(()=>void)|undefined
  const clock=new MutationObserver(records=>{
    const changed=records.some(r=>r.type!=='attributes') && time()
    if(changed || records.some(r=>r.type==='attributes'))skyChanged?.()
  })
  function observe(){
    clock.disconnect()
    clock.observe(stats,{childList:true,characterData:true,subtree:true})
    if(skyChanged){
      clock.observe(sky,{attributeFilter:['tooltip']})
      clock.observe(passages,{attributeFilter:['data-sw-next','data-swn-immersive']})
      clock.observe(rail,{attributeFilter:['data-sw-next']})
    }
    time()
  }
  observe()

  let blocked=false
  let releaseBack:(()=>void)|undefined
  let paper:HTMLElement|undefined
  let pressed:{id:number;x:number;y:number}|undefined
  let suppress=false
  const expanded=()=>!rail.classList.contains('stowed')
  function dismiss(){
    if(!shade.isConnected || blocked || !expanded() || toggle.disabled || !toggle.isConnected ||
       doc.querySelector(':modal') || toggle.closest('[inert]'))return false
    toggle.click()
    if(expanded())return false
    toggle.focus({preventScroll:true})
    return true
  }
  function cover(show:boolean){
    const current=show?passages.querySelector<HTMLElement>(':scope > .passage:not(.passage-out)'):null
    if(paper && current!==paper){
      paper.inert=false
      paper=undefined
    }
    if(current && !current.inert){
      paper=current
      paper.inert=true
    }
    if(show){
      if(shade.isConnected)return
      doc.body.append(shade)
      releaseBack=host.onBack?.(dismiss)
    }else{
      shade.remove()
      releaseBack?.()
      releaseBack=undefined
    }
  }
  shade.addEventListener('click',dismiss,{signal})
  shade.addEventListener('wheel',e=>e.preventDefault(),{signal,passive:false})
  doc.addEventListener('keydown',e=>{
    if(e.key!=='Escape'||e.defaultPrevented||e.repeat||e.isComposing||e.ctrlKey||e.altKey||e.metaKey||e.shiftKey)return
    if(dismiss())e.preventDefault()
  },{signal})

  // Chrome can emit a click after a mouse pull but omit it after touch.
  // Commit at release and consume only the trailing pointer click.
  toggle.addEventListener('pointerdown',e=>{
    if(!e.isPrimary || e.button!==0)return
    suppress=false
    if(!shade.isConnected)return
    pressed={id:e.pointerId,x:e.clientX,y:e.clientY}
    toggle.setPointerCapture(e.pointerId)
  },{signal})
  // Keep a drag on the handle out of the browser's scroll gesture. On
  // Chromium touch-action alone can still leave the next tap without a click.
  toggle.addEventListener('touchmove',e=>{
    const finger=e.touches[0]
    if(pressed && finger && e.touches.length===1 && e.cancelable &&
       Math.hypot(finger.clientX-pressed.x,finger.clientY-pressed.y)>8)e.preventDefault()
  },{signal,passive:false})
  toggle.addEventListener('pointerup',e=>{
    if(pressed?.id!==e.pointerId)return
    const dy=e.clientY-pressed.y,dx=Math.abs(e.clientX-pressed.x)
    suppress=Math.hypot(dx,dy)>8
    pressed=undefined
    if(dy>=44 && dy>dx)dismiss()
  },{signal})
  toggle.addEventListener('lostpointercapture',e=>{
    if(pressed?.id===e.pointerId)pressed=undefined
  },{signal})
  toggle.addEventListener('click',e=>{
    if(suppress && e.detail){
      suppress=false
      e.stopImmediatePropagation()
      e.preventDefault()
    }
  },{signal,capture:true})

  const narrow=matchMedia('(max-width:760px)')
  let mode:string|undefined
  let wasOpen=false
  // The native image may legitimately be wider than its visible aperture.
  // Size the sheet from the existing coordinate system, never canvas.width.
  // A launcher can mount a complete but hidden rail. Only measure the native
  // layout. Once the sheet is open its width belongs to the viewport.
  let width=0
  function layout(){
    refreshMeter(blocked)
    // A top-layer portrait has viewport coordinates, not rail coordinates.
    if(image.parentElement?.hasAttribute('data-swn-zoomed'))return
    // A live sheet still owns input while the desktop rail is inert. Do
    // not make its passage inert in turn. Re-evaluate on the rail's release,
    // after the sheet has handed focus back to the page.
    if(mode==='desk' && narrow.matches && expanded() && rail.inert)return
    if(!mode)width=rail.clientWidth
    const origin=sky.getBoundingClientRect()
    const aperture=image.getBoundingClientRect()
    // The folded portrait scales independently. The clock and sky stay
    // in the original coordinate system, including during a rotation.
    const fitting=rail.hasAttribute('data-swn-fitting')
    const top=content.getBoundingClientRect().top-origin.top
    // Leave room for the header, two controls and some exposed reading
    // space. A non-standard frame that would be clipped keeps native layout.
    const available=narrow.matches?Math.min(innerHeight-48,570):innerHeight
    const needs=Math.ceil(top)+48+88
    const fitsImage=width>0 && width<=innerWidth && (!narrow.matches || width<=440) &&
      origin.width>0 && origin.height>0 && aperture.width>0 && aperture.height>0 &&
      aperture.left>=origin.left-.25 && aperture.right<=origin.left+width+.25 &&
      Math.max(aperture.bottom,origin.bottom)<=origin.top+top+.25
    const canFit=fitsImage && needs<=available
    // A visible desktop column becomes a modal on a phone. If the reader
    // is using the passage, don't let rotation put that modal over the edit.
    if(mode==='desk' && narrow.matches && expanded() && !blocked && !toggle.disabled &&
       !rail.inert && keepContent())toggle.click()
    const open=expanded()
    const next=canFit && narrow.matches ? 'sheet' : canFit && open ? 'desk' :
      fitting && fitsImage && !open ? 'folded' : undefined
    if(next!==mode){
      mode=next
      if(mode){
        geometry.unobserve(rail)
        rail.style.setProperty('--swn-frame',width+'px')
        rail.dataset.swnOverview=mode
      }else{
        delete rail.dataset.swnOverview
        rail.style.removeProperty('--swn-frame')
        restore()
        geometry.observe(rail)
      }
    }
    const minimum=mode?needs+'px':''
    if(rail.style.getPropertyValue('--swn-min')!==minimum)rail.style.setProperty('--swn-min',minimum)
    if(mode){
      label('aria-hidden','false')
      label('aria-expanded',String(open))
      label('aria-label',open?'收起角色概览':'打开角色概览')
    }
    const sheet=mode==='sheet' && open
    if(sheet && !wasOpen)content.scrollTop=0
    wasOpen=open
    cover(sheet && !blocked)
    changed()
  }
  // Only reveal focus on reflow. Never pull a list back during manual
  // scrolling or scroll the story behind it via scrollIntoView().
  function reflow(){
    layout()
    const target=doc.activeElement
    if(!mode || !wasOpen || blocked || !target || target===content || !content.contains(target))return
    const pane=content.getBoundingClientRect()
    const item=target.getBoundingClientRect()
    if(!item.height || !pane.height)return
    if(item.top<pane.top)content.scrollTop-=Math.ceil(pane.top-item.top)
    else if(item.bottom>pane.bottom)content.scrollTop+=Math.ceil(Math.min(item.top-pane.top,item.bottom-pane.bottom))
  }
  // The loading screen can hide the sky and portrait together. Switching
  // between observing the rail and its children during that same delivery
  // would leave notifications undelivered. User actions still run inline.
  const geometry=resizeOnFrame(reflow)
  geometry.observe(rail)
  geometry.observe(image)
  geometry.observe(sky)
  image.parentElement?.addEventListener('toggle',reflow,{signal})
  window.addEventListener('resize',reflow,{signal})
  return {
    watchSky(notify?:()=>void){
      if(notify!==skyChanged){skyChanged=notify;observe()}
    },
    update(overlay:boolean){blocked=overlay;layout()},
    dispose(){
      events.abort()
      clock.disconnect()
      geometry.disconnect()
      if(pressed && toggle.hasPointerCapture(pressed.id))toggle.releasePointerCapture(pressed.id)
      cover(false)
      restore()
      delete toggle.dataset.swnTime
      delete rail.dataset.swnOverview
      rail.style.removeProperty('--swn-frame')
      rail.style.removeProperty('--swn-min')
    }
  }
}

export function overview(host:StoneFree,region:Region,changed:()=>void,keepContent:()=>boolean) {
  let current:CharacterArea|undefined
  let active:ReturnType<typeof bind>|undefined
  function leave(){
    active?.dispose()
    active=undefined
    current=undefined
  }
  function avoid({controls}:AvoidTargets){
    if(current && region.rail.hasAttribute('data-swn-overview'))controls.push(current.image,current.stats)
  }
  function watchSky(notify?:()=>void){active?.watchSky(notify)}
  return {leave,avoid,watchSky,refresh(overlay:boolean){
    if(current!==region.character){
      leave()
      current=region.character
      if(current)active=bind(host,region,current,changed,keepContent)
    }
    active?.update(overlay)
  }}
}
