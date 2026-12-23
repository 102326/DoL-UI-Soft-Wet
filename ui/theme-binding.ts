// The live passage root is the capability. An old reference cannot bind
// another session, and independent popups never write to body or :root.
const slot=Symbol.for('soft-wet.next.bindTheme')
const marker='data-swn-theme'
let sequence=0

export function themeBinding(passages:HTMLElement){
  const doc=passages.ownerDocument
  const id='next-'+(++sequence).toString(36)
  const surfaces=new Map<HTMLElement,()=>void>()
  const observer=new MutationObserver(()=>{
    for(const node of surfaces.keys())if(!allowed(node) || node.getAttribute(marker)!==id)remove(node)
  })
  function watch(){
    observer.disconnect()
    // Watch only the direct boundaries of live popup roots, including
    // nested portals. No document-wide subtree or style observation.
    for(const node of surfaces.keys()){
      for(let parent=node.parentElement;parent;parent=parent.parentElement)
        observer.observe(parent,{childList:true})
    }
  }
  function allowed(node:HTMLElement){
    return node instanceof HTMLElement && node!==doc.body && doc.body.contains(node) &&
      !node.closest('#story,#ui-bar,[data-sw-owner],[data-sf-owner]') &&
      !node.contains(passages) && !node.querySelector('#ui-bar,#story')
  }
  function remove(node:HTMLElement){
    if(!surfaces.delete(node))return
    if(node.getAttribute(marker)===id)node.removeAttribute(marker)
    watch()
  }
  function bind(node:HTMLElement){
    if(Reflect.get(passages,slot)!==bind || !passages.matches('body > #story > #passages[data-sw-next]') ||
       !allowed(node) || node.hasAttribute(marker))return
    node.setAttribute(marker,id)
    const release=()=>{
      if(surfaces.get(node)===release)remove(node)
    }
    surfaces.set(node,release)
    watch()
    return release
  }
  const selector='body:has(> #story > #passages[data-sw-next]) ['+marker+'="'+id+'"]'
  if(!Reflect.has(passages,slot))Object.defineProperty(passages,slot,{value:bind,configurable:true})
  return {selector,dispose(){
    if(Reflect.get(passages,slot)===bind)Reflect.deleteProperty(passages,slot)
    for(const node of surfaces.keys())remove(node)
    observer.disconnect()
  }}
}
