import {meter} from './shop-tools'
import type {ShopReturn} from './shop-trail'

const categoryNames:Readonly<Record<string,string>>={
  all:'全部',outfit:'套装',upper:'上装',lower:'下装','under-outfit':'内衣套装',
  'under-upper':'内衣上装','under-lower':'内衣下装',head:'头饰',face:'面饰',neck:'颈饰',
  handheld:'手持物品',hand:'手饰',legs:'袜子',feet:'鞋类'
}
const owned='[data-sf-owner],[data-sw-owner],[contenteditable]'
const active='.clothing-shop-page:not(.hidden,[hidden]) > .clothing-item.div-link:not([data-swn-excluded])'
const stats=[['integrity','耐久'],['reveal','暴露'],['warmth','保暖']] as const
const title=(n:Element|null)=>n?.textContent.trim().replace(/^\((?:(?:Shift|Ctrl|Alt) \+ )?\d\)\s+/,'')??''
type Department={list:HTMLElement;detail:HTMLElement;pages:HTMLElement;categories:HTMLElement}

function caption(node:Element){
  const icon=node.querySelector(':scope > img.icon')?.getAttribute('src')
  const id=icon?.match(/^img\/ui\/clothes\/categories\/([a-z-]+)\.png$/)?.[1]
  return id && Object.hasOwn(categoryNames,id)?categoryNames[id]:undefined
}

