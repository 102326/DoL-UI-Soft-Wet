// The highlight is a CSS pseudo-element. No extra button, hit target,
// delayed selection or transition on the native tabs themselves.
export function tabMotion(group:HTMLElement,selector:string){
  let animation:Animation|undefined
  let last:DOMRect|undefined
  const media=matchMedia('(prefers-reduced-motion: reduce)')
  const one=()=>{
    const items=group.querySelectorAll<HTMLElement>(selector)
    if(items.length===1)return items[0]
  }
  let frame:number|undefined
  function cancel(){
    if(frame!==undefined)cancelAnimationFrame(frame)
    frame=undefined
    animation?.cancel()
    animation=undefined
  }
  function before(){
    last=one()?.getBoundingClientRect()
  }
  let current=one()
  const changes=new MutationObserver(()=>{
    const target=one()
    if(current===target)return
    const redrawn=!!current && !group.contains(current)
    current=target
    cancel()
    const old=last
    last=undefined
    if(!old?.width || !target || media.matches || !group.isConnected)return
    // A new native subtree still has pending layout work. In-place
    // selection (e.g. settings) can start its marker immediately.
    if(!redrawn)return slide(old,target)
    frame=requestAnimationFrame(()=>{
      frame=undefined
      if(group.isConnected && current===target && target.parentElement && !media.matches)slide(old,target)
    })
  })
  function slide(old:DOMRect,target:HTMLElement){
    if(typeof KeyframeEffect==='undefined' || !('pseudoElement' in KeyframeEffect.prototype) ||
       typeof target.animate!=='function' || getComputedStyle(target,'::after').content==='none')return
    const end=target.getBoundingClientRect()
    if(!end.width || Math.abs(old.top-end.top)>group.clientHeight)return
    const dx=old.left+old.width/2-end.left-end.width/2
    const dy=old.bottom-end.bottom
    // A WebView without pseudo-element animation must never move the control.
    try{
      animation=target.animate([{transform:'translate('+dx+'px,'+dy+'px) scaleX('+old.width/end.width+')'},
        {transform:'none'}],{pseudoElement:'::after',duration:154,easing:'cubic-bezier(.2,.7,.35,1)'})
    }catch{/* instant selection */}
  }
  changes.observe(group,{childList:true,subtree:true,attributeFilter:['class','aria-selected','aria-current','aria-pressed']})
  group.addEventListener('click',before,true)
  group.addEventListener('keydown',before,true)
  media.addEventListener('change',cancel)
  return ()=>{
    changes.disconnect()
    group.removeEventListener('click',before,true)
    group.removeEventListener('keydown',before,true)
    media.removeEventListener('change',cancel)
    cancel()
  }
}
