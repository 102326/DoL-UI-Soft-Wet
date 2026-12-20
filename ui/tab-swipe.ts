// Thalia listens on document to unfold the character bar. Only isolate
// horizontal travel inside a real, currently owned, scrolling tab strip.
export function tabSwipe(root:HTMLElement,selector:string,owns:(strip:Element)=>boolean,signal:AbortSignal){
  const options={signal,passive:true}
  let drag:{strip:Element;start:Touch}|undefined
  const clear=()=>{drag=undefined}
  root.addEventListener('touchstart',e=>{
    clear()
    const strip=e.target instanceof Element && e.target.closest(selector)
    const start=e.touches[0]
    if(!start || e.touches.length!==1 || !strip || !owns(strip) ||
       strip.scrollWidth<=strip.clientWidth || !['auto','scroll'].includes(getComputedStyle(strip).overflowX))return
    drag={strip,start}
  },options)
  root.addEventListener('touchmove',e=>{
    const t=e.touches[0]
    if(!drag || !t || e.touches.length!==1 || t.identifier!==drag.start.identifier || !owns(drag.strip))return
    if(Math.abs(t.clientX-drag.start.clientX)>Math.abs(t.clientY-drag.start.clientY))e.stopPropagation()
  },options)
  root.addEventListener('touchend',clear,options)
  root.addEventListener('touchcancel',clear,options)
}
