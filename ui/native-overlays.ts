import {sectionJumps} from './section-jumps'
import {pageFind} from './page-find'
import {saveCards} from './save-cards'
import {tabMotion} from './tab-motion'
import type {Region} from '../sdk/connect'
import {currentPassage} from './passage'
import {noticeRoom} from './notice-room'
// Require agreement between a unique original action and its result.
// Only character and journal are offered in the product's shortcut menu.
const actions={
  character:{labels:['CHARACTERISTICS','属性','屬性'],kind:'characteristics'},
  social:{labels:['SOCIAL','社交'],kind:'social'},
  traits:{labels:['TRAITS','特质','特質'],kind:'traits'},
  journal:{labels:['JOURNAL','日志','日誌'],kind:'journal'},
  feats:{labels:['FEATS','成就'],kind:'feats'},
  options:{labels:['OPTIONS','选项','選項'],kind:'options'},
  cheat:{labels:['CHEATS','作弊'],kind:'cheats'},
  statistics:{labels:['STATS','统计','統計'],kind:'statistics'},
  saves:{labels:['SAVES','存档','存檔'],kind:'saves'}
}
type Action=keyof typeof actions
type Shortcut='character'|'journal'
type Trigger=HTMLButtonElement
type Request={action:Action;button:Trigger;origin:Trigger}
const foreign='[data-sf-owner],[data-sw-owner]'
const unavailable='[inert],[hidden],[aria-hidden=true],.hidden,'+foreign
const buttons='#overlayButtons > button.link-internal.macro-button, #overlayButtons > .sidebarButtonSplit > button.link-internal.macro-button'
const startSave='#story-caption > #startCaption > button.link-internal.macro-button'
const startFeats='#story-caption > #startCaption > .sidebarButtonSplit > button.link-internal.macro-button'
const triggers=[buttons,startSave,startFeats].join(',')

// Thalia keeps a tab strip and a separate scroller in the live passage.
// Leave the other close-button preference and custom titles to their owner.
function tabbed(shell:HTMLElement,panel:HTMLElement,close:Element){
  const parent=shell.parentElement
  // The English game mounts directly in #passage-bedroom.passage.
  // Thalia can insert a separate #passage-content wrapper.
  const page=parent?.matches('div[id^="passage-"]:not(.passage)')?parent.parentElement:parent
  if(!page?.matches('#passages > .passage:not(.passage-out)') || !shell.matches('div.customOverlayContainer') ||
     !panel.matches('div.customOverlay') ||
     !panel.querySelector(':scope > div#customOverlayTitle:first-child + div#customOverlayContent:last-child'))return false
  const kind=panel.dataset.overlay
  if(kind==='traits' && !panel.querySelector(':scope > #customOverlayContent > #traitListsSearch ~ #traitLists'))return false
  if(['options','statistics','cheats'].includes(kind??'') &&
     !panel.querySelector(':scope > #customOverlayTitle > #overlayTabs > button.link-internal.macro-button'))return false
  return close.matches('div#customOverlayTitle > div#overlayTabs.tab:first-child + div.customOverlayClose:last-child') &&
    close.parentElement===panel.firstElementChild
}
function canLayout(shell:HTMLElement,panel:HTMLElement,close:Element){
  if(shell.childElementCount!==1 || shell.firstElementChild!==panel || panel.querySelector(foreign) ||
    [shell,panel].some(node=>[...node.childNodes].some(n=>n.nodeType===Node.TEXT_NODE && n.textContent?.trim())))return false
  return tabbed(shell,panel,close) ||
    (shell.matches('dialog:modal') && shell.parentElement?.id==='passages' &&
      panel.firstElementChild===close && close.matches('button:enabled:not([aria-disabled=true])') &&
      !!panel.querySelector(':scope > .customOverlayClose:first-child + h2 + :is(section,article,div):last-child'))
}

