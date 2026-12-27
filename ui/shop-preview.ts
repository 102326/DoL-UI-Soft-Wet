// Native selection and Back both finish with a full catalogue repaint. Scope
// the shortcut to their synchronous presentation step. No change to the
// item's own selection, colour, try-on, payment or inventory handlers.
type Callback=(this:unknown,...args:unknown[])=>unknown
type Slot={handler:Callback;namespace?:string;selector?:string}
type Widget={handler:Callback;isWidget?:boolean}
type Game={
  State:{passage:string;variables:{clothingShopSlot:string;clothes_choice?:number;shopDefaults?:{alwaysBackToShopButton:boolean}};
    temporary:{shopLocation:string;outfits:boolean}}
  Macro:{get:(name:string)=>Widget|undefined}
  Wikifier:new (output:Node,text:string)=>unknown
}
interface ShopWindow extends Window {
  modUtils?:{getPassageData?:(name:string)=>{content?:string}|undefined}
  SugarCube?:Game
  linkifyDivs?:(where:string)=>void
  jQuery?:{
    (n:HTMLElement):{empty():unknown;on:(event:string,fn:Callback)=>void}
    _data?:(n:HTMLElement,key:string)=>{click?:Slot[]}|undefined
  }
}
type View={list:HTMLElement;detail:HTMLElement;back:HTMLAnchorElement;pages:HTMLElement}
const source=(fn:Callback)=>Function.prototype.toString.call(fn).replaceAll('\r','')
const foreign='[data-sf-owner],[data-sw-owner],[contenteditable],[aria-disabled=true]'
const anchor='a.link-internal.macro-link[role=link]:not([data-passage],[onclick],[href])'
const tools='a,button,select,input,[tabindex],[onclick],[role=button],textarea,summary'
// Native numberify runs later. Bridge only the already visible shortcut
// until the game writes the new label. Never change link text or handlers.
function bridgeNumber(previous:HTMLAnchorElement,next:HTMLAnchorElement,signal:AbortSignal){
  const prefix=previous.dataset.swnNumber ?? previous.textContent?.match(/^\(\d\)\s+/)?.[0]
  if(!prefix || !next.textContent || next.childElementCount || /^\(/.test(next.textContent))return
  next.dataset.swnNumber=prefix
  const observer=new MutationObserver(clear)
  const timer=setTimeout(clear,600)
  function clear(){
    observer.disconnect()
    clearTimeout(timer)
    signal.removeEventListener('abort',clear)
    delete next.dataset.swnNumber
  }
  observer.observe(next,{childList:true,characterData:true,subtree:true})
  signal.addEventListener('abort',clear,{once:true})
}

async function digest(text:string){
  const hash=await crypto.subtle.digest('SHA-256',new TextEncoder().encode(text))
  return Array.from(new Uint8Array(hash),v=>v.toString(16).padStart(2,'0')).join('')
}

// Check the small render-only widget, not the version of the game or its
// translations. A different macro or another mod's click binding opts out.
async function signatures(win:ShopWindow,link:HTMLElement){
  const body=win.modUtils?.getPassageData?.('Clothing Shop v2 Widgets')?.content
  const template=body?.match(/<<widget\s+"updateclotheslist">>(.*?)<<\/widget>>/s)?.[1]
  const get=(node:HTMLElement)=>win.jQuery?._data?.(node,'events')?.click
  const row=link.closest<HTMLElement>('.clothing-item')
  const click=row && get(row)?.[0]
  const actions=get(link)
  const select=actions?.[0],stop=actions?.[1]
  if(!template || !click || !select || !stop)return
  const keys=[source(click.handler),source(select.handler),source(stop.handler)]
  const hashes=await Promise.all([template.replace(/\s+/g,' '),...keys].map(digest))
  if(hashes[0]==='400fdedfbf78d62f4f7864c6d2dcb1fcf2a3fef8e8c1d2bf3f49b888628bc6bc' &&
     hashes[1]==='4dcb4e394645f82e8c9b01383ef49be50a10301b5e9cde1e2dc1b7345c70b68a' &&
     hashes[2]==='4d8b4929437bcf44044723764c0c4087c7a6a6c984813dd08a39a16126ebb39e' &&
     hashes[3]==='521fe4c5f8f87b1844357ad916825630db1520f7b136c343a433eb9993929f3c')
    return {row:keys[0],select:keys[1],stop:keys[2]}
}

export function shopPreview(root:HTMLElement,signal:AbortSignal){
  const win:ShopWindow=window
  const $=win.jQuery,game=win.SugarCube,linkify=win.linkifyDivs
  if(!$?._data || !game?.Wikifier || !game.Macro?.get || !linkify || !win.crypto?.subtle)return
  const {Wikifier,Macro}=game
  const widget=Macro.get('updateclotheslist')
  const detailWidget=Macro.get('shopDetailsv2'),exitWidget=Macro.get('exitclothingshop')
  if(!widget?.isWidget || !Object.getOwnPropertyDescriptor(widget,'handler')?.writable ||
     !Macro.get('numberify') || !['exitclothingshop','shopDetailsv2','clothingShopv2'].every(name=>{
       const entry=Macro.get(name)
       return entry?.isWidget && source(widget.handler)===source(entry.handler)
     }))return
  const render=widget.handler
  const detailRender=detailWidget?.handler,exitRender=exitWidget?.handler
  let known:Awaited<ReturnType<typeof signatures>>
  let ready=0,release:(()=>void)|undefined
  const handlers=(n:HTMLElement)=>$._data?.(n,'events')?.click
  function prepare(pages:HTMLElement){
    if(known)return
    clearTimeout(ready)
    // The stock widget attaches div-link on ready, after insertion.
    ready=window.setTimeout(()=>{
      ready=0
      const first=pages.querySelector<HTMLElement>('.clothing-name > '+anchor)
      if(!first || signal.aborted || !root.contains(first))return
      void signatures(win,first).then(value=>{
        if(!signal.aborted && root.contains(first))known=value
      }).catch(()=>{})
    },0)
  }
  signal.addEventListener('abort',()=>{clearTimeout(ready);release?.()},{once:true})

  const arm=(event:Event,v:View,row:HTMLElement,back:boolean)=>{
    release?.()
    const bindings=known
    if(!bindings || signal.aborted || !root.isConnected || !v.list.contains(row) ||
       win.SugarCube!==game || win.linkifyDivs!==linkify || game.State.passage!=='Clothing Shop' ||
       game.Wikifier!==Wikifier || win.jQuery!==$ ||
       Macro.get('updateclotheslist')!==widget || widget.handler!==render ||
       !Object.getOwnPropertyDescriptor(widget,'handler')?.writable ||
       Macro.get('shopDetailsv2')!==detailWidget || detailWidget?.handler!==detailRender ||
       Macro.get('exitclothingshop')!==exitWidget || exitWidget?.handler!==exitRender ||
       row.closest(foreign+',.hidden,[hidden],[inert]') || v.list.querySelector(foreign+',.error'))return
    const link=back?v.back:row.querySelector<HTMLElement>(':scope > .clothing-body > .clothing-name > '+anchor)
    const box=v.back.parentElement
    if(!link || !box || !box.matches('.button-back-to-shop.div-link') ||
       row.querySelectorAll(tools).length!==1 || link.childElementCount || !link.matches(anchor) ||
       (!back && (!v.pages.contains(row) || !row.parentElement?.matches('.clothing-shop-page:not(.hidden)'))))return
    const state=game.State,vars=state.variables,temp=state.temporary
    const slot=vars.clothingShopSlot
    if(vars.shopDefaults?.alwaysBackToShopButton!==false || !slot || slot==='all' ||
       temp.shopLocation!=='clothing' || (back && !vars.clothes_choice))return
    // SugarCube restores the previous temporary flag outside a captured
    // outfit link. Compare the *requested* category with the live tab.
    const outfitSlot=slot==='upper' || slot==='under_upper'
    const tabs=v.list.querySelectorAll(':scope > #shopCategories .category-tab.active')
    const tab=tabs[0],icon=tab?.querySelector(':scope > img.icon')?.getAttribute('src')
    const path='img/ui/clothes/categories/'+(slot==='under_upper'?'under-':'')
    const outfit=icon===path+'outfit.png'
    if(!tab || tabs.length!==1 || (outfitSlot && !outfit && icon!==path+'upper.png'))return
    const slots=handlers(link),click=slots?.[0],outer=handlers(row)
    const backSlots=handlers(v.back)
    const stop=backSlots?.[1]?.handler
    if(!slots || !click || click.namespace!=='aria-clickable.macros' || click.selector || source(click.handler)!==bindings.select ||
       !Object.getOwnPropertyDescriptor(click,'handler')?.writable || !stop || backSlots?.length!==2 ||
       source(stop)!==bindings.stop || slots.length<2 || slots.length>3 ||
       slots.slice(1).some(h=>h.namespace || h.selector || source(h.handler)!==bindings.stop) ||
       !outer?.length || outer.length>2 || outer.some(h=>h.namespace || h.selector || source(h.handler)!==bindings.row))return
    const old=click.handler
    const y=window.scrollY
    let done=false
    const partial=function(this:unknown,...args:unknown[]){
      // Return the shared renderer before invoking any other macro.
      widget.handler=render
      const request=this as {name?:string;args?:unknown[]}
      const values=request?.args
      const expected=back?values?.length===0 && !vars.clothes_choice:
        values?.length===3 && values[0]==='clothing' && values[1]===slot && values[2]===temp.outfits &&
        Number.isInteger(vars.clothes_choice) && !!vars.clothes_choice
      if(request?.name!=='updateclotheslist' || !expected || signal.aborted || state.temporary!==temp || state.variables!==vars ||
         temp.shopLocation!=='clothing' || vars.clothingShopSlot!==slot || !tab.matches('.active') ||
         !v.list.contains(tab) || (outfitSlot && outfit!==temp.outfits) ||
         !root.contains(row) || !root.contains(v.back) || !v.list.contains(v.detail))
        return render.apply(this,args)
      const result=document.createDocumentFragment()
      try{
        new Wikifier(result,'<<exitclothingshop>><<shopDetailsv2>>')
      }catch{return render.apply(this,args)}
      const head=result.querySelector('.button-back-to-shop')
      const next=head?.querySelector<HTMLAnchorElement>(':scope > '+anchor+':only-child')
      if(!head || !next || result.querySelector('.error') || !!result.querySelector('.try-buttons')===back ||
         signal.aborted || !root.contains(v.list) || !v.list.contains(v.detail) ||
         !v.list.contains(v.back) || v.back.parentElement!==box)return render.apply(this,args)
      head.remove()
      // Keep the existing hit area and its original delegated click. Give
      // the new native link its usual stop-propagation handler exactly once.
      $(next).on('click',stop)
      bridgeNumber(v.back,next,signal)
      $(box).empty()
      box.append(next)
      $(v.detail).empty()
      v.detail.append(result)
      v.detail.scrollTop=0
      linkify('#clothes-list > .clothing-details')
      new Wikifier(document.createDocumentFragment(),'<<numberify "#clothingShop-div">>')
      done=true
      if(window.scrollY!==y)window.scrollTo({top:y,behavior:'instant'})
    }
    const select=function(this:unknown,...args:unknown[]){
      if(!event.eventPhase || signal.aborted || widget.handler!==render)return old.apply(this,args)
      // Some native pages bind linkifyDivs twice. A retained row can
      // receive both forwards of the same event. Never suppress a new tap.
      if(done)return
      widget.handler=partial
      try{return old.apply(this,args)}
      finally{if(widget.handler===partial)widget.handler=render}
    }
    click.handler=select
    const ticket=requestAnimationFrame(clear)
    function clear(){
      cancelAnimationFrame(ticket)
      if(click!.handler===select)click!.handler=old
      release=undefined
    }
    release=clear
  }
  return {prepare,arm}
}
