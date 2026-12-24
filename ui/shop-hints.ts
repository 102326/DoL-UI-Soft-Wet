interface HintWindow extends Window {
  jQuery?:{
    (node:Element):{data:(key:string)=>unknown;tooltip:(action:'hide')=>void}
    fn?:{tooltip?:unknown}
  }
}

// A tap emits mouseover and click in the same turn. Even a trait with
// delay 0 queues a timer. The row click can then discard the list and
// its jQuery data before mouseleave, retaining the page via resize.
export function shopHints(root:HTMLElement,pages:()=>HTMLElement|undefined,signal:AbortSignal){
  const win:HintWindow=window
  const $=win.jQuery
  if(typeof $!=='function'||typeof $.fn?.tooltip!=='function')return
  let hovered:Element|undefined
  const types='.clothing-integrity,.clothing-reveal,.clothing-warmth,'+
    '.clothing-body > .clothing-traits > span.noDivider[tooltip-settings]:has(> img.clothing-trait:only-child)'
  const foreign='[data-sf-owner],[data-sw-owner]'
  function owned(target:Element){
    return pages()?.contains(target) && target.matches('[tooltip]') && target.closest('.clothing-item.div-link') &&
      !target.closest(foreign) && !target.querySelector(foreign)
  }
  const retire=()=>{
    const target=hovered
    hovered=undefined
    if(!target || !target.matches(types) || !owned(target))return
    const hint=$(target)
    if(!hint.data('tooltip-settings'))return
    const timer=hint.data('tooltip-timeout')
    if(typeof timer==='number')clearTimeout(timer)
    // Only hide a mounted hint with its own handler. An undefined handler
    // makes the native hide routine unbind unrelated resize.tooltip hooks.
    if(hint.data('tooltip-instance')&&typeof hint.data('resizeHandler')==='function')hint.tooltip('hide')
  }
  root.addEventListener('mouseover',event=>{
    const target=event.target instanceof Element?event.target.closest(types):null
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