// Observe the native result and leave the original action and tab order intact.
export function nativeOverlays({caption,rail,passages}:Region,cover:(blocked:boolean)=>void,windowChanged?:()=>void){
  function mark(kind?:string){
    if(passages.dataset.swnWindow===kind)return
    if(kind)passages.dataset.swnWindow=kind
    else delete passages.dataset.swnWindow
    windowChanged?.()
  }
  const doc=passages.ownerDocument
  function find(action:Action,masked?:Trigger){
    const page=currentPassage(passages)
    if(!page)return
    let selector=buttons
    if(page.id==='passage-start'){
      if(action==='options')selector=startSave+','+startFeats
      else if(action==='saves'||action==='feats')selector=action==='saves'?startSave:startFeats
      else return
    }
    const buttonsHere=[...caption.querySelectorAll<Trigger>(selector)]
      .filter(b=>actions[action].labels.includes(b.textContent.trim().toUpperCase()))
    const button=buttonsHere[0]
    if(buttonsHere.length===1 && button?.isConnected && !button.matches(':disabled,[aria-disabled=true]') &&
       (!button.closest(unavailable) || (masked===button && button.matches('[aria-hidden=true]') &&
        !button.closest('[hidden],.hidden,[inert],'+foreign))))return button
  }

  // Resolve again at activation. A same-labelled replacement is a new
  // command, even if the menu is still open and both buttons are enabled.
  let forwarded:Request|undefined
  let pending:Request|undefined
  let frame=0
  let blocked=false
  function usable(button:Trigger){
    const box=button.getClientRects()[0]
    if(!box?.width || !box.height)return false
    // A folded native bar intentionally hides the entire caption. A
    // separately hidden action on an otherwise live rail is unavailable.
    return getComputedStyle(button).visibility==='visible' ||
      (rail.classList.contains('stowed') && getComputedStyle(caption).visibility==='hidden' && !button.style.visibility)
  }
  function offer(action:Shortcut){
    const button=find(action)
    if(!button || !usable(button))return
    return {target:button,run(origin:HTMLButtonElement){
      if(blocked || forwarded || find(action)!==button || !usable(button))return
      forwarded={button,origin,action}
      try{button.click()}finally{forwarded=undefined}
    }}
  }
  function forget(){
    if(frame)cancelAnimationFrame(frame)
    frame=0
    pending=undefined
  }
  function capture(e:MouseEvent){
    const button=e.target instanceof Element && e.target.closest<Trigger>('button')
    if(!button || !button.matches(triggers))return
    forget()
    // The desktop sidebar remains usable beside a native tabbed window.
    if(blocked && !(current && shells[0] && tabbed(shells[0],current.panel,current.close)))return
    const label=button.textContent.trim().toUpperCase()
    const action=(Object.keys(actions) as Action[]).find(key=>actions[key].labels.includes(label))
    if(!action || find(action)!==button)return
    pending=forwarded?.button===button ? forwarded : {action,button,origin:button}
    // An ignored click must not claim an unrelated window shown later.
    frame=requestAnimationFrame(forget)
  }

  let shells:HTMLElement[]=[]
  let current:{source:Request;panel:HTMLElement;close:Element;closing:boolean}|undefined
  // Applying settings can rebuild this same passage and the
  // entire caption during the close click. Only then can a replacement
  // receive focus. Never forward the click to a new button.
  function closingOptions(e:MouseEvent){
    if(current?.source.action!=='options' || passages.dataset.swnWindow!=='options' ||
       !(e.target instanceof Element))return
    if(!current.close.contains(e.target) && !e.target.closest('#customOverlayContent .settingsGrid button:enabled'))return
    const page=currentPassage(passages)
    const {button}=current.source
    const old=button.closest('#storyCaptionContent')
    if(!old || !page?.id || find('options')!==button)return
    requestAnimationFrame(()=>{
      if(old.isConnected || button.isConnected || page.isConnected || !caption.isConnected ||
         !passages.hasAttribute('data-sw-next') || passages.hasAttribute('data-swn-native-only') ||
         currentPassage(passages)?.id!==page.id ||
         doc.activeElement!==doc.body || doc.querySelector(':modal,#ui-overlay.open') ||
         rail.matches('.stowed,.gateBlur,[inert]') ||
         passages.querySelector('#customOverlayContainer')?.getClientRects().length)return
      const fresh=find('options')
      const area=fresh?.closest<HTMLElement>('#storyCaptionContent')
      if(!fresh || !area || !usable(fresh))return
      const item=fresh.getBoundingClientRect(),box=area.getBoundingClientRect()
      if(item.top<box.top)area.scrollTop-=Math.ceil(box.top-item.top)
      else if(item.bottom>box.bottom)area.scrollTop+=Math.ceil(item.bottom-box.bottom)
      fresh.focus({preventScroll:true})
    })
  }
  const jumps=sectionJumps()
  const findPage=pageFind()
  const saveSession={locked:false}
  let slotPanel:HTMLElement|undefined,endSlots:(()=>void)|undefined
  function slots(next?:HTMLElement){
    if(slotPanel===next)return
    endSlots?.()
    slotPanel=next
    endSlots=next && saveCards(next,saveSession)
  }
  let notices:ReturnType<typeof noticeRoom>|undefined
  let tabs:HTMLElement|undefined,endTabs:(()=>void)|undefined
  function animateTabs(next?:HTMLElement){
    if(next===tabs)return
    endTabs?.()
    tabs=next
    endTabs=next && tabMotion(next,'#overlayTabs.tab > button.tab-selected')
  }
  function release(){
    findPage.bind()
    jumps.bind()
    animateTabs()
    content.disconnect()
    slots()
    notices?.clear()
    notices=undefined
    current=undefined
    mark()
  }
  // SugarCube masks the story while a separate native dialog is open.
  // Retain the previous window underneath it, without unmasking controls.
  function coveredByDialog(mask:Element){
    return mask.matches('#story[aria-hidden=true]:not([hidden],.hidden,[inert],[data-sw-owner],[data-sf-owner])') &&
      doc.querySelector('#ui-dialog.open > #ui-dialog-body')
  }
  function obscured(node:Element){
    const mask=node.closest(unavailable)
    return mask && !(current && coveredByDialog(mask))
  }
  function inspect(shell:HTMLElement,source:Request){
    const panels=shell.querySelectorAll<HTMLElement>('#customOverlay')
    const panel=panels[0]
    const controls=shell.querySelectorAll('.customOverlayClose')
    const close=controls[0]
    const kind=actions[source.action].kind
    const title=source.button.closest('#startCaption')
    const key=kind==='feats' && shell.matches('div.customOverlayContainer') ? (title?'startFeats':'gameFeats') : kind
    // The external dialog temporarily sets aria-hidden on the original
    // trigger too. It remains the owner but cannot start a new request.
    const mask=shell.closest(unavailable)
    const held=mask && current?.source===source && coveredByDialog(mask) ? source.button : undefined
    if(!panel || panels.length!==1 || panel.dataset.overlay!==key ||
       !close || controls.length!==1 || obscured(close) || obscured(panel) ||
       ((title || ['saves','options','cheats','statistics','traits'].includes(kind)) &&
        !tabbed(shell,panel,close)) ||
       find(source.action,held)!==source.button || (current && (current.panel!==panel || current.close!==close))){
      release()
      return
    }
    current={source,panel,close,closing:false}
    if(canLayout(shell,panel,close)){
      mark(kind)
      findPage.bind(kind==='journal'||kind==='social'?panel:undefined)
      slots(kind==='saves'?panel:undefined)
      jumps.bind(kind!=='saves' && panel.lastElementChild instanceof HTMLElement?panel.lastElementChild:undefined)
      animateTabs(panel.querySelector<HTMLElement>(':scope > #customOverlayTitle:has(> #overlayTabs > button)')??undefined)
    }else {
      findPage.bind()
      jumps.bind()
      animateTabs()
      slots()
      mark()
    }
  }

  // Counters, meters and disclosures change inside both areas. Invalidate
  // ownership locally without asking the rail or the dialog for geometry.
  const content=new MutationObserver(records=>{
    const shell=shells[0]
    if(!shell || !current)return
    const {source,panel,close}=current
    if(!passages.contains(shell)){
      release()
      watch()
      return
    }
    // Switching via another original button replaces the title, not the
    // shell. Require a fresh click and a matching result in this same frame.
    if(pending && pending.action!==source.action && shell.matches('div.customOverlayContainer:not(.hidden)') &&
       records.some(r=>r.target===panel && r.attributeName==='data-overlay')){
      const next=pending
      forget()
      release()
      claim(shell,next)
      return
    }
    for(const r of records){
      if([...r.removedNodes].some(n=>n.contains(source.button) || n.contains(panel) || n.contains(close)) ||
         (r.target===panel && r.attributeName==='data-overlay' && r.oldValue!==panel.dataset.overlay))return release()
    }
    // The native close hides the panel before the shell in the same turn.
    // Let the visibility observer return focus before dropping the caller.
    if(panel.classList.contains('hidden') && shell.classList.contains('hidden') &&
       !shell.closest(foreign) && !panel.matches(foreign) && !close.matches(foreign))return
    // A provider may replace just its tab controls while keeping the same
    // outer panel. Recheck the identifying structure on removals as well.
    if(records.some(r=>panel.contains(r.target) || r.target.contains(panel)))jumps.schedule()
    const title=panel.firstElementChild
    if(records.some(r=>r.target===panel || (r.target===shell && r.type==='childList') || r.target===close ||
      ((source.action==='options'||source.action==='cheat'||source.action==='statistics') && title?.contains(r.target) && r.type!=='characterData') ||
      (source.action==='traits' && (r.target===panel.lastElementChild ||
        (r.attributeName==='id' && r.target.parentNode===panel.lastElementChild))) ||
      (r.type==='attributes' && (r.target===title || r.target===title?.firstElementChild || r.target===panel.lastElementChild)) ||
      (r.type==='attributes' && r.target!==shell && r.target.contains(shell)) ||
      source.button.contains(r.target) || r.target.contains(source.button) ||
      r.attributeName==='data-sf-owner' || r.attributeName==='data-sw-owner' ||
      (r.target instanceof Element && r.target.matches('#customOverlay,.customOverlayClose')) ||
      [...r.addedNodes].some(n=>n instanceof Element)))inspect(shell,source)
  })
  function claim(shell:HTMLElement,source:Request){
    inspect(shell,source)
    if(!current)return
    for(const root of [shell,caption])content.observe(root,{
      subtree:true,childList:true,characterData:true,attributes:true,attributeOldValue:true,
      attributeFilter:['id','class','hidden','inert','aria-hidden','disabled','aria-disabled','open','data-overlay','data-translation-key','data-sf-owner','data-sw-owner']
    })
    // The wrapper may be claimed or replaced independently of the passage.
    // Observe only its direct boundary, not mutations in the entire story.
    if(tabbed(shell,current.panel,current.close)){
      notices??=noticeRoom(passages,current.panel)
      notices.refresh()
      for(let parent=shell.parentElement;parent && parent!==passages;parent=parent.parentElement)
        content.observe(parent,{childList:true,attributes:true,
          attributeFilter:['class','id','inert','hidden','aria-hidden','data-sf-owner','data-sw-owner']})
    }
  }
  function sync(refresh=false){
    const shell=shells.length===1?shells[0]:undefined
    const shown=shells.some(node=>node.getClientRects().length)
    const next=shown || rail.classList.contains('gateBlur') || !!doc.querySelector('#ui-overlay.open')
    if(refresh || next!==blocked)cover(next)
    blocked=next
    if(shown){
      if(shell && pending)claim(shell,pending)
      else if(shell && current && (current.closing || obscured(shell)))release()
      forget()
      return
    }
    if(!current)return
    current.closing=true
    jumps.bind()
    content.disconnect()
    mark()
    // A mask can outlive dialog.close() until the native close event.
    if(blocked)return
    const {panel,source:{origin,button,action}}=current
    release()
    // The original close can still be focused when the grip reappears.
    // Do not steal focus handed to another window or a new page.
    if((doc.activeElement===doc.body || panel.contains(doc.activeElement)) && !doc.querySelector(':modal') &&
       shell?.contains(panel) && !panel.closest(foreign) &&
       origin.isConnected && find(action)===button && origin.getClientRects().length &&
       (origin!==button || !rail.classList.contains('stowed')))
      origin.focus({preventScroll:true})
  }
  const state=new MutationObserver(records=>{
    // close() and showModal() can share one task, window, button and kind.
    if(current && records.some(r=>r.attributeName==='open' && r.oldValue===null &&
       r.target instanceof HTMLDialogElement && r.target.open))release()
    if(records.some(r=>r.target===passages || r.attributeName==='id'))watch()
    else sync(records.some(r=>r.target===rail))
  })
  // Opening the last row can reveal its summary yet leave the new text
  // below the fold. Move only this scroller and keep the summary in view.
  function reveal(e:Event){
    const item=e.target
    if(!current || !passages.dataset.swnWindow || !(item instanceof HTMLDetailsElement) ||
       !item.open || !item.querySelector(':scope > summary:focus'))return
    const area=item.parentElement
    if(!area || area!==current.panel.lastElementChild)return
    const row=item.getBoundingClientRect(),box=area.getBoundingClientRect()
    const delta=Math.min(row.top-box.top,row.bottom-box.bottom+8)
    if(delta>0)area.scrollTop+=Math.ceil(delta)
  }
  function watch(){
    state.disconnect()
    caption.addEventListener('click',capture,true)
    passages.addEventListener('click',closingOptions,true)
    passages.addEventListener('toggle',reveal,true)
    const next=[...passages.querySelectorAll<HTMLElement>('#customOverlayContainer')]
    if(next.length!==1 || next[0]!==shells[0])release()
    shells=next
    notices?.refresh()
    state.observe(passages,{childList:true,attributes:true,attributeFilter:['data-sf-owner','data-sw-owner']})
    for(const node of [rail,doc.getElementById('ui-overlay'),...shells]){
      if(node)state.observe(node,{attributes:true,attributeOldValue:true,
        attributeFilter:['class','style','hidden','inert','data-swn-fitting','open','id']})
    }
    sync(true)
  }
  function leave(){
    state.disconnect()
    caption.removeEventListener('click',capture,true)
    passages.removeEventListener('click',closingOptions,true)
    passages.removeEventListener('toggle',reveal,true)
    forget()
    release()
    shells=[]
    blocked=false
  }
  return {offer,watch,leave}
}
