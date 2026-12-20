interface HintWindow extends Window {
  jQuery?:{
    (node:Element):{data:(key:string)=>unknown;tooltip:(action:'hide')=>void}
    fn?:{tooltip?:unknown}
  }
}

// A tap on a meter generates mouseover and click in the same turn.
// SugarCube can then discard the entire list and its jQuery data before
// mouseleave, leaving a delayed popup with a resize handler on window.
export function shopHints(root:HTMLElement,pages:()=>HTMLElement|undefined,signal:AbortSignal){
  const win:HintWindow=window
  const $=win.jQuery
  if(typeof $!=='function'||typeof $.fn?.tooltip!=='function')return
  let meter:Element|undefined
  const types='.clothing-integrity,.clothing-reveal,.clothing-warmth'
  const retire=()=>{
    const target=meter
    meter=undefined
    if(!target||!pages()?.contains(target)||!target.matches('[tooltip]'))return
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
    if(target?.matches('[tooltip]')&&pages()?.contains(target)&&
       target.closest('.clothing-item.div-link')&&!target.closest('[data-sf-owner],[data-sw-owner]'))meter=target
  },{signal})
  root.addEventListener('mouseout',event=>{
    if(meter && event.target instanceof Element && meter.contains(event.target) &&
       !(event.relatedTarget instanceof Node&&meter.contains(event.relatedTarget)))meter=undefined
  },{signal})
  // Keep the original hover, click, keyboard handlers and default action.
  root.addEventListener('click',retire,{capture:true,signal})
  root.addEventListener('input',retire,{capture:true,signal})
  signal.addEventListener('abort',retire,{once:true})
}
