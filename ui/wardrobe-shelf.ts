import {mountShelf} from './shelf-view'
import {knownParts,wardrobeParts} from './wardrobe-parts'
import {labels,partName,removedPiece,swatch,wardrobeIndex,type Closet,type Piece} from './wardrobe-index'

type Area={body:HTMLElement;parts:HTMLElement;list:HTMLElement}
export interface Shelf extends Closet {
  recent:ReadonlySet<number>
  available:ReadonlySet<number>
  icons:ReadonlyMap<number,Icon>
  fromTop:boolean
  parts:ReadonlySet<string>
  takeOff:boolean
  pending:boolean
  notice:string
}
const foreign='[data-sf-owner],[data-sw-owner]'
const unavailable=foreign+',.hidden,[hidden],[inert],[aria-hidden=true],[aria-disabled=true],[disabled]'
const rows=':scope > div.wardrobeItem.wardrobe-action.no-numberify'
const controls='a,button,input,select,textarea,summary,[role=button],[contenteditable],[tabindex],[onclick]'
const clean=(s:string)=>s.trim().replace(/\s+/g,' ')
type Link=HTMLAnchorElement

function variables(){
  const game=Reflect.get(window,'SugarCube') as {State?:{passage?:string;variables?:unknown}}|undefined
  return game?.State?.passage==='Wardrobe'?game.State.variables:undefined
}
function single<T>(all:T[]){
  if(all.length===1)return all[0]
}
function byName(links:Link[],title:string){
  return single(links.filter(n=>clean(n.textContent)===title))
}
function active(area:Area,view:Closet){
  const {parts,list,body}=area
  if(!body.isConnected || body.closest(foreign) || parts.parentElement!==body || list.parentElement!==body ||
    list.matches(foreign) || parts.matches(foreign) ||
    body.querySelectorAll(':scope > #wardrobeList').length!==1 ||
    body.querySelectorAll(':scope > #wardrobeLinks').length!==1 ||
    !body.closest('#passage-wardrobe.passage:not(.passage-out)'))return
  const tabs=[...parts.querySelectorAll<Link>(':scope > a[id^="dynamic-"]:not([data-passage])')]
  const selected=single(tabs.filter(el=>el.classList.contains('selected')))
  if(!selected || clean(selected.textContent)!==partName(view.slot) || selected.closest(unavailable))return
  const groups=new Map<string,Link>()
  for(const [key,title] of Object.entries(labels)){
    const el=byName(tabs,title)
    if(el && !el.closest(unavailable))groups.set(key,el)
  }
  const status=single([...list.querySelectorAll(':scope > u + i')])?.textContent.trim().match(/^(\d+)\s*\/\s*(\d+)$/)
  const current=view.items.filter(i=>i.slot===view.slot)
  const capacity=status && Number(status[1])===current.length && Number(status[2])===view.capacity?view.capacity:undefined
  const wear=single([...list.querySelectorAll<HTMLInputElement>(':scope > label > input[name=radiobutton-wardrobeoption]:checked')])
  if(!view.wear || !wear || wear.closest(unavailable) || clean(wear.parentElement!.textContent)!=='穿上')return
  const candidates=[...list.querySelectorAll<HTMLElement>(rows)]
  const links=candidates.flatMap(row=>{
    const link=single([...row.querySelectorAll<Link>(':scope > a.link-internal.macro-link[role=link][tabindex="0"]:not([data-passage])')])
    if(!link || link.closest(unavailable) || row.querySelector(foreign) ||
       row.querySelectorAll(controls).length!==1 || link.children.length || row.hasAttribute('onclick'))return []
    return [link]
  })
  const named=new Map<string,Link|undefined>()
  for(const link of links){
    const label=clean(link.textContent)
    named.set(label,named.has(label)?undefined:link)
  }
  const counts=new Map<string,number>()
  for(const item of current)counts.set(item.title,(counts.get(item.title)??0)+1)
  const matches=new Map<number,Link>()
  for(const item of current){
    const link=named.get(item.title)
    // An extension may put actions such as a towel or a hand switch in
    // the same list. Require a uniquely named actual item with its icon.
    if(counts.get(item.title)===1 && link?.parentElement?.querySelector(':scope > img.icon'))matches.set(item.id,link)
  }
  const off=named.get('脱掉')
  if(off && view.worn && off.parentElement?.childElementCount===1)matches.set(0,off)
  return {matches,groups,capacity}
}