// Only the two decorative image layers, with the original tint classes.
// Never copy an interactive row, HTML, tooltip contents or a canvas.
function artwork(item:Element,box:HTMLElement){
  box.replaceChildren()
  for(const origin of item.querySelectorAll<HTMLImageElement>(':scope > .clothing-icon > img.icon,:scope > .clothing-icon > .spanIcon > img.accIcon')){
    const url=origin.currentSrc || origin.src
    if(origin.srcset || (!/^(?:data:image\/(?:png|webp|jpeg|gif);base64,|blob:)/i.test(url) &&
       !/^img\/(?:clothes|clothing|misc\/icon)\/[^?#]+\.png$/i.test(origin.getAttribute('src')??'')))continue
    const image=document.createElement('img')
    image.src=url
    image.alt=''
    for(const name of origin.classList)if(/^icon-[a-z0-9_-]+$/i.test(name))image.classList.add(name)
    box.append(image)
  }
}

function fitting(){
  const panel=document.createElement('aside')
  panel.dataset.swnFitting=''
  const heading=document.createElement('div')
  heading.textContent='款式预览'
  const art=document.createElement('figure')
  const name=document.createElement('strong'),price=document.createElement('span')
  const attributes=document.createElement('dl'),help=document.createElement('p')
  panel.append(heading,art,name,price,attributes,help)
  let chosen:Element|undefined
  function show(row?:Element){
    if(row===chosen && help.textContent && (!row || art.childElementCount))return
    chosen=row
    const body=row?.querySelector(':scope > .clothing-body')
    name.textContent=title(body?.querySelector('.clothing-name a')??null)
    price.textContent=title(body?.querySelector('.clothing-price')??null)
    attributes.replaceChildren()
    art.replaceChildren()
    if(row && body){
      artwork(row,art)
      for(const [key,description] of stats){
        const n=meter(body,key)
        if(n===undefined)continue
        const group=document.createElement('div')
        const term=document.createElement('dt'),value=document.createElement('dd')
        term.textContent=description
        value.textContent=String(n)
        group.append(term,value)
        attributes.append(group)
      }
    }
    help.textContent=row?'选择左侧商品，查看配色和试穿选项。':'本页没有可预览的商品'
  }
  return {panel,show,reset(){chosen=undefined;panel.remove()}}
}

export function shopDisplay(root:HTMLElement,original:()=>void,signal:AbortSignal){
  const header=document.createElement('header')
  header.dataset.swnStoreTitle=''
  const name=document.createElement('strong'),location=document.createElement('span')
  const budget=document.createElement('span'),exit=document.createElement('button')
  name.textContent='服装店'
  exit.type='button'
  exit.textContent='原始布局'
  exit.addEventListener('click',original,{signal})
  header.append(name,location,budget)
  const resume=document.createElement('button')
  resume.type='button'
  resume.dataset.swnRevisit=''
  function pageTarget(index:number){
    const strip=current?.list.querySelector(':scope > #shop-pagination > .shop-pages:not(.hidden,[hidden])')
    const item=strip?.children[index]
    const a=item?.querySelector<HTMLAnchorElement>(':scope > a.link-internal.macro-link[role=link][tabindex="0"]:only-child:not([href],[onclick],[data-passage])')
    if(!item?.matches('.page.div-link:not(.active,.disabled)') || !a || a.childElementCount || a.textContent.trim() ||
       a.closest(owned+',[aria-disabled=true],[inert],[hidden],[aria-hidden=true]') || !item.getClientRects().length ||
       getComputedStyle(item).visibility!=='visible' || getComputedStyle(item).pointerEvents==='none')return
    return a
  }
  let pending:ShopReturn|undefined
  function discard(){
    pending=undefined
    resume.onclick=null
    resume.remove()
  }
  function offer(point?:ShopReturn){
    discard()
    if(!point || !current || !header.isConnected)return
    // Thalia inserts the off-screen pages later, sometimes after the first
    // paint. Wait on the existing page observer, never poll or open a page.
    pending=point
    refreshOffer()
  }
  function refreshOffer(){
    const point=pending
    if(!point || !current)return
    if(!point.valid()){
      if(resume.isConnected)discard()
      return
    }
    if(resume.isConnected)return
    const {index}=point
    const link=pageTarget(index),view=current
    if(!link)return
    resume.textContent='回到第 '+(index+1)+' 页'
    header.insertBefore(resume,budget)
    resume.onclick=()=>{
      discard()
      // Explicit tap only. Never guess a page or step through Next repeatedly.
      if(current?.pages!==view.pages || !view.list.isConnected || view.list.dataset.swnShop!=='browse' || !point.valid() ||
         pageTarget(index)!==link || document.querySelector(':modal,#ui-overlay.open'))return
      link.click()
      queueMicrotask(point.reveal)
    }
  }
  const preview=fitting()
  const labels=new Map<HTMLElement,string>()
  let current:Department|undefined
  let intro:HTMLElement|undefined
  function home(off=false){
    if(off){
      if(intro?.parentElement===root)intro.replaceWith(...intro.childNodes)
      intro=undefined
      delete root.dataset.swnStore
      exit.remove()
      return false
    }
    if(!root.querySelector(':scope > #tryonstats-div') ||
       !root.querySelector(':scope > img.icon[src^="img/ui/clothes/categories/"] + a.link-internal.macro-link'))return false
    const text=[...root.childNodes].find(n=>n instanceof Text && n.data.trim())
    if(text && !intro?.isConnected){
      intro=document.createElement('span')
      intro.dataset.swnStoreIntro=''
      root.insertBefore(intro,text)
      intro.append(text)
    }
    root.dataset.swnStore=''
    if(!exit.isConnected)header.append(exit)
    return true
  }

  function cards(){
    const v=current
    if(!v)return
    const rows=v.pages.querySelectorAll<HTMLElement>(active)
    let first:HTMLElement|undefined
    for(const row of rows){
      const body=row.querySelector(':scope > .clothing-body')
      if(!body?.querySelector(':scope > .clothing-name > a.macro-link') || row.querySelector(owned))continue
      first??=row
      for(const [key] of stats){
        const n=meter(body,key)
        const field=body.querySelector<HTMLElement>(':scope > .clothing-'+key)
        if(field && n!==undefined && field.dataset.swnMeter!==String(n))field.dataset.swnMeter=String(n)
      }
    }
    if(!v.detail.querySelector(':scope > .try-buttons'))preview.show(first)
  }
  function revealPage(){
    const active=current?.list.querySelector<HTMLElement>(':scope > #shop-pagination > .shop-pages:not(.hidden,[hidden]) > .page.active')
    const strip=active?.parentElement
    if(!active || !strip || strip.scrollWidth<=strip.clientWidth)return
    const rect=active.getBoundingClientRect(),bounds=strip.getBoundingClientRect()
    if(rect.left<bounds.left || rect.right>bounds.right)
      strip.scrollLeft+=(rect.left+rect.right-bounds.left-bounds.right)/2
  }
  const watch=new MutationObserver(records=>{
    if(pending && records.some(r=>r.target===current?.pages || (r.target instanceof Element &&
       r.target.matches('.clothing-shop-page'))))refreshOffer()
    // Renumbering touches every link. Only a page change or a change
    // to its visible items needs fresh labels.
    if(records.some(({target,type,addedNodes})=>target instanceof Element && (
      type==='attributes'?target.matches('.clothing-shop-page,.clothing-item'):
      target.matches('.clothing-shop-page:not(.hidden,[hidden])') ||
      (target===current?.pages && [...addedNodes].some(n=>n instanceof Element && !n.matches('.hidden,[hidden]')))
    ))){cards();revealPage()
      if(records.some(r=>r.target instanceof Element && r.target.matches('.clothing-shop-page') && r.attributeName==='class'))discard()
    }
  })
  root.addEventListener('load',e=>{
    const image=e.target
    if(image instanceof HTMLImageElement && current?.pages.contains(image) &&
       image.matches('.clothing-icon > img.icon,.clothing-icon .accIcon') &&
       preview.panel.querySelector('figure:empty'))cards()
  },{capture:true,signal})
  function point(e:Event){
    if(!current || !preview.panel.isConnected || !current.list.hasAttribute('data-swn-rack') ||
       current.list.dataset.swnShop!=='browse' || !(e.target instanceof Element))return
    const item=e.target.closest(active)
    if(item && current.pages.contains(item) && !item.querySelector(owned) &&
       item.querySelector('.clothing-name a.macro-link'))preview.show(item)
  }
  root.addEventListener('pointerover',point,{signal})
  root.addEventListener('focusin',point,{signal})
  root.addEventListener('input',discard,{capture:true,signal})
  root.addEventListener('change',discard,{capture:true,signal})
  function clear(){
    discard()
    watch.disconnect()
    preview.reset()
    if(current){
      delete current.list.dataset.swnCatalog
      delete current.list.dataset.swnRack
      delete current.detail.dataset.swnProduct
      for(const el of current.pages.querySelectorAll('[data-swn-meter]'))el.removeAttribute('data-swn-meter')
    }
    for(const [tab,value] of labels)if(tab.getAttribute('title')===value)tab.removeAttribute('title')
    labels.clear()
    current=undefined
  }
  signal.addEventListener('abort',()=>{clear();home(true);header.remove()},{once:true})
  return {resume:offer,sync(v?:Department,selected?:HTMLElement){
    const game=Reflect.get(window,'SugarCube')?.State
    const valid=game?.passage==='Clothing Shop' && v?.list.querySelector(':scope > .optionsBar > .itemsPerPageLabel > select#listbox-shopitemsperpage')
    if(current && (!valid || current.pages!==v?.pages || current.categories!==v.categories))clear()
    if(v || game?.passage!=='Clothing Shop')home(true)
    if(!valid && (v || game?.passage!=='Clothing Shop' || !home())){
      home(true)
      header.remove()
      return
    }
    if(!header.isConnected)root.before(header)
    const amount=game.variables?.money
    const value=Number.isSafeInteger(amount)?'余额  £'+(amount/100).toLocaleString('en-GB',{maximumFractionDigits:2}):''
    if(budget.textContent!==value)budget.textContent=value
    if(!v){location.textContent='';return}
    const tab=v.categories.querySelector('.category-tab.active')
    const section=tab && caption(tab)
    if(location.textContent!==(section??''))location.textContent=section??''
    if(!current){
      v.list.dataset.swnCatalog=''
      current=v
      for(const item of v.categories.querySelectorAll<HTMLElement>('.category-tab.div-link:not([title])')){
        const label=caption(item)
        if(!label || item.closest(owned))continue
        item.title=label
        labels.set(item,label)
      }
      v.list.append(preview.panel)
      watch.observe(v.pages,{subtree:true,childList:true,attributeFilter:['class','hidden','data-swn-excluded']})
      revealPage()
    }
    current=v
    if(selected)discard()
    const product=selected && title(selected.querySelector('.clothing-name a'))
    if(product && v.detail.querySelector(':scope > .try-buttons'))v.detail.dataset.swnProduct=product
    else delete v.detail.dataset.swnProduct
    cards()
  }}
}
