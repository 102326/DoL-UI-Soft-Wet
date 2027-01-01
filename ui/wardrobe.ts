import {wardrobeShelf} from './wardrobe-shelf'
import {wardrobeActions} from './wardrobe-actions'
import {tabMotion} from './tab-motion'
import type {CharacterArea,Region,StoneFree} from '../sdk/connect'
import {fitPortrait} from './wardrobe-portrait'
import {portraitZoom} from './wardrobe-zoom'
import {liveSheet,sheetMotion} from './live-sheet'
import {currentPassage} from './passage'
import {passageBody} from './reading'
import {resizeOnFrame} from './resize'

function anchors(page:HTMLElement){
  const body=passageBody(page)
  if(!body || body.closest('[data-sf-owner],[data-sw-owner]'))return
  const single=(id:string)=>{
    const nodes=body.querySelectorAll<HTMLElement>(':scope > #'+id)
    const node=nodes[0]
    if(nodes.length===1 && node && !node.matches('[data-sf-owner],[data-sw-owner]'))return node
  }
  const worn=single('clotheson')
  const links=body.querySelectorAll<HTMLElement>('#wardrobeLinks')
  if(links.length!==1)return
  const tabs=links[0]!
  // 0.5.14 groups native category icons under a heading. Keep the block
  // together and leave its selection, labels and redraws to the game.
  const block=tabs.parentElement
  const grouped=block?.parentElement===body && block.matches('div.wardrobeTabsBlock') &&
    block.childElementCount===2 && block.firstElementChild?.id==='wardrobeHeading' &&
    !block.matches('[data-sw-owner],[data-sf-owner]') &&
    !block.querySelector('[data-sw-owner],[data-sf-owner]') &&
    tabs.querySelector(':scope > .shop-category-tabs > .category-group > .category-tab.div-link[id^="dynamic-"]')
  const parts=grouped?block:single('wardrobeLinks')
  const list=single('wardrobeList'), outfits=single('listoutfits')
  if(worn && parts && list && outfits)return {body,worn,parts,list,outfits}
}

type Wardrobe=NonNullable<ReturnType<typeof anchors>>

function sameAnchors(a:Wardrobe,b:Wardrobe|undefined){
  return !!b && a.body===b.body && a.worn===b.worn && a.parts===b.parts && a.list===b.list && a.outfits===b.outfits
}

// Native actions own validation, inventory updates and redraws. Only follow
// the focus if its link disappeared and nothing else has claimed it.
function followFocus(page:HTMLElement,view:Wardrobe){
  let cancel:(()=>void)|undefined
  let temporary:HTMLAnchorElement|undefined
  function clear(){
    if(!temporary)return
    temporary.removeEventListener('blur',clear)
    if(temporary.getAttribute('tabindex')==='-1')temporary.removeAttribute('tabindex')
    temporary=undefined
  }
  function focus(target:HTMLAnchorElement){
    // Dynamic category links may only have onclick. Make the selected one
    // focusable on return without inserting a new stop in the Tab order.
    if(!target.matches('[href],[tabindex],[contenteditable]')){
      clear()
      temporary=target
      target.tabIndex=-1
      target.addEventListener('blur',clear,{once:true})
    }
    target.focus({preventScroll:true})
    if(temporary===target && document.activeElement!==target)clear()
  }
  const unavailable='[inert],[hidden],.hidden,[aria-hidden=true],[aria-disabled=true],[data-sf-owner],[data-sw-owner]'
  function usable(a:HTMLAnchorElement){
    return !a.closest(unavailable) && a.getClientRects().length>0 && getComputedStyle(a).visibility==='visible'
  }
  function activated(e:MouseEvent|KeyboardEvent){
    if(e instanceof KeyboardEvent && (e.key!=='Enter' || e.isComposing || e.altKey || e.ctrlKey || e.metaKey || e.shiftKey))return
    cancel?.()
    const link=e.target instanceof Element && e.target.closest<HTMLAnchorElement>('a')
    if(!link || link.closest(unavailable))return
    const {parts,list}=view
    const group=parts.contains(link)?parts:list.contains(link)?list:undefined
    if(!group)return
    // Subsequent native tabs lose tabindex. A real tap may start on body.
    // Never take focus from another control or follow a scripted activation.
    const pointer=group===parts && e instanceof MouseEvent && e.isTrusted && e.detail>0 &&
      document.activeElement===document.body && link.matches('a[id^="dynamic-"]')
    if(document.activeElement!==link && !pointer)return
    const selector=group===parts?'a':'.wardrobeItem a'
    const name=link.textContent.trim()
    if(!name || !link.matches(selector))return
    const id=link.id, passage=link.dataset.passage
    const match=()=>{
      const found=[...group.querySelectorAll<HTMLAnchorElement>(selector)].filter(a=>
        a.textContent.trim()===name && a.id===id && a.dataset.passage===passage)
      return found.length===1?found[0]:undefined
    }
    const unique=match()===link
    const y=link.getBoundingClientRect().top
    const restore=()=>{
      if(link.isConnected)return
      cancel?.()
      if(!group.isConnected || document.activeElement!==document.body || page.closest('[inert]'))return
      const next=unique && match()
      if(next && usable(next)){
        group.scrollTop+=next.getBoundingClientRect().top-y
        focus(next)
        if(document.activeElement===next)return
      }
      // SugarCube can renumber every link. Follow only a unique, selected
      // category, never the garment that took the old link's place.
      const selected=[...parts.querySelectorAll<HTMLAnchorElement>('a[aria-current=true],a[aria-selected=true],a.selected')]
        .filter(usable)
      const active=selected[0]
      if(!active || selected.length!==1 || !parts.isConnected)return
      const pane=parts.getBoundingClientRect(),row=active.getBoundingClientRect()
      if(row.top<pane.top)parts.scrollTop-=pane.top-row.top
      else if(row.bottom>pane.bottom)parts.scrollTop+=row.bottom-pane.bottom
      focus(active)
    }
    if(group===parts){
      const nextFrame=requestAnimationFrame(()=>{cancel=undefined;restore()})
      cancel=()=>{cancelAnimationFrame(nextFrame);cancel=undefined}
      return
    }
    const observer=new MutationObserver(restore)
    observer.observe(group,{childList:true,subtree:true})
    const frame=requestAnimationFrame(()=>cancel?.())
    cancel=()=>{observer.disconnect();cancelAnimationFrame(frame);cancel=undefined}
  }
  // SugarCube also activates links on Enter without dispatching a DOM click.
  page.addEventListener('click',activated,true)
  page.addEventListener('keydown',activated,true)
  return ()=>{
    cancel?.()
    clear()
    page.removeEventListener('click',activated,true)
    page.removeEventListener('keydown',activated,true)
  }
}

