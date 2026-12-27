// The layout viewport may stay full-size when an Android keyboard overlays
// the document. Observe only while the relevant control is in use. Never
// opt the host into overlay mode, and leave magnification to the browser.
export function watchKeyboard(field:HTMLInputElement,apply:(top:number,bottom:number)=>void){
  const keyboard=(navigator as Navigator & {virtualKeyboard?:EventTarget & {boundingRect:DOMRectReadOnly}}).virtualKeyboard
  const view=window.visualViewport
  const events=new AbortController()
  const {signal}=events
  let frame=0
  function measure(){
    frame=0
    if(!field.isConnected || (view && view.scale!==1))return
    const top=view?.offsetTop??0
    let bottom=Math.min(innerHeight,top+(view?.height??innerHeight))
    const k=keyboard?.boundingRect
    if(k && k.height>0 && k.bottom>=bottom-1){
      const rect=field.getBoundingClientRect()
      if(k.right>rect.left && k.left<rect.right)bottom=Math.min(bottom,k.top)
    }
    if(bottom>top)apply(top,bottom)
  }
  function schedule(){if(!frame)frame=requestAnimationFrame(measure)}
  window.addEventListener('resize',schedule,{signal})
  view?.addEventListener('resize',schedule,{signal})
  keyboard?.addEventListener('geometrychange',schedule,{signal})
  schedule()
  return ()=>{events.abort();cancelAnimationFrame(frame)}
}

export function revealWardrobeSearch(field:HTMLInputElement){
  let stop:(()=>void)|undefined
  function reveal(top:number,bottom:number){
    if(document.activeElement!==field || field.closest('[hidden],[inert]') || document.querySelector(':modal,#ui-overlay.open'))return
    const rect=field.getBoundingClientRect()
    if(!rect.height || rect.height>bottom-top)return
    const result=field.closest('[data-swn-inventory]')?.querySelector('.swn-rack > :first-child')?.getBoundingClientRect()
    const end=result && result.bottom>rect.bottom && result.bottom-rect.top<=bottom-top?result.bottom:rect.bottom
    const gap=Math.min(8,(bottom-top-(end-rect.top))/2)
    const dy=rect.top<top?rect.top-top-gap:end>bottom?end-bottom+gap:0
    if(dy)window.scrollBy({top:dy,behavior:'instant'})
  }
  function focus(){stop?.();stop=watchKeyboard(field,reveal)}
  function blur(){stop?.();stop=undefined}
  field.addEventListener('focus',focus)
  field.addEventListener('blur',blur)
  return ()=>{
    blur()
    field.removeEventListener('focus',focus)
    field.removeEventListener('blur',blur)
  }
}
