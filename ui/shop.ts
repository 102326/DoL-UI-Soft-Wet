import {shopTools} from './shop-tools'
import {stockLabels} from './stock'
import {applyShopType} from './shop-type'
import type {PreferenceStore,ShopType} from './preferences'
import {shopOwned} from './shop-owned'
import {shopComparison} from './shop-comparison'
import type {Region,StoneFree} from '../sdk/connect'
import {foldedRailEdge,type AvoidTargets,type GripLane} from './placement'
import {shopSearch} from './shop-search'
import {shopHints} from './shop-hints'
import {shopPreview} from './shop-preview'
import {shopDisplay} from './shop-display'
import {shopTrail} from './shop-trail'
import {tabSwipe} from './tab-swipe'
import {liveSheet,sheetMotion} from './live-sheet'
import {currentPassage} from './passage'
import {passageBody} from './reading'
import {resizeOnFrame} from './resize'

function shopRoot(page:HTMLElement){
  if(page.id!=='passage-clothing-shop')return
  const body=passageBody(page)
  const roots=body?.querySelectorAll<HTMLElement>(':scope > #clothingShop-div.main-shop-div')
  return roots?.length===1?roots[0]:undefined
}

// This is a display option, not a second source of selection state. When
// Back goes straight to the whole store, a backdrop tap must not trigger it.
function returnsToList(){
  const game=Reflect.get(window,'SugarCube')
  return game?.State?.variables?.shopDefaults?.alwaysBackToShopButton===false
}

const link='.clothing-name > a.link-internal.macro-link[role=link]'
const shortcut=/^\((?:(?:Shift|Ctrl|Alt) \+ )?\d\)\s+/
// The first numbering pass prepends a text node. Renumbering can merge
// the shortcut with the name. Only compare plain native item labels.
function label(el:HTMLElement){
  const text=el.textContent.trim()
  return el.childElementCount ? text : text.replace(shortcut,'')
}
function locationOf(row:HTMLElement,search:string){
  const page=row.parentElement
  const name=row.querySelector<HTMLElement>(link)
  if(!name || !page?.matches('#shop-list-pages > .clothing-shop-page:not(.hidden)'))return
  return {search,name:label(name),page:page.className,index:[...page.children].indexOf(row),
    top:row.getBoundingClientRect().top,scroll:window.scrollY,width:page.clientWidth}
}

// A native department link replaces the contents of the current shop.
// Numbering can change, so retain the order and plain labels, not the nodes.
const departments=':scope > a.link-internal.macro-link[role=link]:not([data-passage])'
function departmentAt(root:HTMLElement,target:Element){
  const links=[...root.querySelectorAll<HTMLAnchorElement>(departments)]
  const index=links.findIndex(a=>a===target)
  const link=links[index]
  if(!link || link.childElementCount || link.matches('[aria-disabled=true]') || !link.getClientRects().length)return
  const names=links.map(label)
  if(!names[index] || names.filter(name=>name===names[index]).length!==1)return
  return {index,names,top:link.getBoundingClientRect().top,numbered:shortcut.test(link.textContent.trim())}
}
type Department=NonNullable<ReturnType<typeof departmentAt>>
function departmentLink(root:HTMLElement,spot:Department){
  const links=[...root.querySelectorAll<HTMLAnchorElement>(departments)]
  if(links.length!==spot.names.length || links[spot.index]?.childElementCount || links.some((a,i)=>label(a)!==spot.names[i]))return
  return links[spot.index]
}

function match(root:HTMLElement){
  const lists=root.querySelectorAll<HTMLElement>(':scope > #clothes-list.clothes-list')
  const list=lists[0]
  if(!list || lists.length!==1)return
  const unique=<T extends HTMLElement>(selector:string)=>{
    const nodes=list.querySelectorAll<T>(':scope > '+selector)
    return nodes.length===1 ? nodes[0] : undefined
  }
  const detail=unique('.clothing-details')
  const back=unique<HTMLAnchorElement>('.button-back-to-shop.div-link > a.link-internal.macro-link[role=link]')
  const input=unique<HTMLInputElement>('.optionsBar > .searchGroup .searchBar > input#textbox--shopnamefiltertextbox')
  const pages=unique('#shop-list-pages.shop-list-pages')
  const categories=unique('#shopCategories.shop-category-tabs')
  if(!detail || !back || !input || !pages || !categories)return
  return {list,detail,back,input,pages,categories}
}

