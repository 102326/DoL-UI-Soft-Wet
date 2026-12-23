interface CaptionWindow extends Window {
  jQuery?:{
    (target:Element):{
      data(key:string):unknown
      tooltip(action:'hide'):void
      trigger(event:{type:string;clientX?:number;clientY?:number}):void
    }
    _data?(target:Element,key:'events'):{mouseover?:unknown;mouseout?:unknown;mousemove?:unknown}|undefined
    fn?:{tooltip?:unknown}
  }
}

// The game owns the tooltip and its delay. Check the actual delegate
// on every move. A redraw or late native rebind can change ownership.
export function portraitTooltip(image:HTMLElement,signal:AbortSignal){
  const win:CaptionWindow=window
  if(typeof win.jQuery!=='function' ||
     typeof win.jQuery._data!=='function' || typeof win.jQuery.fn?.tooltip!=='function')return
  const $=win.jQuery,bindings=win.jQuery._data
  let anchor:Element|null=null
  let active:HTMLCanvasElement|undefined
  function leave(){
    if(!active)return
    active=undefined
    delete image.dataset.swnHint
    // A detached or renamed anchor no longer reaches the delegate.
    if(anchor)$(anchor).tooltip('hide')
  }
  function move({target,clientX,clientY}:MouseEvent){
    if(!anchor || !(target instanceof HTMLCanvasElement) || target.parentElement!==image ||
       !target.matches('canvas.mainCanvas') || !anchor.isConnected ||
       image.nextElementSibling!==anchor || !anchor.matches('#characterTooltip[tooltip]') ||
       anchor.closest('[data-sw-owner],[data-sf-owner],[hidden],[inert]') ||
       target.closest('[data-sw-owner],[data-sf-owner],[hidden],[inert]') ||
       image.querySelectorAll(':scope > canvas.mainCanvas').length!==1 ||
       win.jQuery!==$ || $._data!==bindings || typeof $.fn?.tooltip!=='function')return leave()
    const events=bindings(target,'events')
    if(events?.mouseover || events?.mouseout || events?.mousemove ||
       !document.elementsFromPoint(clientX,clientY).includes(anchor))return leave()
    const hint=$(anchor)
    if(!hint.data('tooltip-settings') || hint.data('tooltip-disabled'))return leave()
    if(!active){
      active=target
      image.dataset.swnHint=''
      hint.trigger({type:'mouseenter.tooltip',clientX,clientY})
    }
    hint.trigger({type:'mousemove.tooltip',clientX,clientY})
  }
  image.addEventListener('mousemove',move,{signal})
  image.addEventListener('mouseleave',leave,{signal})
  signal.addEventListener('abort',leave,{once:true})
  return (enabled:boolean)=>{
    const sibling=image.nextElementSibling
    const next=enabled && sibling?.matches('#characterTooltip[tooltip]')?sibling:null
    if(next!==anchor || active && active.parentElement!==image)leave()
    anchor=next
  }
}