// Leave the original list in the document and usable without a sheet. No
// inventory knowledge, no assumption about what applying an outfit does.
function outfitView(host:StoneFree,outfits:HTMLElement,tools:HTMLElement){
  if(!host.presentSheet || !outfits.showPopover)return ()=>{}
  const motion=sheetMotion(host)
  const open=document.createElement('button')
  open.type='button'
  open.textContent='套装详情'
  open.setAttribute('aria-haspopup','dialog')
  tools.prepend(open)
  let sheet:ReturnType<typeof liveSheet>
  function close(){
    if(!sheet)return false
    sheet.dispose()
    if(open.isConnected && !open.hidden && !open.closest('[inert]'))open.focus({preventScroll:true})
    return true
  }
  function update(){
    // A source can withdraw its own picker without removing the container.
    // The inserted Back button must not count as a surviving source action.
    const missing=outfits.matches('[hidden],[inert],[aria-hidden=true]') ||
      !outfits.getClientRects().length ||
      !outfits.querySelector('a,button:not([data-swn-return]),input,select,textarea,summary')
    if(sheet && !missing && outfits.contains(sheet.button))return
    if(sheet){open.hidden=missing;close()}
    open.hidden=missing || outfits.matches('[role],[aria-label],[aria-labelledby],[aria-modal],[popover]')
  }
  const observer=new MutationObserver(update)
  observer.observe(outfits,{childList:true,subtree:true,attributes:true,attributeFilter:['hidden','class','style','aria-hidden','inert']})
  // On reload, the ancestor #passages can still be display:none during mount.
  // Once revealed, the picker itself has no new mutations to observe.
  const size=new ResizeObserver(update)
  size.observe(outfits)
  update()
  open.onclick=()=>{
    if(!outfits.isConnected || sheet)return
    const frame=liveSheet(host,outfits,'套装详情','返回衣柜',close,motion)
    // The initial focus may synchronously retire this picker.
    if(!open.isConnected){frame?.dispose();return}
    sheet=frame
    if(sheet)sheet.signal.addEventListener('abort',()=>{sheet=undefined},{once:true})
    else outfits.scrollIntoView({block:'nearest'})
  }
  return ()=>{open.onclick=null;observer.disconnect();size.disconnect();sheet?.dispose();motion.stop();open.remove()}
}