// Keep item text at a stable width. Only the strip next to the handle
// switches between clickable padding and non-clickable margin.
function itemLane(list:HTMLElement,node:HTMLElement):GripLane{
  let applied:string|undefined
  function clear(){
    if(applied)list.style.removeProperty(applied)
    applied=undefined
  }
  return {node,clear,reserve(side,inset,alongside){
    const key=(alongside?'--swn-grip-':'--swn-pad-')+side
    if(!inset || applied!==key)clear()
    if(!inset || list.style.getPropertyValue(key)===inset+'px')return
    list.style.setProperty(key,inset+'px')
    applied=key
  }}
}

function bind(host:StoneFree,root:HTMLElement,rail:HTMLElement,layoutChanged:()=>void,ownsPage:()=>boolean,
  original:()=>void,shadow:ShadowRoot,store:PreferenceStore,preference:()=>ShopType){
  const tools=shopTools(original,layoutChanged)
  const motion=sheetMotion(host)
  type View=NonNullable<ReturnType<typeof match>>
  let view:View|undefined
  let lane:GripLane|undefined
  let choice:ReturnType<typeof locationOf>
  let opening:Department|undefined, origin:Department|undefined
  let retryReturn:(()=>void)|undefined
  let current:HTMLElement|undefined
  let closeSheet:(()=>void)|undefined
  let yielded:HTMLElement|undefined
  let stopInput:(()=>void)|undefined
  let pending=false, returning=false
  let expire=0
  const events=new AbortController()
  const {signal}=events
  const preview=shopPreview(root,signal)
  const trail=shopTrail()
  const owned=shopOwned(root,signal)
  const comparison=shopComparison(host,shadow,store,signal)
  const display=shopDisplay(root,original,signal,comparison)
  shopHints(root,()=>view,signal)
  tabSwipe(root,'#shopCategories.shop-category-tabs',strip=>view?.categories===strip,signal)
  tabSwipe(root,'#shop-pagination > .shop-pages',strip=>view?.list.contains(strip)===true,signal)
  let activeTab:Element|undefined
  let tabWidth=0
  function revealCategory({categories}:View){
    const tab=categories.querySelector(':scope > .category-group > .category-tab.active')
    if(!tab||!categories.clientWidth)return
    if(tab===activeTab&&categories.clientWidth===tabWidth)return
    activeTab=tab
    tabWidth=categories.clientWidth
    if(categories.scrollWidth<=tabWidth||getComputedStyle(categories).overflowX!=='auto')return
    const r=tab.getBoundingClientRect(),box=categories.getBoundingClientRect()
    if(r.left<box.left||r.right>box.right)
      categories.scrollLeft+=(r.left+r.right-box.left-box.right)/2
  }
  function avoid(targets:AvoidTargets){
    if(!view || !lane || !view.pages.isConnected || !view.list.contains(view.pages))return
    const {pages,detail,list,categories}=view
    // The whole item is a target. Do not also pin the handle against
    // every name inside it. Other controls keep their own hit areas.
    targets.controls=targets.controls.filter(n=>!pages.contains(n) || !n.matches('.clothing-item.div-link '+link))
    // The native links can be empty. A touch starting in the gap between
    // buttons still belongs to the strip, including its outermost pixels.
    targets.swipes=[categories,...list.querySelectorAll<HTMLElement>(':scope > #shop-pagination')]
    targets.controls.push(...list.querySelectorAll<HTMLElement>(':scope > .div-link'))
    targets.controls.push(...detail.querySelectorAll<HTMLElement>('.div-link'))
    targets.lane=lane
  }
  function bottomEdge(){
    return rail.matches('[data-swn-overview="sheet"].stowed') ? Math.min(innerHeight,rail.getBoundingClientRect().top) : innerHeight
  }
  function available(link:HTMLElement){
    return ownsPage() && root.contains(link) && !link.closest('[hidden],[inert],[aria-disabled=true]') &&
      link.getClientRects().length>0 && getComputedStyle(link).visibility==='visible'
  }
  function focusShopLink(link:HTMLElement,box:HTMLElement,previousTop?:number){
    if(document.activeElement!==document.body || !available(link))return
    const r=box.getBoundingClientRect()
    const limit=bottomEdge()-r.height-8
    // A new department shares its first row with the help and filter
    // buttons. Leave the native version line above all three buttons.
    const floor=previousTop===undefined?20:8
    const top=Math.max(floor,Math.min(previousTop??floor,limit))
    // A department can inherit the old menu's scroll offset. Only move
    // its header if clipped. A return targets the original link position.
    if(r.top<floor || r.top>limit || previousTop!==undefined){
      window.scrollBy({top:r.top-top,behavior:'instant'})
    }
    link.focus({preventScroll:true})
    if(document.activeElement===link && !signal.aborted)return top
  }
  function stopRetry(){
    if(!retryReturn)return
    retryReturn=undefined
    resize.unobserve(root)
  }
  function restoreDepartment(spot:Department){
    const link=departmentLink(root,spot)
    if(!link)return
    const top=focusShopLink(link,link,spot.top)
    if(top===undefined || !spot.numbered)return
    // Shortcuts can wrap earlier lines. On Android they may already be
    // present while the menu is still too short to scroll to the last link.
    if(shortcut.test(link.textContent.trim())){
      if(Math.abs(link.getBoundingClientRect().top-top)<1)return
      resize.observe(root)
    }else observer.observe(link,{childList:true,characterData:true,subtree:true})
    const scroll=window.scrollY,width=innerWidth,height=innerHeight
    retryReturn=()=>{
      if(document.activeElement!==link || scroll!==window.scrollY || width!==innerWidth || height!==innerHeight ||
        !available(link) || departmentLink(root,spot)!==link)return stopRetry()
      // The heading and the game may both update the menu before
      // numberify. Re-arm after the root observer's disconnect in sync().
      if(!shortcut.test(link.textContent.trim())){
        observer.observe(link,{childList:true,characterData:true,subtree:true})
        return
      }
      const delta=link.getBoundingClientRect().top-top
      if(delta>document.documentElement.scrollHeight-height-scroll+1){
        resize.observe(root)
        return
      }
      stopRetry()
      if(Math.abs(delta)>=1)window.scrollBy({top:delta,behavior:'instant'})
    }
  }
  const nav:Navigator & {virtualKeyboard?:EventTarget & {boundingRect:DOMRectReadOnly}}=navigator
  const keyboard=nav.virtualKeyboard
  function revealFilter(){
    if(!view || document.activeElement!==view.input || !ownsPage())return
    // Some keyboards change only the visual viewport, others report a
    // docked rectangle without resizing anything. Never opt into overlay.
    const v=window.visualViewport
    if(v && v.scale!==1)return
    const top=v?.offsetTop??0
    const visibleBottom=top+(v?.height??innerHeight)
    let bottom=Math.min(bottomEdge(),visibleBottom)
    const field=view.input.getBoundingClientRect()
    const clear=view.input.closest('.searchGroup')?.querySelector(':scope > button')?.getBoundingClientRect()
    const k=keyboard?.boundingRect
    if(k && k.height>0 && k.bottom>=visibleBottom-1){
      if(k.right<=field.left || k.left>=(clear?.right??field.right))return
      bottom=Math.min(bottom,k.top)
    }
    const space=bottom-top
    if(!field.height || space<field.height)return
    let start=field.top,end=field.bottom
    if(clear?.height && Math.max(end,clear.bottom)-Math.min(start,clear.top)<=space){
      start=Math.min(start,clear.top)
      end=Math.max(end,clear.bottom)
    }
    // Only include the first result if it fits together with the controls.
    const first=view.pages.querySelector(':scope > .clothing-shop-page:not(.hidden,[hidden]) > .clothing-item.div-link:not([data-swn-excluded])')
    const row=first?.getBoundingClientRect()
    if(row && row.bottom-start<=space)end=Math.max(end,row.bottom)
    const margin=Math.min(8,(space-(end-start))/2)
    const dy=start<top ? start-top-margin : end>bottom ? end-bottom+margin : 0
    if(dy)window.scrollBy({top:dy,behavior:'instant'})
  }
  window.addEventListener('resize',revealFilter,{signal})
  window.visualViewport?.addEventListener('resize',revealFilter,{signal})
  keyboard?.addEventListener?.('geometrychange',revealFilter,{signal})

  function item(v:View){
    if(!choice || v.input.value!==choice.search)return
    const page=v.pages.querySelector(':scope > .clothing-shop-page:not(.hidden)')
    if(!page || page.className!==choice.page)return
    const row=page.children[choice.index]
    const name=row?.querySelector<HTMLElement>(link)
    if(row instanceof HTMLElement && name && label(name)===choice.name)return {row,name}
  }
  function reset(){
    closeSheet?.()
    closeSheet=undefined
    yielded=undefined
    if(view){
      delete view.list.dataset.swnShop
      view.list.style.removeProperty('--swn-shop-rail')
    }
    if(current)delete current.dataset.swnChosen
    current=undefined
  }
  function request(){
    // Even a connected Back may belong to an outgoing visit. The observer
    // won't have run yet when the source changes during this very event.
    if(signal.aborted || !view || !ownsPage())return true
    const {back,detail}=view
    const now=match(root)
    if(!returnsToList() || back.closest('[hidden],[aria-disabled=true]') ||
      now?.back!==back || now.detail!==detail){
      // Give back the inline detail without guessing what Back now means.
      yielded=detail
      layout()
      return true
    }
    // Use the same anchor as the original Back control, never a second
    // assignment to shop variables or a replay of the category widget.
    back.click()
    return true
  }
  function open(v:View,animate:boolean){
    if(!returnsToList())return
    const frame=liveSheet(host,v.detail,'商品详情','返回列表',request,motion,animate)
    if(!frame)return
    if(v.detail.dataset.swnProduct)frame.button.dataset.swnTitle=v.detail.dataset.swnProduct
    if(signal.aborted){frame.dispose();return}
    const dispose=()=>{closeSheet=undefined;frame.dispose()}
    closeSheet=dispose
    frame.signal.addEventListener('abort',()=>{
      if(closeSheet!==dispose)return
      closeSheet=undefined
      yielded=v.detail
      v.list.dataset.swnShop='browse'
    },{once:true})
    return frame.button
  }

  function reserveRail({list,pages}:View){
    const covered=Math.max(0,Math.ceil(foldedRailEdge(rail)-pages.getBoundingClientRect().left))
    if(covered)list.style.setProperty('--swn-shop-rail',covered+'px')
    else list.style.removeProperty('--swn-shop-rail')
  }
  function layout(animate=true){
    if(!view || signal.aborted)return
    const {list,detail,back}=view
    reserveRail(view)
    const width=list.clientWidth
    const selected=!!detail.querySelector(':scope > .try-buttons')
    // The rail may open or fold without a window resize. Measure the actual
    // list and allow more room for the text as reading size increases.
    const wide=width>=Math.max(730,41*parseFloat(getComputedStyle(list).fontSize))
    list.toggleAttribute('data-swn-rack',wide && list.hasAttribute('data-swn-catalog'))
    const active=document.activeElement
    // The user has moved back to the search field. Keep the current detail
    // inline through this edit, even when the keyboard subsequently hides.
    if(wide)yielded=undefined
    else if(selected && active===view.input)yielded=detail
    const mode=selected && detail!==yielded ? wide?'split':'sheet' : 'browse'
    if(list.dataset.swnShop===mode && (!closeSheet || detail.querySelector('[data-swn-return]'))){
      revealCategory(view)
      return
    }
    const header=active?.hasAttribute('data-swn-return')
    const keep=active instanceof HTMLElement && detail.contains(active) && !header
    const offset=detail.scrollTop
    closeSheet?.()
    closeSheet=undefined
    list.dataset.swnShop=mode
    revealCategory(view)
    if(mode==='sheet' && !open(view,animate)){
      if(!signal.aborted)list.dataset.swnShop='browse'
      return
    }
    if(keep)active.focus({preventScroll:true})
    else if(header && wide)back.focus({preventScroll:true})
    detail.scrollTop=offset
    revealFilter()
  }

  const resize=resizeOnFrame(()=>{
    if(!ownsPage())return
    if(view)layout()
    else retryReturn?.()
  })
  const observer=new MutationObserver(sync)
  function sync(){
    if(signal.aborted)return
    observer.disconnect()
    observer.observe(root,{childList:true})
    const next=match(root)
    if(next)stopRetry()
    const changed=view?.pages!==next?.pages || view?.list!==next?.list
    if(changed){
      lane?.clear()
      lane=next && itemLane(next.list,next.pages)
      if(next)preview?.prepare(next.pages)
    }
    if(next?.input!==view?.input){
      stopInput?.()
      stopInput=next && shopSearch(root,next.input)
    }
    const replaced=view?.detail!==next?.detail || view?.list!==next?.list
    const local=!!next && !replaced && view?.back!==next.back
    if(local && current){
      delete current.dataset.swnChosen
      current=undefined
    }
    // Trying on a garment can replace every node inside one open drawer.
    // Reattach the new controls without treating the redraw as navigation.
    const redraw=!!closeSheet && !pending && !returning
    if(replaced){
      resize.disconnect()
      reset()
      if(next){resize.observe(next.list);resize.observe(rail)}
    }
    const entered=!view && next && opening
    if(entered){origin=entered;opening=undefined}
    view=next
    if(!next){
      trail.clear()
      tools.sync()
      display.sync()
      owned()
      activeTab=undefined
      const spot=returning && origin
      motion.stop()
      choice=undefined
      origin=undefined
      pending=returning=false
      if(changed)layoutChanged()
      if(spot)restoreDepartment(spot)
      else retryReturn?.()
      return
    }
    const {list,detail}=next
    const filter=changed?trail.enter(next):undefined
    if(filter!==undefined)choice=undefined
    const target=item(next)
    if(!target)choice=undefined
    tools.sync(next,target?.row,filter)
    display.sync(next,target?.row)
    owned(detail)
    layout(!redraw)
    if(signal.aborted)return
    if(changed)layoutChanged()
    if(changed)display.resume(trail.restore(next))
    if((replaced || local) && choice && target){
      if(pending || returning){
        // Regaining focus finishes a mobile rail transition. A measurement
        // made while it is sliding can temporarily reduce a card to 60px.
        if(!closeSheet){
          target.name.focus({preventScroll:true})
          if(signal.aborted || !target.name.isConnected)return
          reserveRail(next)
        }
        // The game scrolls to the top and rebuilds the results on selection.
        // Anchor a single verified result, never match by translated name alone.
        const rect=target.row.getBoundingClientRect()
        const limit=Math.max(0,bottomEdge()-rect.height-10)
        const old=choice.scroll>0 || returning ? choice.top : rect.top
        // Do not pan to a partially visible row that stayed under the finger.
        let top=local && choice.top<bottomEdge() && choice.top+rect.height>0
          ?choice.top:Math.min(limit,Math.max(0,old))
        // After rotation the same item may now be several lines lower.
        // Preserve the new position when both it and the filter already fit.
        if(returning && choice.width!==target.row.parentElement?.clientWidth){
          const field=next.input.getBoundingClientRect()
          const space=rect.top-field.top
          if(space>=0 && space+8<=limit)
            top=Math.max(space+8,Math.min(limit,rect.top))
        }
        if(Math.abs(rect.top-top)>=1)window.scrollBy({top:rect.top-top,behavior:'instant'})
      }
      if(returning)choice=undefined
      else {
        current=target.row
        current.dataset.swnChosen=''
      }
    }
    pending=returning=false
    observer.observe(list,{childList:true})
    observer.observe(detail,{childList:true})
    if(entered && list.dataset.swnShop==='browse' && next.back.parentElement){
      focusShopLink(next.back,next.back.parentElement)
      applyShopType(list,preference(),signal)
    }
  }

  function activate(e:MouseEvent|KeyboardEvent){
    if(!(e.target instanceof Element))return
    // Enter can replace the menu directly on keydown. A numbered shortcut
    // calls the native anchor's click(), so its click is not trusted.
    if(e instanceof KeyboardEvent && (e.isComposing || e.repeat || (e.key!=='Enter' && e.key!==' ')))return
    if(!view){
      if(root.querySelector(':scope > #clothes-list'))return
      opening=departmentAt(root,e.target)
      if(!opening)return
    }else if(trail.capture(view,e.target,tools.filter)){
      choice=undefined
    }else if(view.back.parentElement?.contains(e.target)){
      returning=true
      preview?.arm(e,view,view.back.parentElement,true)
    }else{
      const row=e.target.closest<HTMLElement>('.clothing-item.div-link')
      if(!row || !view.pages.contains(row))return
      choice=locationOf(row,view.input.value)
      pending=true
      if(choice)preview?.arm(e,view,row,false)
    }
    // A cancelled action must not turn a later redraw into a return.
    cancelAnimationFrame(expire)
    expire=requestAnimationFrame(()=>{opening=undefined;pending=returning=false;trail.cancel()})
  }
  root.addEventListener('click',activate,{capture:true,signal})
  root.addEventListener('keydown',activate,{capture:true,signal})
  // SugarCube forwards keyboard activation synchronously from keypress.
  // The keydown dispatch may have already finished before that callback.
  root.addEventListener('keypress',activate,{capture:true,signal})
  root.addEventListener('focusout',stopRetry,{capture:true,signal})
  // Focus moves into the comparison dialog outside the list. Keep the
  // sidebar from covering its source and making every offer inert on resize.
  return {root,avoid,sync,engaged:()=>comparison.engaged() || !!view?.list.matches(':focus-within'),dispose(){
    events.abort()
    trail.clear()
    tools.dispose()
    cancelAnimationFrame(expire)
    observer.disconnect()
    resize.disconnect()
    stopInput?.()
    lane?.clear()
    motion.stop()
    reset()
  }}
}