type Icon={src:string;tone?:string}
// Copy only the resolved raster and colour filter of the exact native
// row. A cross-part search, duplicate name or external URL gets a glyph.
function rowIcons(links:Map<number,Link>){
  const icons=new Map<number,Icon>()
  for(const [id,link] of links){
    const icon=link.parentElement?.querySelector<HTMLImageElement>(':scope > img.icon')
    if(!icon || !id)continue
    const src=icon.currentSrc || icon.src
    if(!/^data:image\/(?:png|webp|jpeg|gif);base64,/i.test(src) && !src.startsWith('blob:'))continue
    // Stock colours can be painted with the image in a single update.
    // Never copy arbitrary classes, custom CSS or behavioural flags.
    const tone=[...icon.classList].find(c=>c.startsWith('icon-') && swatch(c.slice(5)))
    icons.set(id,tone?{src,tone}:{src})
  }
  return icons
}

function samePiece(a:Piece|undefined,b:Piece|undefined){
  return a?.id===b?.id && a?.name===b?.name && a?.title===b?.title && a?.color===b?.color &&
    a?.integrity===b?.integrity && a?.warmth===b?.warmth && a?.reveal===b?.reveal && a?.set===b?.set &&
    a?.primaryId===b?.primaryId
}

export function wardrobeShelf(area:Area,tools:HTMLElement){
  const index=wardrobeIndex()
  let snapshot:Shelf|undefined
  function update(next:Shelf){
    snapshot=next
    // A synchronous native redraw supersedes the pending state. Disabling
    // the focused button between those two writes would lose its anchor.
    if(!next.pending)return app?.update(next)
    if(app)queueMicrotask(()=>{
      if(snapshot===next && !original)app?.update(next)
    })
  }
  let targets:ReturnType<typeof active>
  let stopped=false,original=false
  let pending:Link|undefined
  const recent=new Set<number>()
  const pane=document.createElement('section')
  pane.dataset.swnInventory=''
  pane.setAttribute('aria-label','紧凑衣柜')
  // The list is replaced in place by the game and has to remain a direct
  // child. Let a disclosure control it by id without reparenting it.
  const more=document.createElement('details')
  more.dataset.swnMore=''
  const summary=document.createElement('summary')
  summary.setAttribute('aria-controls','wardrobeList')
  function label(){
    summary.textContent=original?'返回换装':'整理与扩展'
    summary.title=original?'保留筛选与对比，返回衣物卡片':'丢弃衣物、剪开套装、重复动作及扩展工具'
  }
  label()
  more.append(summary)
  const marked=new Set<HTMLElement>()
  let strip:ReturnType<typeof wardrobeParts>|undefined
  function releaseStrip(){
    strip?.dispose()
    strip=undefined
  }
  function refreshStrip(){
    if(!knownParts(area.parts))return releaseStrip()
    strip??=wardrobeParts(area.body,area.parts)
    strip.refresh()
  }
  let app:ReturnType<typeof mountShelf>|undefined
  function unmark(keepList=false){
    for(const row of marked){
      row.removeAttribute('data-swn-listed')
      row.removeAttribute('data-swn-source')
    }
    marked.clear()
    if(!keepList)delete area.list.dataset.swnAux
  }
  function hide(){
    releaseStrip()
    unmark()
    app?.unmount()
    app=undefined
    snapshot=undefined
    targets=undefined
    pending=undefined
    pane.remove()
    more.remove()
  }
  function raw(){
    original=true
    more.open=true
    // Keep search, comparison and pagination in the detached view.
    // The native panel starts at its action selector, never at a stale item.
    unmark()
    targets=undefined
    pending=undefined
    pane.remove()
    label()
    area.list.scrollTop=0
    summary.focus({preventScroll:true})
  }
  function read(){
    if(stopped || original)return
    const view=index(variables())
    const live=view && active(area,view)
    if(view && live)return {view,live}
  }
  function activate(id:number){
    const old=snapshot
    if(!old || pending || old.pending || !targets || stopped || original || !pane.isConnected ||
      pane.closest(unavailable) || document.querySelector(':modal,#ui-overlay.open'))return
    const fresh=read()
    const source=old.items.find(i=>i.id===id)
    const item=source?.primaryId && source.slot===old.slot && !old.available.has(id)
      ?old.items.find(i=>i.id===source.primaryId):source
    const to=item && old.slot!==item.slot?item.slot:undefined
    const offered=to?targets.groups.get(to):targets.matches.get(id)
    const link=to?fresh?.live.groups.get(to):fresh?.live.matches.get(id)
    const row=link?.parentElement
    if(row && marked.has(row))row.removeAttribute('data-swn-listed')
    try{
      if(!fresh || old.slot!==fresh.view.slot || !link || offered!==link || !link.isConnected ||
         !samePiece(old.worn,fresh.view.worn) ||
         (id!==0 && (!source || !item || !samePiece(source,fresh.view.items.find(i=>i.id===id)) ||
           (source!==item && !samePiece(item,fresh.view.items.find(i=>i.id===item.id))))) ||
         !link.getClientRects().length || getComputedStyle(link).visibility!=='visible' ||
         getComputedStyle(link).pointerEvents==='none'){
        sync('清单有变化，请重新选择。')
        return
      }
      pending=link
      update({...old,pending:true,notice:''})
      // Only dispatch the current native control. A category choice
      // never queues a follow-up equip, even if it redraws synchronously.
      link.click()
      if(stopped || original)return
      const records=changes.takeRecords()
      if(!link.isConnected || to || records.length)sync()
      else if(snapshot)update({...snapshot,notice:'等待清单更新，也可打开「整理与扩展」。'})
    }finally{
      if(row && marked.has(row) && row.isConnected)row.dataset.swnListed=''
    }
  }
  // Read only the colours of the rendered page, after Lit has patched the
  // rack. Resolve every native style before changing any of the copies.
  function tint(){
    if(!targets || !pane.isConnected)return
    const copies=pane.querySelectorAll<HTMLImageElement>('[data-piece] .swn-art img')
    const filters=Array.from(copies,copy=>{
      const id=Number(copy.closest<HTMLElement>('[data-piece]')?.dataset.piece)
      const icon=targets?.matches.get(id)?.parentElement?.querySelector<HTMLImageElement>(':scope > img.icon')
      if(!icon || (icon.currentSrc || icon.src)!==copy.src)return 'none'
      const style=getComputedStyle(icon).filter
      const safe=/^(?:(?:brightness|saturate|contrast|hue-rotate|grayscale|sepia|invert)\([-+.\d%]+(?:deg)?\)\s*)+$/.test(style)?style:'none'
      return getComputedStyle(copy).filter===safe?undefined:safe
    })
    copies.forEach((copy,i)=>{
      const tint=filters[i]
      if(tint)copy.style.filter=tint
    })
  }
  function sync(notice='',fromTop=false){
    cancel()
    if(stopped)return
    area.parts.toggleAttribute('data-swn-dividers',[...area.parts.childNodes].every(node=>
      node instanceof Text?/^[|\s]*$/.test(node.data):
      node instanceof HTMLAnchorElement && node.matches('a[id^=dynamic-]') && !node.closest(foreign)))
    if(original)return refreshStrip()
    const found=read()
    if(!found){
      // A list may be briefly empty between render batches. Keep the old
      // image inert until the next mutation, never retry an action.
      if(snapshot && !area.list.childElementCount && area.list.isConnected && !area.list.matches(foreign)){
        update({...snapshot,pending:true,notice:'正在更新清单…'})
        return
      }
      hide()
      return
    }
    const {live,view}=found
    if(pending?.isConnected && snapshot && snapshot.slot===view.slot &&
       samePiece(snapshot.worn,view.worn) && [...live.matches.values(),...live.groups.values()].includes(pending))return
    pending=undefined
    const fresh=removedPiece(snapshot,view)
    if(fresh)recent.add(fresh)
    const ids=new Set(view.items.map(item=>item.id))
    for(const id of recent)if(!ids.has(id))recent.delete(id)
    unmark(true)
    targets=live
    refreshStrip()
    for(const link of live.matches.values()){
      const row=link.parentElement!
      if(row.hasAttribute('data-swn-listed') || row.hasAttribute('data-swn-source'))continue
      row.dataset.swnSource=''
      marked.add(row)
      row.dataset.swnListed=''
    }
    if(!area.list.hasAttribute('data-swn-aux'))area.list.dataset.swnAux=''
    const icons=rowIcons(live.matches)
    update({...view,capacity:live.capacity,recent:new Set(recent),
      available:new Set(live.matches.keys()),icons,fromTop,parts:new Set(live.groups.keys()),
      takeOff:live.matches.has(0),pending:false,notice})
    if(!pane.isConnected || pane.nextElementSibling!==area.list)area.list.before(pane)
    if(!app){
      tools.insertBefore(more,tools.lastElementChild)
      app=mountShelf(pane,snapshot!,{activate,tint,original:raw})
    }
  }
  // Thalia replaces category links and rows, then resolves image sources
  // in another mutation delivery. Read the settled list once before paint.
  // Direct actions still revalidate their original native target in activate.
  let frame:number|undefined
  function cancel(){
    if(frame!==undefined)cancelAnimationFrame(frame)
    frame=undefined
  }
  const changes=new MutationObserver(records=>{
    if(frame!==undefined)return
    if(!records.some(r=>area.parts.contains(r.target)))return sync()
    frame=requestAnimationFrame(()=>{
      frame=undefined
      sync()
    })
  })
  // Flush a completed tab click during bubbling. The frame above covers
  // stopped propagation, Enter without click, and updates outside events.
  // Sample while the previous list is still laid out. A stopped click or
  // a later redraw must take the full anchor path, never reuse this hint.
  const atTop=new WeakSet<Event>()
  function before(e:Event){
    if(!original && pane.querySelector('.swn-rack')?.scrollTop===0)atTop.add(e)
  }
  function settled(e:Event){if(frame!==undefined)sync('',atTop.has(e))}
  function watch(){
    cancel()
    changes.disconnect()
    for(const group of [area.list,area.parts])changes.observe(group,{
      subtree:true,childList:true,characterData:true,attributes:true,
      attributeFilter:['class','id','src','disabled','hidden','aria-hidden','aria-disabled','inert','href','contenteditable',
        'data-passage','data-sf-owner','data-sw-owner']
    })
    sync()
  }
  more.ontoggle=()=>{
    if(stopped || !more.isConnected || more.open===original)return
    if(more.open)return raw()
    // Never reset a native choice or hide an active destructive action.
    const choice=area.list.querySelector<HTMLInputElement>(':scope > label > input[name=radiobutton-wardrobeoption]:checked')
    if(choice && !choice.disabled && clean(choice.parentElement!.textContent)!=='穿上'){
      more.open=true
      summary.textContent='请先选回「穿上」'
      choice.focus({preventScroll:true})
      area.list.scrollTop=0
      return
    }
    original=false
    label()
    sync()
    if(more.isConnected)summary.focus({preventScroll:true})
  }
  function changed(e:Event){
    if(!(e.target instanceof Node) || !area.list.contains(e.target))return
    if(original)label()
    sync()
  }
  area.body.addEventListener('change',changed)
  area.parts.addEventListener('click',before,true)
  area.body.addEventListener('click',settled)
  watch()
  return {watch,dispose(){
    stopped=true
    cancel()
    changes.disconnect()
    area.body.removeEventListener('change',changed)
    area.parts.removeEventListener('click',before,true)
    area.body.removeEventListener('click',settled)
    hide()
    delete area.parts.dataset.swnDividers
    recent.clear()
    more.ontoggle=null
    more.remove()
  }}
}
