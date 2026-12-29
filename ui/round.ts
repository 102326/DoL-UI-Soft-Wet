import {nativeTurn,roundPlan,roundText} from './round-plan'
import {additionalChoice,choiceText,listField,type RoundField} from './round-controls'
import {passageBody} from './reading'
import {currentPassage} from './passage'
import type {Region} from '../sdk/connect'
import type {PreferenceStore} from './preferences'
import {foldedRailEdge,gripWidth} from './placement'
import {resizeOnFrame} from './resize'

// Preserve the original single-group path. Other turns additionally need
// the current native combat state, passage id, group and exact Next link.
const route='Possessed Fight'
const foreign='[data-sf-owner],[data-sw-owner],dialog,[popover],#customOverlayContainer,[contenteditable]'
const unavailable='[hidden],.hidden,[aria-hidden=true]'
const radioId='[id^="radiobutton-leftaction-"]'
const choiceId=radioId+',#listbox-leftaction'
const source=choiceId+',#listContainer,#next,div[id^="passage-"],[data-swn-round-jump],[data-swn-round-plan]'
type Choice={input:RoundField;label:HTMLElement}

function recognize(page:HTMLElement){
  const body=passageBody(page)
  if(!body)return
  // Other panels can contain action previews or a second Next link.
  // Never borrow either half of a group from a neighbouring section.
  if(body!==page && (!body.previousElementSibling || !body.nextElementSibling) &&
     [...page.querySelectorAll(choiceId+',#next')].some(el=>!body.contains(el)))return
  const ends=body.querySelectorAll<HTMLElement>('#next')
  const end=ends[0]
  if(ends.length!==1 || !end || end.closest(foreign))return
  const links=end.querySelectorAll<HTMLAnchorElement>('a[data-passage]')
  const next=links[0]
  if(links.length!==1 || !next || next.closest(foreign) || next.closest(unavailable))return
  const known=next.dataset.passage===route && (!page.dataset.passage || page.dataset.passage===route)
  const turn=nativeTurn(page,next)
  if(!known && !turn)return
  const options:Choice[]=[]
  const ids=new Set<string>()
  const lists=body.querySelectorAll('#listbox-leftaction')
  if(lists.length){
    const node=body.querySelector<HTMLElement>('#listContainer > #leftaction')
    const select=node && listField(node)
    if(!turn || lists.length!==1 || body.querySelector(radioId) || !select || select!==lists[0] ||
       select.closest(foreign+','+unavailable) || !select.parentElement)return
    options.push({input:select,label:select.parentElement})
    return {options,end,next}
  }
  for(const input of body.querySelectorAll(radioId)){
    if(input.closest(foreign))continue
    if(!(input instanceof HTMLInputElement) || input.type!=='radio' || !input.name ||
       !/^radiobutton-leftaction-\d+$/.test(input.id) || ids.has(input.id))return
    const label=input.closest('label')
    if(!label || label.control!==input || end.contains(input) || !body.contains(label))return
    if(label.querySelectorAll('input,button,select,textarea,a').length!==1){
      const extra=label.querySelector('select'),group=label.parentElement
      if(!turn || !group?.matches('#listContainer > #leftaction:is(.radioControl,.columnRadioControl)') ||
         !extra || !additionalChoice(group,'leftaction',extra))return
    }
    const first=options[0]?.input
    if(first && (input.name!==first.name || input.form!==first.form))return
    ids.add(input.id)
    options.push({input,label})
  }
  if(options.length)return {options,end,next}
}
type Round=NonNullable<ReturnType<typeof recognize>>

function selected(view:Round){
  const row=view.options.find(c=>c.input instanceof HTMLSelectElement?c.input.selectedIndex>=0:c.input.checked)
  if(!row || row.input.closest(unavailable) || !row.label.getClientRects().length)return
  return row
}
function usable({input}:Choice){
  return !input.matches(':disabled') && !input.closest('[aria-disabled=true],[inert]') &&
    input.getClientRects().length>0 && getComputedStyle(input).visibility==='visible'
}

