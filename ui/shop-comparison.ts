import {createApp} from 'vue'
import type {StoneFree} from '../sdk/connect'
import {material} from './material'
import {shopArt} from './shop-art'
import {shopCategory,shopIdentity} from './shop-trail'
import {meter} from './shop-tools'
import {partName} from './wardrobe-index'
import type {PreferenceStore} from './preferences'
import ShopCompare from './ShopCompare.vue'
import css from './shop-comparison.css?inline'

type Catalog={list:HTMLElement;pages:HTMLElement;categories:HTMLElement}
type Measures={title:string;warmth?:number;reveal?:number;integrity?:number}
export type Offer=Measures & {price?:string;art:ReturnType<typeof shopArt>}
export type Reference=Measures & {part:string;set:boolean}
const single:Readonly<Record<string,string>>={
  head:'head',face:'face',neck:'neck',hand:'hands',handheld:'handheld',legs:'legs',feet:'feet',
  upper:'upper',lower:'lower','under-upper':'under_upper','under-lower':'under_lower'
}
const clean=(value:unknown)=>typeof value==='string' && value.trim() && value.length<=140?value.trim():undefined
const amount=(value:unknown)=>typeof value==='number' && Number.isFinite(value) && Math.abs(value)<100000?value:undefined

// Worn durability is remaining durability. The price tag tooltip gives
// capacity when new. Keep them labelled and never subtract one from the other.
function reference(slot:string,data:unknown):Reference|undefined{
  if(!data || typeof data!=='object')return
  const item=data as Record<string,unknown>
  const name=clean(item.name)
  if(!name || name==='naked')return
  const title=clean(item.cn_name_cap)??clean(item.cn_name)??clean(item.name_cap)??name
  return {part:partName(slot),title,set:!!(item.outfitPrimary || item.outfitSecondary || item.one_piece===1),
    warmth:amount(item.warmth),reveal:amount(item.reveal),integrity:amount(item.integrity)}
}
function where(v:Catalog){
  if(!v.list.isConnected || !v.list.hasAttribute('data-swn-catalog') || !v.list.contains(v.pages) ||
     !v.list.contains(v.categories))return
  const section=shopCategory(v)
  const state=Reflect.get(window,'SugarCube')?.State
  const outfit=section==='outfit'||section==='under-outfit'
  if(state?.passage!=='Clothing Shop'|| !section || (!outfit && !Object.hasOwn(single,section)))return
  const slot=outfit?(section==='outfit'?'upper':'under_upper'):single[section]!
  const vars=state.variables
  if(vars?.clothingShopSlot!==slot || !Number.isInteger(vars.shopPage) || vars.shopPage<0)return
  const shown=v.pages.querySelectorAll<HTMLElement>(':scope > .clothing-shop-page:not(.hidden,[hidden])')
  const page=shown[0]
  if(!page || shown.length!==1 || !page.classList.contains('page-'+vars.shopPage) ||
     v.pages.querySelectorAll(':scope > .page-'+vars.shopPage).length!==1)return
  return {slot,section,outfit,page}
}
function read(row:HTMLElement){
  const id=shopIdentity(row)
  if(!id || !row.getClientRects().length || getComputedStyle(row).visibility!=='visible' ||
     row.closest('[hidden],[aria-hidden=true],[data-swn-excluded],.hidden,.disabled'))return
  return id
}
function catalogue(page:HTMLElement){
  const items:{row:HTMLElement;id:string}[]=[]
  const seen=new Set<string>(),duplicates=new Set<string>()
  for(const row of page.querySelectorAll<HTMLElement>(':scope > .clothing-item.div-link')){
    const id=read(row)
    if(!id)continue
    if(seen.has(id)){duplicates.add(id);continue}
    seen.add(id)
    items.push({row,id})
  }
  return items.filter(i=>!duplicates.has(i.id))
}
function measures(row:HTMLElement){
  const body=row.querySelector(':scope > .clothing-body')!
  const price=body.querySelector(':scope > .clothing-price')?.textContent.trim()
  return {price:price && /^£\d+(?:\.\d{1,2})?$/.test(price)?price:undefined,
    warmth:amount(meter(body,'warmth')),integrity:amount(meter(body,'integrity')),reveal:amount(meter(body,'reveal'))}
}
function product({row,id}:{row:HTMLElement;id:string}):Offer{
  return {title:id.split('\n')[0]!,art:shopArt(row,true),...measures(row)}
}

