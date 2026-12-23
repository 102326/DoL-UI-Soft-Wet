import type {ShopType} from './preferences'

const keys=['female','neutral','male'] as const
const labels=['女性','男女通用','男性']
const targets={
  feminine:[true,true,false],female:[true,false,false],masculine:[false,true,true],all:[true,true,true]
} as const
const unavailable='[data-sw-owner],[data-sf-owner],[hidden],[inert],[aria-hidden=true],[aria-disabled=true],.hidden'
function visible(node:HTMLElement){
  return node.isConnected && !node.closest(unavailable) && !node.matches(':disabled') && !!node.getClientRects().length &&
    getComputedStyle(node).visibility==='visible' && getComputedStyle(node).pointerEvents!=='none'
}
function action(root:HTMLElement,selector:string,title:string){
  const links=root.querySelectorAll<HTMLAnchorElement>(selector+' > a.link-internal.macro-link[role=link][tabindex="0"]:not([data-passage])')
  const link=links[0],box=link?.parentElement
  // The native wrapper takes taps. Its own unnumbered SugarCube link
  // receives the action and intentionally has pointer-events:none.
  if(links.length===1 && link && !link.childElementCount && link.textContent.trim()===title &&
    !link.closest(unavailable) && box && visible(box) && box.querySelectorAll('a,button,input,select').length===1)
    return link
}
function nativeTypes(){
  const state=Reflect.get(window,'SugarCube')?.State
  const flags=state?.variables?.shopClothingFilter?.gender
  if(state?.passage!=='Clothing Shop' || !flags || !keys.every(k=>typeof flags[k]==='boolean'))return
  return keys.map(key=>flags[key] as boolean)
}

// Thalia binds the outer div-link asynchronously. Applying before its
// first binding lets two native installers bind the next list. Wait for
// this original control only. Cancel on replacement, user input or exit.
export function applyShopType(list:HTMLElement,type:ShopType,life:AbortSignal){
  const $=Reflect.get(window,'jQuery')
  if(type==='game' || life.aborted || !$?._data)return
  const box=list.querySelector<HTMLElement>(':scope > .filters-button.div-link.no-numberify')
  const input=list.querySelector<HTMLInputElement>('#textbox--shopnamefiltertextbox')
  if(!box || !input || input.value)return
  const actions=new AbortController()
  let frame=0,remaining=32
  function stop(){
    actions.abort()
    cancelAnimationFrame(frame)
    life.removeEventListener('abort',stop)
  }
  function ready(){
    if(life.aborted || !list.isConnected || !list.matches('[data-swn-shop=browse]') ||
      box!.parentElement!==list || !list.contains(input) || input!.value ||
      document.visibilityState==='hidden')return stop()
    const count=$._data(box,'events')?.click?.length??0
    if(!count && --remaining>0){
      frame=requestAnimationFrame(ready)
      return
    }
    stop()
    if(count===1)apply(list,type)
  }
  life.addEventListener('abort',stop,{once:true})
  for(const ev of ['pointerdown','keydown','input','change'])
    document.addEventListener(ev,stop,{signal:actions.signal,capture:true})
  frame=requestAnimationFrame(ready)
}

function apply(list:HTMLElement,type:ShopType){
  if(type==='game' || !Object.hasOwn(targets,type) || !visible(list) || document.querySelector(':modal,#ui-overlay.open'))return
  const wanted=targets[type],before=nativeTypes()
  if(!before || before.every((v,i)=>v===wanted[i]))return
  const panels=list.querySelectorAll<HTMLElement>(':scope > #filters.no-click-overlay.hidden')
  const panel=panels[0]
  const open=action(list,':scope > .filters-button.div-link.no-numberify','')
  if(!panel || panels.length!==1 || panel.childElementCount || !open ||
     list.querySelector(':scope > :is(#shop-options,#shop-legend):not(.hidden)'))return
  open.click()
  const groups=panel.querySelectorAll<HTMLElement>(':scope > .filters-div > .filters > #filter-gender.filter-block')
  const group=groups[0]
  const apply=()=>action(panel,':scope > .filters-div > #filter-buttons.filter-buttons-div > .button-apply.div-link','应用并关闭')
  const button=apply()
  if(!button || !group || groups.length!==1 || group.querySelectorAll('input,select,button,a').length!==3)return
  const boxes=keys.map(key=>group.querySelector<HTMLInputElement>(
    ':scope > label > input.macro-checkbox[type=checkbox]#checkbox-shopclothingfiltergender'+key))
  if(!boxes.every((n,i)=>n && n.checked===before[i] && n.parentElement!.textContent.trim()===labels[i] && visible(n)))return
  const expected=[...before]
  function matches(){
    return panel!.parentElement===list && apply()===button && nativeTypes()?.every((v,i)=>v===expected[i]) &&
      boxes.every((n,i)=>n && group!.contains(n) && n.checked===expected[i] && visible(n))
  }
  // Enable requested types first. Never transiently deselect the last type.
  for(const value of [true,false])for(const [i,box] of boxes.entries()){
    if(wanted[i]!==value || expected[i]===value)continue
    if(!matches())return
    box!.click()
    expected[i]=value
  }
  if(matches())button.click()
}
