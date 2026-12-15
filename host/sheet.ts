// A sheet for live widgets which depend on their original parent, styles
// and delegated events. The browser moves a popover to the top layer without
// moving its DOM node. A native dialog is preferable for new, owned content.
export function presentSheet(node:HTMLElement, entry:HTMLElement, label:string, request:()=>boolean,
                             back:(fn:()=>boolean)=>()=>void) {
  const doc=node.ownerDocument
  if(!node.isConnected || !node.contains(entry) || !doc.body.contains(node) ||
     !node.showPopover || node.closest('[inert],[hidden],[popover],dialog') ||
     node.matches('[role],[aria-label],[aria-labelledby],[aria-modal]') ||
     doc.querySelector(':modal,:popover-open'))return

  const events=new AbortController()
  const {signal}=events
  const muted=new Set<HTMLElement>()
  const path=new Set<Element>()
  let stop:(()=>void)|undefined
  function mute(el:Element){
    if(el instanceof HTMLElement && !path.has(el) && !el.inert &&
       !el.matches('script,style,template,link,meta')){
      el.inert=true
      muted.add(el)
    }
  }
  // Only siblings of the path to this surface. Never scan the document or
  // descendants of a live canvas. Account for newly rendered neighbours.
  const peers=new MutationObserver(records=>{
    if(!node.isConnected || records.some(r=>[...r.removedNodes].some(n=>n instanceof Element && path.has(n)))){
      release()
      return
    }
    for(const record of records)for(const item of record.addedNodes){
      if(item instanceof HTMLElement && item.parentNode===record.target)mute(item)
    }
  })
  function release(){
    if(signal.aborted)return
    events.abort()
    stop?.()
    peers.disconnect()
    for(const el of muted)el.inert=false
    if(node.matches(':popover-open'))node.hidePopover()
    if(node.popover==='manual')node.removeAttribute('popover')
    for(const [key,value] of [['role','dialog'],['aria-modal','true'],['aria-label',label]] as const)
      if(node.getAttribute(key)===value)node.removeAttribute(key)
  }

  let composing=false
  const top=()=>node.matches(':popover-open') && !doc.querySelector(':modal')
  // A foreign owner can hide or detach its widget independently. Don't
  // retain a modal input lock or close a later re-opening of this node.
  node.addEventListener('toggle',()=>{
    if(!node.matches(':popover-open'))release()
  },{signal})
  function outside(e:MouseEvent){
    if(!e.composedPath().includes(node))return true
    const r=node.getBoundingClientRect()
    return e.target===node && (e.clientX<r.left || e.clientX>=r.right || e.clientY<r.top || e.clientY>=r.bottom)
  }
  let shade=false
  // The user agent may force pointer-events:none on ::backdrop. In that
  // case a tap targets an ancestor, not the surface that owns the shade.
  const capture={signal,capture:true}
  doc.addEventListener('pointerdown',e=>{
    shade=e.isPrimary && e.button===0 && top() && outside(e)
    if(shade)e.preventDefault()
  },capture)
  doc.addEventListener('pointercancel',()=>{shade=false},capture)
  doc.addEventListener('click',e=>{
    const tap=shade && top() && outside(e) && !e.defaultPrevented && !composing
    shade=false // request may itself click an original control behind the sheet
    if(tap){
      e.preventDefault()
      e.stopPropagation()
      request()
    }
  },capture)
  node.addEventListener('compositionstart',()=>{composing=true},{signal})
  node.addEventListener('compositionend',()=>{composing=false},{signal})
  node.addEventListener('focusout',()=>{composing=false},{signal})
  node.addEventListener('keydown',e=>{
    if(e.isComposing||composing||e.defaultPrevented||e.altKey||e.metaKey||e.ctrlKey||!top())return
    if(e.key==='Escape' && !e.repeat && !e.shiftKey && request())e.preventDefault()
    if(e.key!=='Tab')return
    const items=[...node.querySelectorAll<HTMLElement>('button,a,input,textarea,select,[tabindex]')]
      .filter(n=>n.tabIndex>=0 && !n.matches(':disabled') && !n.closest('[inert]') && n.getClientRects().length)
    const first=items[0], last=items.at(-1)
    if(first && last && doc.activeElement===(e.shiftKey?first:last)){
      e.preventDefault()
      const next=e.shiftKey?last:first
      next.focus()
    }
  },{signal})

  try{
    node.popover='manual'
    node.setAttribute('role','dialog')
    node.setAttribute('aria-label',label)
    node.setAttribute('aria-modal','true')
    node.showPopover()
    if(!node.matches(':popover-open')){release();return}
    for(let el:HTMLElement|null=node;el && el!==doc.body;el=el.parentElement){
      path.add(el)
      const parent=el.parentElement!
      for(const peer of parent.children)mute(peer)
      peers.observe(parent,{childList:true})
    }
    stop=back(()=>top() && (composing || request()))
    entry.focus({preventScroll:true})
    if(doc.activeElement!==entry){release();return}
    return {dispose:release,signal}
  }catch{
    release()
    return
  }
}
