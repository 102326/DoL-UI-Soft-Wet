interface HintWindow extends Window {
  jQuery?:{
    (node:Element):{data:(key:string)=>unknown;tooltip:(action:'hide')=>void}
    fn?:{tooltip?:unknown}
  }
}

type HintsView={pages:HTMLElement;detail:HTMLElement}

// A tap emits mouseover and click in the same turn. Even a trait with
// delay 0 queues a timer. The row click can then discard the list and
// its jQuery data before mouseleave, retaining the page via resize.
export function shopHints(root:HTMLElement,view:()=>HintsView|undefined,signal:AbortSignal){
  const win:HintWindow=window
  const $=win.jQuery
  if(typeof $!=='function'||typeof $.fn?.tooltip!=='function')return
  let hovered:Element|undefined
  const trait='span.noDivider[tooltip-settings]:has(> img.clothing-trait:only-child)'
  const row='.clothing-integrity,.clothing-reveal,.clothing-warmth,.clothing-body > .clothing-traits > '+trait
  // A redraw can put a second, live icon under the stationary pointer.
  // Leave its tooltip alone until this detail is clicked or retired.
  const detail='.clothing-details > .trait-description > '+trait+
    ',.clothing-details > .warmth-scale-container > img.warmth-indicator'
  // The text has no tooltip-settings attribute at rest. Its plug-in
  // state appears on hover. Only recognise the stock icon, break and
  // single, noninteractive caption together in the active detail.
  const caption='.clothing-details > .trait-description > '+trait+
    '[tooltip]:first-child + br + div:last-child > span.tooltip-anchor:only-child:not([id],[role],[tabindex],:has(*))'
  const foreign='[data-sf-owner],[data-sw-owner]'
  function owned(target:Element){
    const current=view()
    if(!current || !target.matches('[tooltip]') || target.closest(foreign) || target.querySelector(foreign))return false
    if(current.pages.contains(target))return target.matches(row) && !!target.closest('.clothing-item.div-link')
    if(target.closest('.clothing-details')!==current.detail)return false
    if(target.matches(detail))return true
    return target.matches(caption) && !target.closest('.trait-description')?.querySelector(foreign)
  }
  const retire=()=>{
    const target=hovered
    hovered=undefined
    if(!target || !owned(target))return
    const hint=$(target)
    if(!hint.data('tooltip-settings'))return
    const timer=hint.data('tooltip-timeout')
    if(typeof timer==='number')clearTimeout(timer)
    // Only hide a mounted hint with its own handler. An undefined handler
    // makes the native hide routine unbind unrelated resize.tooltip hooks.
    if(hint.data('tooltip-instance')&&typeof hint.data('resizeHandler')==='function')hint.tooltip('hide')
  }
  root.addEventListener('mouseover',event=>{
    const target=event.target instanceof Element?event.target.closest('[tooltip]'):null
    if(target && owned(target))hovered=target
  },{signal})
  root.addEventListener('mouseout',event=>{
    if(hovered && event.target instanceof Element && hovered.contains(event.target) &&
       !(event.relatedTarget instanceof Node&&hovered.contains(event.relatedTarget)))hovered=undefined
  },{signal})
  // Keep the original hover, click, keyboard handlers and default action.
  root.addEventListener('click',retire,{capture:true,signal})
  root.addEventListener('input',retire,{capture:true,signal})
  signal.addEventListener('abort',retire,{once:true})
}