export function clothingShop(host:StoneFree,{passages,rail}:Region,layoutChanged:()=>void,shadow:ShadowRoot,store:PreferenceStore){
  let source:HTMLElement|undefined,attempted=false
  const restore=document.createElement('button')
  restore.type='button'
  restore.textContent='紧凑布局'
  restore.dataset.swnShopRestore=''
  function start(root:HTMLElement){
    active=bind(host,root,rail,layoutChanged,ownsPage,original,shadow,store,()=>{
      if(attempted)return 'game'
      attempted=true
      return store.read().shopType
    })
    active.sync()
  }
  function original(){
    if(!source || !active || !ownsPage())return
    const old=active
    active=undefined
    old.dispose()
    restore.onclick=()=>{
      if(!source || !ownsPage())return
      restore.remove()
      restore.onclick=null
      start(source)
      source.querySelector<HTMLElement>('[data-swn-shop-tools] button')?.focus({preventScroll:true})
      layoutChanged()
    }
    source.before(restore)
    restore.focus()
    layoutChanged()
  }
  let page:HTMLElement|undefined, active:ReturnType<typeof bind>|undefined
  let unlabel:(()=>void)|undefined
  function leave(){
    boundary.disconnect()
    unlabel?.()
    unlabel=undefined
    const old=active
    active=source=undefined
    attempted=false
    restore.onclick=null
    restore.remove()
    page=undefined
    old?.dispose()
  }
  function ownsPage(){
    if(!source || !page)return false
    if(currentPassage(passages)===page && shopRoot(page)===source)return true
    leave()
    layoutChanged()
    return false
  }
  // Watch the ownership boundary only. The list observer handles the
  // contents. Losing ownership releases even without a click or a new page
  // event. Only a host refresh may bind a new visit.
  const boundary=new MutationObserver(()=>{if(ownsPage())watch()})
  function watch(){
    if(!page || !source)return
    boundary.disconnect()
    boundary.observe(passages,{childList:true})
    for(const peer of passages.children){
      boundary.observe(peer,{childList:peer===page,attributeFilter:['id','class']})
    }
    const container=source.parentElement
    if(container && container!==page)boundary.observe(container,{childList:true,attributeFilter:['id']})
    boundary.observe(source,{attributeFilter:['id','class']})
  }
  function avoid(targets:AvoidTargets){active?.avoid(targets)}
  return {leave,avoid,engaged:()=>active?.engaged() ?? false,refresh(){
    const next=currentPassage(passages)
    const root=next && shopRoot(next)
    if(next===page && root===source)return
    leave()
    if(!root){
      if(next)unlabel=stockLabels(next)
      if(unlabel)page=next
      return
    }
    page=next
    source=root
    watch()
    start(root)
  }}
}
