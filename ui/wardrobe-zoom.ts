import type {CharacterArea,StoneFree} from '../sdk/connect'
import {portraitTooltip} from './wardrobe-tooltip'

// Lift the original aperture into the top layer. In particular, a canvas's
// bitmap dimensions and the size of a garment are not the portrait bounds.
export function portraitZoom(host:StoneFree,{image}:CharacterArea,current:()=>boolean){
  const frame=image.parentElement
  if(!frame || !host.presentSheet || !frame.showPopover || !frame.matches('div#sidebar-img-container') ||
     !image.matches('div#img'))return ()=>{}
  const box=frame, present=host.presentSheet
  const events=new AbortController()
  const {signal}=events
  const tooltip=portraitTooltip(image,signal)
  const button=document.createElement('button')
  button.type='button'
  button.setAttribute('aria-haspopup','dialog')
  const label=(open:boolean)=>{
    button.title=open?'关闭立绘预览':'放大立绘'
    button.setAttribute('aria-label',button.title)
  }
  label(false)
  let opened:ReturnType<typeof present>
  function source(){
    // Never claim an existing control or a presentation owned by a peer.
    if(opened ? !box.matches('[role=dialog][aria-modal=true][aria-label="立绘预览"][popover=manual]') :
      box.matches('[popover],[role],[aria-label],[aria-labelledby],[aria-modal]'))return
    if(image.parentElement!==box || image.id!=='img' || box.id!=='sidebar-img-container' ||
      image.closest('[data-sf-owner],[data-sw-owner],[hidden],[aria-hidden=true]') ||
      image.matches('[role]:not([role=img]),[tabindex],[onclick],[contenteditable]') || image.onclick ||
      box.matches('[tabindex],[onclick],[contenteditable]') || box.onclick ||
      image.querySelectorAll(':scope > canvas.mainCanvas').length!==1 ||
      [...image.children].some(el=>!(el instanceof HTMLCanvasElement) || el.onclick ||
        el.matches('[tabindex],[role=button],[onclick],[data-sf-owner],[data-sw-owner]')))return

    // In the native caption the canvas forwards hover to a hit area behind
    // it. Leave the picture and its neighbours alone; use the corner button.
    const parts=[...box.children].filter(el=>el!==button)
    if(parts.length===1)return 'direct'
    const ids=['imgInv','img','characterTooltip']
    if(parts.length===5)ids.unshift('characterTemperature','characterTemperatureTooltip')
    if(parts.length===ids.length && parts.every((el,i)=>el instanceof HTMLDivElement && el.id===ids[i] &&
      !el.matches('[data-sf-owner],[data-sw-owner],[popover]')))return 'button'
  }
  function position(){
    if(box.hasAttribute('data-swn-zoomed'))return
    const w=image.offsetWidth,h=image.offsetHeight
    button.hidden=!w || !h || innerWidth<=48 || innerHeight<=92
    button.style.setProperty('--swn-right',image.offsetLeft+w+'px')
    button.style.setProperty('--swn-top',image.offsetTop+'px')
  }
  function reset(){
    opened=undefined
    delete box.dataset.swnZoomed
    for(const key of ['--swn-zoom','--swn-preview-w','--swn-preview-h'])box.style.removeProperty(key)
    label(false)
    // On external dismissal the closed popover measures 0 until the Host
    // finishes removing its attributes in the same call.
    queueMicrotask(()=>{if(!signal.aborted)position()})
  }
  function close(){
    if(!opened)return false
    opened.dispose()
    // Touching passive artwork blurs the close button before click. Return
    // only if focus is empty, never take it from another live window.
    if(button.isConnected && document.activeElement===document.body)button.focus({preventScroll:true})
    return true
  }
  function toggle(e:MouseEvent){
    if(e.defaultPrevented || e.button!==0 || !current() || image.closest('[inert]'))return
    const kind=source()
    if(!kind)return
    if(opened){close();return}
    if(kind==='button' && e.currentTarget!==button)return
    // Capture the unscaled aperture before the top layer becomes its
    // containing block. Resizing the viewport only changes magnification.
    const w=image.offsetWidth,h=image.offsetHeight
    if(button.parentElement!==box || button.hidden || !w || !h)return
    const fit=()=>{
      const scale=Math.min(3,(innerWidth-48)/w,(innerHeight-92)/h)
      if(scale<=0){opened?.dispose();return}
      box.style.setProperty('--swn-zoom',String(scale))
    }
    box.dataset.swnZoomed=''
    box.style.setProperty('--swn-preview-w',w+'px')
    box.style.setProperty('--swn-preview-h',h+'px')
    label(true)
    fit()
    const sheet=present(box,button,'立绘预览',close)
    if(!sheet || sheet.signal.aborted || signal.aborted || !current()){sheet?.dispose();reset();return}
    opened=sheet
    window.addEventListener('resize',fit,{signal:sheet.signal})
    sheet.signal.addEventListener('abort',reset,{once:true})
  }
  function sync(){
    const kind=source()
    tooltip?.(kind==='button' && !box.hasAttribute('data-swn-zoomed'))
    if(!kind){
      opened?.dispose()
      button.remove()
      return
    }
    if(button.dataset.swnMagnify!==kind)button.dataset.swnMagnify=kind
    if(button.parentElement!==box){
      box.append(button)
      position()
    }
  }
  const size=new ResizeObserver(position)
  size.observe(image)
  const changes=new MutationObserver(sync)
  changes.observe(box,{subtree:true,childList:true,attributes:true,
    attributeFilter:['id','class','role','tabindex','onclick','contenteditable','data-sf-owner','data-sw-owner',
      'hidden','aria-hidden','aria-label','aria-labelledby','aria-modal','popover','tooltip','data-swn-zoomed']})
  window.addEventListener('resize',position,{signal})
  box.addEventListener('toggle',position,{signal})
  image.addEventListener('click',toggle,{signal})
  button.addEventListener('click',toggle,{signal})
  sync()
  return ()=>{
    events.abort()
    changes.disconnect()
    size.disconnect()
    opened?.dispose()
    button.remove()
  }
}