export function shopComparison(host:StoneFree,shadow:ShadowRoot,store:PreferenceStore,signal:AbortSignal){
  const button=document.createElement('button')
  button.type='button'
  button.dataset.swnCompare=''
  button.textContent='比一比'
  button.setAttribute('aria-haspopup','dialog')
  let view:Catalog|undefined
  let modal:ReturnType<StoneFree['createDialog']>|undefined
  let app:ReturnType<typeof createApp>|undefined
  let guard:MutationObserver|undefined
  function release(){
    guard?.disconnect()
    guard=undefined
    app?.unmount()
    app=undefined
  }
  function close(){modal?.close()}
  function clear(){
    close()
    view=undefined
    button.remove()
  }
  function open(){
    const v=view,source=v && where(v)
    if(!source || !v || v.list.dataset.swnShop==='sheet' || signal.aborted || !button.isConnected || modal?.panel.open ||
        document.querySelector(':modal,#ui-overlay.open,:popover-open') || shadow.querySelector(':modal'))return
    const {page,slot,section,outfit}=source
    const entries=catalogue(page)
    if(!entries.length){button.disabled=true;return}
    const worn=Reflect.get(window,'SugarCube')?.State?.variables?.worn
    const slots=outfit?[slot,section==='outfit'?'lower':'under_lower']:[slot]
    const references=slots.map(part=>reference(part,worn?.[part])).filter((r):r is Reference=>!!r)
    const products=entries.map(product)
    const selected=entries.findIndex(({row})=>row.hasAttribute('data-swn-chosen'))
    const saved=store.read()
    const materialNow={...material(saved),'--swn-action-size':16*saved.controls/100+'px'}
    modal??=host.createDialog(document,css,'compare-title',close,release,{enterMs:115,exitMs:0,y:5},shadow)
    const {panel}=modal
    panel.className='shop-comparison'
    function current(){
      const live=where(v!)
      if(signal.aborted || !button.isConnected || live?.page!==page || live.section!==section)return false
      const now=catalogue(page)
      return now.length===entries.length && now.every(({row,id},i)=>{
        if(row!==entries[i]!.row || id!==entries[i]!.id)return false
        // Native tooltip markup may refresh on resize. Only the actual
        // price and measurements presented to the player invalidate a card.
        const value=measures(row),shown=products[i]!
        return value.price===shown.price && value.warmth===shown.warmth &&
          value.reveal===shown.reveal && value.integrity===shown.integrity
      })
    }
    function locate(index:number){
      const item=entries[index]
      if(!item || !current())return close()
      close()
      // The host returns focus to the trigger before we move it. A plain
      // dismissal never scrolls, and locating never dispatches an action.
      queueMicrotask(()=>{
        if(panel.open || !current() || document.querySelector(':modal,#ui-overlay.open') ||
           shadow.activeElement || (document.activeElement!==button && document.activeElement!==document.body))return
        const link=item.row.querySelector<HTMLAnchorElement>('.clothing-name > a')
        if(!link)return
        item.row.scrollIntoView({behavior:'instant',block:'center',inline:'nearest'})
        link.focus({preventScroll:true})
      })
    }
    try{
      app=createApp(ShopCompare,{products,references,outfit,selected:Math.max(0,selected),
        section:outfit?(section==='outfit'?'套装':'内衣套装'):partName(slot),
        style:materialNow,onClose:close,onLocate:locate})
      app.mount(panel)
      guard=new MutationObserver(()=>{if(!current())close()})
      guard.observe(page,{subtree:true,childList:true,characterData:true,attributeFilter:[
        'class','hidden','data-swn-excluded','aria-hidden','aria-disabled','data-sw-owner','data-sf-owner','inert','tooltip',
        'contenteditable','tabindex','onclick','href','role','data-passage','src','ml-src'
      ]})
      guard.observe(v.pages,{childList:true})
      modal.show(button)
    }catch(error){
      release()
      modal.dispose()
      modal=undefined
      throw error
    }
  }
  button.addEventListener('click',open,{signal})
  signal.addEventListener('abort',()=>{
    modal?.dispose()
    modal=undefined
    clear()
  },{once:true})
  return {clear,engaged:()=>!!modal?.panel.open,sync(v:Catalog,header:HTMLElement,first?:HTMLElement){
    const here=where(v)
    if(!here)return clear()
    view=v
    button.disabled=!first || (!shopIdentity(first) && !catalogue(here.page).length)
    if(button.parentElement!==header)header.append(button)
  }}
}
