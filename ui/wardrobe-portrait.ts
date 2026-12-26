import type {CharacterArea} from '../sdk/connect'

// When the rail is folded, anchor the original aperture beside
// the part links. The entire coordinate system scales together. No readback,
// painting, moving a canvas or polling for a completed draw.
export function fitPortrait(rail:HTMLElement,{image}:CharacterArea,worn:HTMLElement){
  const frame=rail.querySelector<HTMLElement>(':scope > #ui-bar-body')
  if(!frame || !CSS.supports('top:anchor(top)') || !CSS.supports('width:anchor-size(width)'))return ()=>{}
  const slot=document.createElement('div')
  slot.dataset.swnFitting=''
  slot.setAttribute('aria-hidden','true')
  worn.before(slot)
  const frameBox=image.parentElement
  const measure=()=>{
    if(frameBox?.hasAttribute('data-swn-zoomed') || !slot.clientWidth || !slot.clientHeight)return
    const plane=frameBox && image.offsetParent===frameBox?frameBox:frame
    const box=plane.getBoundingClientRect()
    const aperture=image.getBoundingClientRect()
    const scale=box.width/plane.offsetWidth
    if(!scale || !aperture.width || !aperture.height)return
    const x=(aperture.left-box.left+aperture.width/2)/scale
    const y=(aperture.top-box.top+aperture.height/2)/scale
    const fit=Math.min(1,slot.clientWidth*scale/aperture.width,slot.clientHeight*scale/aperture.height)
    rail.style.setProperty('--swn-x',x+'px')
    rail.style.setProperty('--swn-y',y+'px')
    rail.style.setProperty('--swn-fit',String(fit))
    // The first folded frame still has the native sidebar coordinates.
    // Keep its hit areas hidden until the aperture fits its new slot.
    if(rail.dataset.swnFitting!=='ready')rail.dataset.swnFitting='ready'
  }
  const size=new ResizeObserver(measure)
  frameBox?.addEventListener('toggle',measure)
  size.observe(slot)
  size.observe(image)
  rail.dataset.swnFitting=''
  return ()=>{
    size.disconnect()
    frameBox?.removeEventListener('toggle',measure)
    delete rail.dataset.swnFitting
    for(const name of ['--swn-x','--swn-y','--swn-fit'])rail.style.removeProperty(name)
    slot.remove()
  }
}
