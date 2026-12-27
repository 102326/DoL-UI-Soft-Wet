// Per visit only. No item references, input replay or writes to shopPage.
type Browse={list:HTMLElement;pages:HTMLElement;categories:HTMLElement;input:HTMLInputElement}
const foreign='[data-sw-owner],[data-sf-owner],[contenteditable],[inert],[aria-disabled=true]'
const tabSelector='.category-group > .category-tab.div-link'
const native='a.link-internal.macro-link[role=link][tabindex="0"]:not([data-passage],[href],[onclick])'

function category(tab:Element|null){
  if(!tab || tab.closest(foreign) || tab.childElementCount!==2 || !tab.lastElementChild?.matches(native))return
  const icon=tab.querySelector(':scope > img.icon')?.getAttribute('src')
  return icon?.match(/^img\/ui\/clothes\/categories\/([a-z-]{1,24})\.png$/)?.[1]
}
export function shopCategory(v:Pick<Browse,'categories'>){
  const tabs=v.categories.querySelectorAll(':scope > '+tabSelector+'.active')
  if(tabs.length===1)return category(tabs[0]!)
}
function page(v:Browse){
  const shown=v.pages.querySelectorAll<HTMLElement>(':scope > .clothing-shop-page:not(.hidden,[hidden])')
  const n=shown[0]
  const index=n?.className.match(/(?:^|\s)page-(\d+)(?:$|\s)/)?.[1]
  const size=v.list.querySelector<HTMLSelectElement>(':scope > .optionsBar #listbox-shopitemsperpage')?.value
  if(!n || shown.length!==1 || !size || index===undefined || v.input.value || n.closest(foreign))return
  return {n,size,index:Number(index)}
}
export function shopIdentity(row:Element){
  const link=row.querySelector(':scope > .clothing-body > .clothing-name > '+native)
  if(!link || link.childElementCount || row.closest(foreign) || row.querySelector(foreign) ||
    row.querySelectorAll('a,button,input,select,textarea,summary,[tabindex],[role=button],[onclick]').length!==1)return
  const title=link.textContent.trim().replace(/^\((?:(?:Shift|Ctrl|Alt) \+ )?\d\)\s+/,'')
  const icon=row.querySelector(':scope > .clothing-icon img.icon')
  const src=icon?.getAttribute('ml-src')??icon?.getAttribute('src')
  if(title && title.length<160 && src?.startsWith('img/') && src.length<200)return title+'\n'+src
}
const rows=(n:HTMLElement)=>[...n.querySelectorAll<HTMLElement>(
  ':scope > .clothing-item.div-link:not(.hidden,[hidden],[data-swn-excluded])')]
function position(v:Browse){
  const at=page(v)
  if(!at)return
  const list=rows(at.n)
  const row=list.find(el=>{
    const box=el.getBoundingClientRect()
    return box.height>0 && box.top>=0 && box.bottom<=innerHeight
  })
  const id=row && shopIdentity(row)
  if(!id || list.filter(el=>shopIdentity(el)===id).length!==1)return
  return {id,index:at.index,size:at.size,top:row.getBoundingClientRect().top,scrolled:scrollY>0}
}

export type ShopReturn={index:number;valid:()=>boolean;reveal:()=>void}
export function shopTrail(){
  const spots=new Map<string,{filter:string;point:ReturnType<typeof position>}>()
  let destination:string|undefined,active:string|undefined
  let revisit:ReturnType<typeof position>
  function capture(v:Browse,target:Element,filter:string){
    const next=target.closest(tabSelector)
    if(!next || !v.categories.contains(next) || !v.list.hasAttribute('data-swn-catalog'))return false
    const from=shopCategory(v),to=category(next)
    if(!from || !to || from===to)return false
    spots.set(from,{filter,point:position(v)})
    destination=to
    return true
  }
  function enter(v:Browse){
    const current=shopCategory(v)
    if(current===active && !destination)return
    active=current
    const saved=current && destination===current?spots.get(current):undefined
    destination=undefined
    revisit=saved?.point
    return saved?.filter??''
  }
  function restore(v:Browse):ShopReturn|undefined{
    const point=revisit
    revisit=undefined
    if(!point)return
    const at=page(v)
    if(!at || at.size!==point.size || v.list.dataset.swnShop!=='browse')return
    const {index,id,scrolled,top}=point
    const category=shopCategory(v)
    if(!category)return
    function locate(){
      const candidates=v.pages.querySelectorAll<HTMLElement>(':scope > .clothing-shop-page.page-'+index)
      // The game's pager selects the nth div. A late page from a previous
      // category can have the right class at the wrong physical position.
      if(candidates.length!==1 || !candidates[0]!.matches('div:nth-of-type('+(index+1)+')'))return
      const matches=rows(candidates[0]!).filter(row=>shopIdentity(row)===id)
      if(matches.length===1)return matches[0]
    }
    function reveal(){
      if(!scrolled || document.activeElement!==document.body || document.querySelector(':modal,#ui-overlay.open') ||
         shopCategory(v)!==category || page(v)?.index!==index || !v.pages.isConnected)return
      const box=locate()?.getBoundingClientRect()
      if(!box?.height || top+box.height>innerHeight)return
      if(Math.abs(box.top-top)>1)window.scrollBy({top:box.top-top,behavior:'instant'})
    }
    if(at.index===index){reveal();return}
    const valid=()=>{
      const here=page(v)
      return here?.n===at.n && here.size===point.size && shopCategory(v)===category && !!locate()
    }
    return {index,valid,reveal}
  }
  return {capture,enter,restore,cancel(){destination=undefined},clear(){spots.clear();active=destination=revisit=undefined}}
}