// In a dense list there may be no vertical gap for the grip. Only inset
// round controls by the missing part of the edge clearance. Recompute on
// geometry or preference changes, never on scroll or every grip position.
function reserveEdges({passages,rail}:Region,store:PreferenceStore){
  const rule=document.createElement('style')
  rule.dataset.swnRoundInsets=''
  document.head.append(rule)
  let side:'left'|'right'|undefined
  function fit(){
    const box=passages.getBoundingClientRect()
    // A stable scrollbar gutter can inset fixed content without reducing
    // clientWidth. Measure both edges in the passage's coordinate system.
    const frame=document.documentElement.getBoundingClientRect()
    const railEdge=foldedRailEdge(rail)
    const left=Math.max(0,Math.max(railEdge,side==='left'?frame.left+gripWidth:0)-box.left)
    const right=side==='right'?Math.max(0,box.right-frame.right+gripWidth):0
    const width=Math.max(0,Math.floor(box.width)-Math.ceil(left)-Math.ceil(right))
    const css='#passages[data-sw-next]{--swn-round-left:'+Math.ceil(left)+'px;--swn-round-right:'+Math.ceil(right)+
      'px;--swn-round-width:'+width+'px}'
    if(rule.textContent!==css)rule.textContent=css
  }
  const stop=store.subscribe(['edgeSide','edgeEnabled'],p=>{side=p.edgeEnabled?p.edgeSide:undefined;fit()})
  const size=resizeOnFrame(fit)
  size.observe(passages)
  size.observe(rail)
  window.addEventListener('resize',fit)
  return ()=>{stop();size.disconnect();window.removeEventListener('resize',fit);rule.remove()}
}

function bind(page:HTMLElement,region:Region,store:PreferenceStore,layoutChanged:()=>void,leave:()=>void,original:()=>void,submitted:WeakSet<HTMLAnchorElement>){
  const {passages}=region
  const note=document.createElement('div')
  note.dataset.swnRoundSummary=''
  const summary=document.createElement('span')
  summary.setAttribute('role','status')
  const locate=document.createElement('button')
  locate.type='button'
  locate.textContent='定位已选'
  note.append(summary,locate)
  let current:Round|undefined
  let target:Choice|undefined
  let releaseEdges:(()=>void)|undefined
  let live=true
  const plan=roundPlan(page,()=>live && currentPassage(passages)===page?recognize(page)?.next:undefined,original,sync,submitted)
  // Ignore unrelated updates (e.g. counters), including textContent writes
  // which appear as childList records. A fieldset can disable a whole group.
  function touchesSource(node:Node){
    return node instanceof Element && (node===note || node.matches(source) || !!node.querySelector(source))
  }
  const observer=new MutationObserver(records=>{
    if(records.some(({target,type,addedNodes,removedNodes,attributeName})=>{
      if(target===passages)return true
      const el=target instanceof Element?target:target.parentElement
      if(el?.closest('#listContainer'))return true
      if(el?.closest('#next') || el?.closest('label')?.querySelector(choiceId))return true
      if(type==='attributes')return attributeName==='id' || target===page || touchesSource(target)
      return type==='childList' && ([...addedNodes].some(touchesSource) || [...removedNodes].some(touchesSource))
    }))sync()
  })
  function clear(clearPlan=true){
    if(clearPlan)plan.clear()
    note.remove()
    if(current){
      for(const {label} of current.options)delete label.dataset.swnRoundOption
      delete current.next.dataset.swnRoundNext
    }
    // The source may clone a marked branch, including a now inert copy
    // of the navigation button. Remove only markers belonging to this view.
    for(const copy of page.querySelectorAll('[data-swn-round-summary]'))copy.remove()
    for(const el of page.querySelectorAll('[data-swn-round-option]'))el.removeAttribute('data-swn-round-option')
    for(const el of page.querySelectorAll('[data-swn-round-next]'))el.removeAttribute('data-swn-round-next')
    current=target=undefined
  }
  function refreshSelection(view:Round){
    const choice=selected(view)
    target=choice && usable(choice)?choice:undefined
    const name=choice && choiceText(choice.input)
    const text=!name?'本组未选择':(target?'已选　':'暂不可用　')+name
    roundText(summary,text)
    const disabled=!target
    if(locate.disabled!==disabled)locate.disabled=disabled
  }
  function sync(){
    if(!live)return
    observer.disconnect()
    if(!page.isConnected || page.parentElement!==passages || !page.matches('.passage:not(.passage-out)')){
      leave()
      layoutChanged()
      return
    }
    const view=currentPassage(passages)===page && recognize(page)
    if(!view){
      if(current){
        clear()
        releaseEdges?.()
        releaseEdges=undefined
        layoutChanged()
      }
    }
    else{
      const changed=current?.next!==view.next || current.options.length!==view.options.length ||
        view.options.some(({input,label},i)=>current?.options[i]?.input!==input || current.options[i]?.label!==label)
      if(changed){
        releaseEdges??=reserveEdges(region,store)
        clear(current?.next!==view.next)
        for(const {label} of view.options)label.dataset.swnRoundOption=''
        view.next.dataset.swnRoundNext=''
      }
      current=view
      // Keep our navigation outside the source's delegated Next target.
      if(note.nextSibling!==view.end)view.end.before(note)
      plan.sync(view.next)
      refreshSelection(view)
      if(changed)layoutChanged()
    }
    observer.observe(passages,{childList:true})
    observer.observe(page,{childList:true,subtree:true,characterData:true,attributes:true,
      attributeFilter:['id','name','type','for','form','data-passage','data-sf-owner','data-sw-owner',
        'popover','contenteditable','disabled','checked','role','tabindex','onclick',
        'hidden','aria-hidden','aria-disabled','inert','class','style']})
  }
  // This control only navigates. Never synthesize a choice, replay Next,
  // handle keyboard submission, or keep a choice by its id across turns.
  locate.onclick=()=>{
    const before=target
    sync()
    if(!before || target?.input!==before.input || target.label!==before.label || !note.isConnected)return
    target.input.focus({preventScroll:true})
    if(document.activeElement===before.input)before.label.scrollIntoView({block:'center',inline:'nearest',behavior:'instant'})
  }
  function change(e:Event){
    if(!(e.target instanceof Element))return
    if(e.target.closest('#listContainer') && e.target.matches('input[type=radio],select')){
      plan.change(e.target)
      sync()
    }else if(e.target instanceof HTMLInputElement && e.target.type==='radio' &&
      e.target.name===current?.options[0]?.input.name)sync()
  }
  function dispose(){
    live=false
    observer.disconnect()
    locate.onclick=null
    plan.dispose()
    page.removeEventListener('change',change,true)
    clear()
    releaseEdges?.()
  }
  page.addEventListener('change',change,true)
  return {page,sync,dispose}
}