function bind(host:StoneFree,region:Region,area:CharacterArea,page:HTMLElement,view:Wardrobe,visit:{original:boolean}){
  const tools=document.createElement('div')
  tools.dataset.swnWardrobeTools=''
  const mode=document.createElement('button')
  mode.type='button'
  mode.textContent='分栏布局'
  tools.append(mode)
  const {body}=view
  view.outfits.before(tools)
  let release:(()=>void)|undefined,shelf:ReturnType<typeof wardrobeShelf>|undefined
  function enable(){
    function layout(){
      const width=body.clientWidth
      const size=parseFloat(getComputedStyle(body).fontSize)
      const compact=width<Math.max(574,31*size)
      const next=compact?'compact':'wide'
      if(body.dataset.swnWardrobe!==next)body.dataset.swnWardrobe=next
    }
    layout()
    const resize=resizeOnFrame(layout)
    resize.observe(body)
    const stop=followFocus(body,view)
    const tabs=tabMotion(view.parts,'a:is(.selected,[aria-current=true],[aria-selected=true])')
    const restore=fitPortrait(region.rail,area,view.worn)
    const releaseZoom=portraitZoom(host,area,()=>region.character===area && currentPassage(region.passages)===page &&
      page.id==='passage-wardrobe' && body.hasAttribute('data-swn-wardrobe') && sameAnchors(view,anchors(page)))
    const close=outfitView(host,view.outfits,tools)
    const actions=wardrobeActions(body,view.outfits)
    if(view.parts.id==='wardrobeLinks')shelf=wardrobeShelf(view,tools)
    mode.textContent='切换原版'
    mode.dataset.swnOriginal=''
    release=()=>{
      resize.disconnect()
      shelf?.dispose()
      shelf=undefined
      actions()
      close()
      releaseZoom()
      tabs()
      stop()
      restore()
      delete body.dataset.swnWardrobe
      mode.textContent='分栏布局'
      delete mode.dataset.swnOriginal
      release=undefined
    }
  }
  mode.onclick=()=>{
    visit.original=!!release
    if(release)release()
    else enable()
  }
  if(!visit.original)enable()
  return Object.assign(()=>{mode.onclick=null;release?.();tools.remove()}, {
    replace(list:HTMLElement){delete view.list.dataset.swnAux;view.list=list;shelf?.watch()}
  })
}

export function wardrobe(host:StoneFree,region:Region){
  const visit={original:false}
  let current:HTMLElement|undefined, area:CharacterArea|undefined
  let view:Wardrobe|undefined, dispose:ReturnType<typeof bind>|undefined
  const observer=new MutationObserver(sync)
  function sync(){
    const page=current
    if(!page?.isConnected || page.parentElement!==region.passages ||
       !page.matches('#passage-wardrobe.passage:not(.passage-out)'))return leave()
    observer.disconnect()
    const next=currentPassage(region.passages)===page ? anchors(page) : undefined
    if(view && next && dispose && view.body===next.body && view.parts===next.parts && view.worn===next.worn &&
       view.outfits===next.outfits && view.list!==next.list)dispose.replace(next.list)
    if(!view || !sameAnchors(view,next)){
      dispose?.()
      view=next
      dispose=area && view ? bind(host,region,area,page,view,visit) : undefined
    }
    // A page or region can disappear without :passageinit, including an
    // in-place change of id. Do not watch individual inventory rows.
    observer.observe(region.passages,{childList:true})
    const attributes=['id','data-sf-owner','data-sw-owner']
    observer.observe(page,{childList:true,attributes:true,attributeFilter:[...attributes,'class']})
    const body=passageBody(page)
    for(const child of page.children)observer.observe(child,{attributes:true,attributeFilter:attributes,childList:child===body})
    if(body && body!==page){
      for(const child of body.children)observer.observe(child,{attributes:true,attributeFilter:attributes})
    }
    if(body)for(const block of body.querySelectorAll(':scope > .wardrobeTabsBlock')){
      observer.observe(block,{childList:true,subtree:true,attributes:true,attributeFilter:[...attributes,'class']})
    }
  }
  function leave(){
    observer.disconnect()
    dispose?.()
    dispose=undefined
    view=undefined
    area=undefined
    current=undefined
    visit.original=false
  }
  return {leave,engaged:()=>!!view?.body.matches('[data-swn-wardrobe]:focus-within'),refresh(){
    const live=currentPassage(region.passages)
    const page=live?.id==='passage-wardrobe'?live:undefined
    if(current===page && area===region.character)return
    leave()
    if(page && region.character){
      current=page
      area=region.character
      sync()
    }
  }}
}
