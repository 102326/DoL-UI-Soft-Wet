// Stateless helpers. Matching, ownership, focus and activation stay with the caller.
export function resultIndex<T>(items:readonly T[],previous:T|undefined,step:number,
  same:(a:T,b:T)=>boolean=Object.is){
  if(!items.length)return -1
  const index=previous===undefined?0:Math.max(0,items.findIndex(item=>same(item,previous)))
  return (index+step%items.length+items.length)%items.length
}

/** Locate one existing hit in viewport coordinates, without touching focus or selection.
 * A supplied scroller is the only element that may scroll. */
export function centerResult(target:Element|Range,{scroller,top=0,bottom=innerHeight}:{
  scroller?:HTMLElement;top?:number;bottom?:number
}={}){
  const node=target instanceof Range?target.commonAncestorContainer:target
  if(!node.isConnected || node.ownerDocument!==document || (scroller && !scroller.contains(node)))return false
  const rect=target instanceof Range?target.getClientRects()[0]:target.getBoundingClientRect()
  if(!rect || !rect.height || !rect.width)return false
  if(scroller){
    const start=scroller.getBoundingClientRect().top+scroller.clientTop
    top=Math.max(top,start)
    bottom=Math.min(bottom,start+scroller.clientHeight)
  }
  if(!(bottom>top))return false
  const delta=rect.top-top-Math.max(0,(bottom-top-rect.height)/2)
  if(scroller)scroller.scrollTop+=delta
  else window.scrollBy({top:delta,behavior:'instant'})
  return true
}
