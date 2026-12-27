// A read-only filter on the page the game chose. No catalogue writes, macro
// evaluation or reordering. Unknown controls and rows stay in place.
const blocked='[data-sw-owner],[data-sf-owner],[inert],[hidden],[aria-hidden=true]'
export function meter(body:Element,key:string){
  const value=body.querySelector(':scope > .clothing-'+key)?.getAttribute('tooltip')
  const number=value?.match(/<i(?: class="[^"]*")?>(\d+)<\/i>\s*$/)?.[1]
  return number===undefined?undefined:Number(number)
}
function show(row:HTMLElement,filter:string,money:unknown){
  if(!filter || row.closest(blocked) || row.querySelector(blocked) ||
    row.querySelectorAll('a,button,input,summary,select,textarea,[tabindex],[role=button],[onclick]').length!==1)return true
  const body=row.querySelector(':scope > .clothing-body')
  if(!body?.querySelector(':scope > .clothing-name > a.link-internal.macro-link[role=link]'))return true
  if(filter==='price'){
    const match=body.querySelector(':scope > .clothing-price')?.textContent.trim().match(/^£(\d+)(?:\.(\d{1,2}))?$/)
    if(!match || typeof money!=='number' || !Number.isSafeInteger(money))return true
    return Number(match[1])*100+Number((match[2]??'').padEnd(2,'0'))<=money
  }
  const n=meter(body,filter)
  return n===undefined || (filter==='reveal'?n<=1:filter==='integrity'?n>=100:n>0)
}

export function shopTools(restore:()=>void,changed:()=>void){
  let pages:HTMLElement|undefined,selected:HTMLElement|undefined
  const removed=new Set<HTMLElement>()
  const bar=document.createElement('span')
  bar.dataset.swnShopTools=''
  const pick=document.createElement('select')
  pick.setAttribute('aria-label','本页筛选')
  for(const [key,title] of Object.entries({'':'本页全部',price:'预算内',warmth:'有保暖',reveal:'暴露度 ≤ 1',integrity:'耐久 ≥ 100'})){
    pick.add(new Option(title,key))
  }
  const label=document.createElement('span')
  label.setAttribute('role','status')
  const original=document.createElement('button')
  original.type='button'
  original.textContent='原始布局'
  original.onclick=restore
  bar.append(pick,label,original)
  function clear(){
    for(const row of removed)delete row.dataset.swnExcluded
    removed.clear()
  }
  function update(){
    clear()
    label.textContent=''
    if(!pages || !pages.isConnected || !pick.value)return
    const page=pages.querySelectorAll<HTMLElement>(':scope > .clothing-shop-page:not(.hidden,[hidden])')
    if(page.length!==1 || page[0]!.closest(blocked))return
    const rows=page[0]!.querySelectorAll<HTMLElement>(':scope > .clothing-item.div-link')
    const state=Reflect.get(window,'SugarCube')?.State
    const money=state?.passage==='Clothing Shop'?state.variables?.money:undefined
    for(const row of rows){
      if(row===selected || show(row,pick.value,money))continue
      row.dataset.swnExcluded=''
      removed.add(row)
    }
    label.textContent=rows.length===removed.size?'本页无匹配':(rows.length-removed.size)+' / '+rows.length
  }
  pick.onchange=()=>{update();changed()}
  const watch=new MutationObserver(()=>{update();changed()})
  function detach(){
    watch.disconnect()
    pages=selected=undefined
    bar.remove()
    original.remove()
    clear()
  }
  return {
    get filter(){return pick.value},
    sync(next?:{list:HTMLElement;pages:HTMLElement;input:HTMLElement},keep?:HTMLElement,filter?:string){
      if(filter!==undefined)pick.value=filter
      if(next && pages===next.pages && bar.parentElement===next.input.closest('.optionsBar')){
        if(selected!==keep || filter!==undefined){
          selected=keep
          update()
        }
        return
      }
      detach()
      if(!next){pick.value='';return}
      const slot=next.input.closest<HTMLElement>('.optionsBar')
      if(!slot || slot.parentElement!==next.list || slot.closest(blocked) || slot.querySelector('[data-swn-shop-tools]'))return
      // Smaller native stores need not have price or meter data. Preserve
      // the spacing and hit areas there, with the exit beside pagination.
      if(!slot.querySelector(':scope > .itemsPerPageLabel > select#listbox-shopitemsperpage')){
        original.dataset.swnShopRestore=''
        next.list.querySelector(':scope > #shop-pagination')?.append(original)
        return
      }
      delete original.dataset.swnShopRestore
      bar.append(original)
      pages=next.pages
      selected=keep
      slot.append(bar)
      update()
      watch.observe(pages,{subtree:true,childList:true,attributes:true,
        attributeFilter:['hidden','class','data-sf-owner','data-sw-owner','aria-hidden','inert']})
    },
    dispose(){detach();pick.onchange=original.onclick=null}
  }
}
