// A WebView with a mouse can restore the old hover target immediately
// after a touch click. Keep just that tap's original readout until the
// next interaction. Native hover, scrolling and click handlers stay live.
export function meterTouch(rail:HTMLElement,signal:AbortSignal){
  const doc=rail.ownerDocument
  let active:HTMLElement|undefined
  let until:AbortController|undefined
  function clear(){
    until?.abort()
    until=undefined
    if(active)delete active.dataset.swnReadout
    active=undefined
  }
  rail.addEventListener('click',e=>{
    if(!e.isTrusted || e.defaultPrevented || !(e instanceof PointerEvent) || e.pointerType!=='touch' ||
       !(e.target instanceof Element) || !rail.classList.contains('stowed'))return
    const item=e.target.closest<HTMLElement>('#story-caption > #mobileStats > .stat > mouse.tooltip-centertop:only-child')
    if(!item || item.closest('[data-sf-owner],[data-sw-owner],[inert]') ||
       !item.lastElementChild?.matches('span:not([hidden],.hidden)') ||
       item.querySelector('a,button,input,select,textarea,[role=button],[data-sf-owner],[data-sw-owner]'))return
    clear()
    active=item
    item.dataset.swnReadout=''
    until=new AbortController()
    const options={signal:until.signal,capture:true,passive:true}
    for(const type of ['pointerdown','pointermove','keydown','scroll','visibilitychange'])
      doc.addEventListener(type,clear,options)
    doc.defaultView?.addEventListener('blur',clear,options)
  },{signal,passive:true})
  signal.addEventListener('abort',clear,{once:true})
  return (blocked:boolean)=>{
    if(active && (blocked || !rail.contains(active) || !rail.classList.contains('stowed')))clear()
  }
}
