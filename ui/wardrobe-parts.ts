import {labels} from './wardrobe-index'
import {resizeOnFrame} from './resize'
import {tabSwipe} from './tab-swipe'

const names=new Set(Object.values(labels))
const excluded='[data-sf-owner],[data-sw-owner],[hidden],.hidden,[inert],[aria-disabled=true],[aria-hidden=true],[disabled]'

// A projection may have extra native controls. Only give the known, flat
// run of category links a horizontal strip and keyboard shortcuts.
export function knownParts(parts:HTMLElement){
  const seen=new Set<string>()
  for(const n of parts.childNodes){
    if(n instanceof Text && /^[|\s]*$/.test(n.data))continue
    if(!(n instanceof HTMLAnchorElement) || n.children.length ||
      !n.matches('a[id^="dynamic-"]:not([data-passage],[href],[contenteditable])') ||
      n.matches(excluded))return false
    const name=n.textContent.trim()
    if(!names.has(name) || seen.has(name))return false
    seen.add(name)
  }
  return seen.size>1
}

export function wardrobeParts(body:HTMLElement,parts:HTMLElement){
  const abort=new AbortController()
  const options={signal:abort.signal}
  const added=new Set<HTMLAnchorElement>()
  const next=document.createElement('button')
  next.type='button'
  next.dataset.swnPartNext=''
  next.setAttribute('aria-controls',parts.id)
  next.setAttribute('aria-label','下一组衣物部位')
  parts.after(next)
  body.dataset.swnPartBar=''

  function hint(){
    const end=parts.scrollLeft+parts.clientWidth>=parts.scrollWidth-1
    if(end===next.hasAttribute('data-end'))return
    next.toggleAttribute('data-end',end)
    next.setAttribute('aria-label',end?'回到第一组衣物部位':'下一组衣物部位')
  }
  function reveal(target:Element){
    if(body.dataset.swnWardrobe!=='compact')return
    const pane=parts.getBoundingClientRect(),r=target.getBoundingClientRect()
    if(r.left<pane.left)parts.scrollLeft+=r.left-pane.left-4
    else if(r.right>pane.right)parts.scrollLeft+=r.right-pane.right+4
  }
  function align(){
    if(body.dataset.swnWardrobe!=='compact')return
    const active=parts.querySelector('a:focus')??parts.querySelector('a.selected')
    if(active)reveal(active)
    hint()
  }
  next.addEventListener('click',()=>{
    if(parts.closest(excluded))return
    if(next.hasAttribute('data-end'))parts.scrollLeft=0
    else {
      const edge=parts.getBoundingClientRect().right
      const hidden=links().find(n=>n.getBoundingClientRect().right>edge+1)
      if(hidden)parts.scrollLeft+=hidden.getBoundingClientRect().left-edge+parts.clientWidth-4
    }
    hint()
  },options)
  const links=()=>[...parts.querySelectorAll<HTMLAnchorElement>(':scope > a')]
  parts.addEventListener('scroll',hint,{...options,passive:true})
  parts.addEventListener('focusin',e=>{if(e.target instanceof HTMLAnchorElement)reveal(e.target)},options)
  parts.addEventListener('keydown',e=>{
    const a=e.target
    if(!(a instanceof HTMLAnchorElement) || document.activeElement!==a || e.defaultPrevented ||
      e.altKey || e.shiftKey || e.metaKey || e.ctrlKey || e.isComposing || a.closest(excluded) ||
      a.onkeydown || !knownParts(parts))return
    if(e.key==='Enter' || e.key===' '){
      // Redrawn dynamic anchors have just an onclick, no href or key action.
      if(!a.hasAttribute('onclick') || a.hasAttribute('role'))return
      e.preventDefault()
      if(!e.repeat)a.click()
      return
    }
    const items=links().filter(el=>el.getClientRects().length && getComputedStyle(el).visibility==='visible')
    const i=items.indexOf(a)
    if(i<0)return
    const to=e.key==='ArrowRight'?i+1:e.key==='ArrowLeft'?i-1:e.key==='Home'?0:e.key==='End'?items.length-1:undefined
    if(to===undefined)return
    e.preventDefault()
    items[to]?.focus({preventScroll:true})
  },options)
  tabSwipe(parts,'#wardrobeLinks',strip=>strip===parts && !parts.closest(excluded),abort.signal)
  const resize=resizeOnFrame(align)
  resize.observe(parts)
  let frame:number|undefined
  function refresh(){
    // The original links initially have tabindex. A replacement may not.
    for(const tab of added)if(tab.parentElement!==parts){
      if(tab.getAttribute('tabindex')==='0')tab.removeAttribute('tabindex')
      added.delete(tab)
    }
    for(const tab of links())if(!tab.hasAttribute('tabindex')){
      added.add(tab)
      tab.tabIndex=0
    }
    if(body.dataset.swnWardrobe==='compact')frame??=requestAnimationFrame(()=>{frame=undefined;align()})
  }
  return {refresh,dispose(){
    abort.abort()
    resize.disconnect()
    if(frame!==undefined)cancelAnimationFrame(frame)
    for(const tab of added)if(tab.getAttribute('tabindex')==='0')tab.removeAttribute('tabindex')
    added.clear()
    next.remove()
    delete body.dataset.swnPartBar
  }}
}