export function roundView(region:Region,store:PreferenceStore,layoutChanged:()=>void){
  const {passages}=region
  let view:ReturnType<typeof bind>|undefined
  let previous:HTMLElement|undefined
  // An unresponsive native link must not be replayed by a stale or re-opened panel.
  const submitted=new WeakSet<HTMLAnchorElement>()
  const restore=document.createElement('button')
  restore.textContent='紧凑布局'
  restore.type='button'
  restore.dataset.swnRoundRestore=''
  function leave(){
    view?.dispose()
    view=previous=undefined
    restore.onclick=null
    restore.remove()
  }
  function original(){
    const page=currentPassage(passages)
    const list=page?.querySelector('#listContainer')
    if(!page || page!==view?.page || !list)return
    leave()
    previous=page
    list.before(restore)
    restore.onclick=()=>{
      if(currentPassage(passages)!==previous)return
      leave()
      refresh()
      page.querySelector<HTMLElement>('[data-swn-round-plan] button')?.focus({preventScroll:true})
    }
    restore.focus()
    layoutChanged()
  }
  function engaged(){
    const active=passages.ownerDocument.activeElement
    return !!active && !!view?.page.contains(active) &&
      !!active.closest('[data-swn-round-option],[data-swn-round-summary],[data-swn-round-next],[data-swn-actions],[data-swn-round-plan],[data-swn-round-jump]')
  }
  function refresh(){
    const page=currentPassage(passages)
    if(!page || (page.dataset.passage!==route &&
       !page.querySelector('#next a[data-passage="'+route+'"],#listContainer #leftaction :is(input.macro-radiobutton,select#listbox-leftaction)')))return leave()
    if(previous===page && restore.isConnected)return
    if(view?.page!==page){
      leave()
      view=bind(page,region,store,layoutChanged,leave,original,submitted)
    }
    view.sync()
  }
  return {leave,engaged,refresh}
}
