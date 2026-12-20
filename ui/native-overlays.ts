import type {LoaderWindow,Region,StoneFree} from '../sdk/connect'
import {currentPassage} from './passage'
import {socialAvatars} from './social'
import {cheatPanel,underSorter} from './cheat'
import {optionalMod} from './optional-mod'
import {noticeRoom} from './notice-room'
import {management,reloadQuestion} from './modhub'

// Require agreement between a unique original action and its result.
// Only character and journal are offered in the product's shortcut menu.
const actions={
  character:{labels:['CHARACTERISTICS','属性','屬性'],kind:'characteristics'},
  social:{labels:['SOCIAL','社交'],kind:'social'},
  traits:{labels:['特质'],kind:'traits'},
  journal:{labels:['JOURNAL','日志','日誌'],kind:'journal'},
  feats:{labels:['FEATS','成就'],kind:'feats'},
  options:{labels:['选项'],kind:'options'},
  cheat:{labels:['作弊'],kind:'cheats'},
  ce:{labels:[''],kind:'CEcheatMenu'},
  statistics:{labels:['统计'],kind:'statistics'},
  guide:{labels:['枯木逢春',''],kind:'guide'},
  modhub:{labels:['MODHUB'],kind:'modloader'},
  saves:{labels:['SAVES','存档','存檔'],kind:'saves'}
}
type Action=keyof typeof actions
type Shortcut='character'|'journal'
type Trigger=HTMLButtonElement|HTMLInputElement
type Request={action:Action;button:Trigger;origin:Trigger}
const foreign='[data-sf-owner],[data-sw-owner]'
const unavailable='[inert],[hidden],[aria-hidden=true],.hidden,'+foreign
const buttons='#overlayButtons > button.link-internal.macro-button, #overlayButtons > .sidebarButtonSplit > button.link-internal.macro-button'
const startSave='#story-caption > #startCaption > button.link-internal.macro-button'
const startFeats='#story-caption > #startCaption > .sidebarButtonSplit > button.link-internal.macro-button'
const modHub=':is(#startCaption,#overlayButtons) > span.modhub-sidebar-entry > button.link-internal.macro-button'
const ceIcon='#story-caption > #mobileStats > input.saveMenuButton.CE_sideBarIconBtn[type=button]'
const guideIcon='#story-caption > #mobileStats > input.saveMenuButton.DeadwoodRebloomsHintMobile[type=button]'
const guideButton='#overlayButtons > button.link-internal.macro-button[data-translation-key="Deadwood Reblooms"]'
const triggers=[buttons,startSave,startFeats,modHub,ceIcon,guideButton,guideIcon].join(',')

// The guide reuses the shell without setting data-overlay. A previous
// window's value can survive. Identify the two actual tabs and their body.
function guide(panel:HTMLElement){
  return !!panel.querySelector(':scope > #customOverlayTitle > #overlayTabs.tab > '+
    'button[data-translation-key="mods introduction"]:first-child + button[data-translation-key="mods contents"]:last-child') &&
    !!panel.querySelector(':scope > #customOverlayContent > :is(#deadwood-reblooms-guide-search + #modhint-content,#deadwood-reblooms-playback,#ConsoleCheat)')
}

// Thalia keeps a tab strip and a separate scroller in the live passage.
// Leave the other close-button preference and custom titles to their owner.
function tabbed(shell:HTMLElement,panel:HTMLElement,close:Element){
  const parent=shell.parentElement
  const page=parent?.matches('div#passage-footer')?parent.parentElement:parent
  if(!page?.matches('#passages > .passage:not(.passage-out)') || !shell.matches('div.customOverlayContainer') ||
     !panel.matches('div.customOverlay') ||
     !panel.querySelector(':scope > div#customOverlayTitle:first-child + div#customOverlayContent:last-child'))return false
  const kind=guide(panel)?'guide':panel.dataset.overlay
  if(kind==='traits' && !panel.querySelector(':scope > #customOverlayContent > #traitListsSearch ~ #traitLists'))return false
  if(kind==='options'||kind==='statistics'||kind==='cheats'){
    const tab=kind==='options'?'settings':kind
    if(panel.querySelectorAll(':scope > #customOverlayTitle > #overlayTabs > button[data-translation-key="mods '+tab+'"]').length!==1)return false
  }
  if(kind==='CEcheatMenu'){
    return close.matches('#cheat_extended_options.CEtab:first-child + button.CE-close-btn:enabled:last-child') &&
      close.parentElement===panel.firstElementChild &&
      !!panel.querySelector(':scope > #customOverlayContent > #CE_settingsDiv:only-child')
  }
  if(kind==='modloader'){
    const nav=close.parentElement
    return !!nav?.matches('div#customOverlayTitle > div.modhub-overlay-nav:only-child') &&
      nav.parentElement===panel.firstElementChild &&
      // ModHub marks its own tabs on a later frame. The original macro
      // buttons already belong to this strip when the panel first opens.
      !!nav.querySelector(':scope > #overlayTabs > button:is(.link-internal.macro-button,.modhub-core-tab)') &&
      close.matches('#overlayTabs.tab.modhub-modloader-tabs:first-child + button.customOverlayClose:enabled:last-child')
  }
  return close.matches('div#customOverlayTitle > div#overlayTabs.tab:first-child + div.customOverlayClose:last-child') &&
    close.parentElement===panel.firstElementChild
}
function canLayout(shell:HTMLElement,panel:HTMLElement,close:Element){
  if(shell.childElementCount!==1 || shell.firstElementChild!==panel || panel.querySelector(foreign) ||
    [shell,panel].some(node=>[...node.childNodes].some(n=>n.nodeType===Node.TEXT_NODE && n.textContent?.trim())))return false
  if(panel.classList.contains('modhub-overlay-fullscreen'))return false
  return tabbed(shell,panel,close) ||
    (shell.matches('dialog:modal') && shell.parentElement?.id==='passages' &&
      panel.firstElementChild===close && close.matches('button:enabled:not([aria-disabled=true])') &&
      !!panel.querySelector(':scope > .customOverlayClose:first-child + h2 + :is(section,article,div):last-child'))
}

// Observe the native result and leave the original action and tab order intact.
export function nativeOverlays({caption,rail,passages}:Region,cover:(blocked:boolean)=>void,onBack:StoneFree['onBack']){
  const doc=passages.ownerDocument
  function find(action:Action,masked?:Trigger){
    const page=currentPassage(passages)
    if(!page)return
    let selector=buttons
    const win:LoaderWindow|null=doc.defaultView
    if(action==='options'){
      if(!optionalMod(win,'maplebirch'))return
      if(page.id==='passage-start')selector=startSave+','+startFeats
    }else if(action==='ce'||action==='cheat'||action==='statistics'||action==='guide'){
      if(page.id==='passage-start')return
      if(action==='ce'){
        if(!optionalMod(win,'cheat extended'))return
        selector=ceIcon
      }else{
        if(!optionalMod(win,'deadwood-reblooms') && !(action==='cheat' && optionalMod(win,'cheat extended')))return
        if(action==='guide')selector=guideIcon+','+guideButton
      }
    }else if(action==='modhub'){
      // Only the verified ModHub shell. Other launchers and the log's
      // fullscreen view keep their own layout and keyboard handling.
      if(!optionalMod(win,'ModHub'))return
      selector=modHub
    }else if(page.id==='passage-start'){
      if(action!=='saves' && action!=='feats')return
      selector=action==='saves'?startSave:startFeats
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
  const offered=new Map<Shortcut,Trigger>()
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
  function available(action:Shortcut){
    const button=find(action)
    offered.delete(action)
    if(!button || !usable(button))return false
    offered.set(action,button)
    return true
  }
  function open(action:Shortcut,origin:HTMLButtonElement){
    const button=offered.get(action)
    offered.clear()
    if(blocked || forwarded || !button || find(action)!==button || !usable(button))return
    forwarded={button,origin,action}
    try{button.click()}finally{forwarded=undefined}
  }
  function forget(){
    if(frame)cancelAnimationFrame(frame)
    frame=0
    pending=undefined
  }
  function capture(e:MouseEvent){
    const button=e.target instanceof Element && e.target.closest<Trigger>('button,input[type=button]')
    if(!button || !button.matches(triggers))return
    forget()
    // The desktop sidebar remains usable beside a native tabbed window.
    if(blocked && !(current && shells[0] && tabbed(shells[0],current.panel,current.close)))return
    const label=button.textContent.trim().toUpperCase()
    const action=button.matches(guideIcon)?'guide':
      (Object.keys(actions) as Action[]).find(key=>actions[key].labels.includes(label))
    if(!action || find(action)!==button)return
    pending=forwarded?.button===button ? forwarded : {action,button,origin:button}
    // An ignored click must not claim an unrelated window shown later.
    frame=requestAnimationFrame(forget)
  }

  let shells:HTMLElement[]=[]
  let current:{source:Request;panel:HTMLElement;close:Element;closing:boolean}|undefined
  // Applying framework settings can rebuild this same passage and the
  // entire caption during the close click. Only then can a replacement
  // receive focus. Never forward the click to a new button.
  function closingOptions(e:MouseEvent){
    if(current?.source.action!=='options' || passages.dataset.swnWindow!=='options' ||
       !(e.target instanceof Element))return
    const save=e.target.closest('#customOverlayContent .CE-options > .settingsGrid > div > button')
    if(save ? !/^(保存設置|保存设置)$/.test(save.textContent.trim()) :
       !(current.close.contains(e.target) &&
         current.panel.querySelector('#customOverlayContent > details .settingsGrid #checkbox-optionsmaplebirchpetlocked')))return
    const page=currentPassage(passages)
    const {button}=current.source
    const old=button.closest('#storyCaptionContent')
    if(!old || !page?.id || find('options')!==button)return
    requestAnimationFrame(()=>{
      if(old.isConnected || button.isConnected || page.isConnected || !caption.isConnected ||
         !passages.hasAttribute('data-sw-next') || currentPassage(passages)?.id!==page.id ||
         doc.activeElement!==doc.body || doc.querySelector(':modal,#ui-overlay.open') ||
         doc.getElementById('MyConfig')?.getClientRects().length || rail.matches('.stowed,.gateBlur,[inert]') ||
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
  // Thalia's document-level sidebar swipe also sees horizontal scrolling
  // in mod tabs. Leave the strip's own handlers and browser scroll intact.
  let tabEvents:AbortController|undefined
  let restoreAvatars:(()=>void)|undefined
  let restoreCheats:(()=>void)|undefined
  let manager:ReturnType<typeof management>|undefined
  let stopQuestion:(()=>void)|undefined
  let notices:ReturnType<typeof noticeRoom>|undefined
  function watchTabs(){
    const events=new AbortController()
    const options={signal:events.signal,passive:true}
    let drag:{strip:Element;start:Touch}|undefined
    const clear=()=>{drag=undefined}
    passages.addEventListener('touchstart',e=>{
      clear()
      const strip=e.target instanceof Element && e.target.closest(
        '#overlayTabs.tab.modhub-modloader-tabs,#cheat_extended_options.CE-two-level-tabs > :is(.CE-category-bar,.CE-subtab-bar)')
      const start=e.touches[0]
      if(!start || e.touches.length!==1 || !passages.dataset.swnWindow ||
         !strip || !current?.panel.contains(strip) ||
         strip.scrollWidth<=strip.clientWidth || !['auto','scroll'].includes(getComputedStyle(strip).overflowX))return
      drag={strip,start}
    },options)
    passages.addEventListener('touchmove',e=>{
      const t=e.touches[0]
      if(!drag || !t || e.touches.length!==1 || t.identifier!==drag.start.identifier ||
         !passages.dataset.swnWindow || !current?.panel.contains(drag.strip))return
      if(Math.abs(t.clientX-drag.start.clientX)>Math.abs(t.clientY-drag.start.clientY))e.stopPropagation()
    },options)
    passages.addEventListener('touchend',clear,options)
    passages.addEventListener('touchcancel',clear,options)
    return events
  }
  function release(){
    content.disconnect()
    notices?.clear()
    notices=undefined
    restoreAvatars?.()
    restoreAvatars=undefined
    restoreCheats?.()
    restoreCheats=undefined
    manager?.dispose()
    manager=undefined
    tabEvents?.abort()
    tabEvents=undefined
    current=undefined
    delete passages.dataset.swnWindow
  }
  function obscured(node:Element){
    const mask=node.closest(unavailable)
    return mask && !(current && underSorter(mask,current.panel))
  }
  function inspect(shell:HTMLElement,source:Request){
    const panels=shell.querySelectorAll<HTMLElement>('#customOverlay')
    const panel=panels[0]
    const controls=shell.querySelectorAll(source.action==='ce'?'.CE-close-btn,.customOverlayClose':'.customOverlayClose')
    const close=controls[0]
    const kind=actions[source.action].kind
    const title=source.button.closest('#startCaption')
    const key=kind==='feats' && shell.matches('div.customOverlayContainer') ? (title?'startFeats':'gameFeats') : kind
    // The external sorter temporarily sets aria-hidden on the original
    // trigger too. It remains the owner but cannot start a new request.
    const mask=shell.closest(unavailable)
    const held=mask && current?.source===source && underSorter(mask,current.panel) ? source.button : undefined
    if(!panel || panels.length!==1 || (guide(panel)?'guide':panel.dataset.overlay)!==key ||
       !close || controls.length!==1 || obscured(close) || obscured(panel) ||
       ((title || ['saves','options','modloader','cheats','CEcheatMenu','statistics','guide','traits'].includes(kind)) &&
        !tabbed(shell,panel,close)) ||
       find(source.action,held)!==source.button || (current && (current.panel!==panel || current.close!==close))){
      release()
      return
    }
    current={source,panel,close,closing:false}
    if(canLayout(shell,panel,close)){
      if(passages.dataset.swnWindow!==kind)passages.dataset.swnWindow=kind
    }else delete passages.dataset.swnWindow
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
    const title=panel.firstElementChild
    if(records.some(r=>r.target===panel || (r.target===shell && r.type==='childList') || r.target===close ||
      ((source.action==='modhub'||source.action==='options') && title?.contains(r.target) && r.type!=='characterData') ||
      (r.type==='attributes' && r.target!==shell && r.target.contains(shell)) ||
      source.button.contains(r.target) || r.target.contains(source.button) ||
      r.attributeName==='data-sf-owner' || r.attributeName==='data-sw-owner' ||
      (r.target instanceof Element && r.target.matches('#customOverlay,.customOverlayClose')) ||
      [...r.addedNodes].some(n=>n instanceof Element)))inspect(shell,source)
  })
  function claim(shell:HTMLElement,source:Request){
    inspect(shell,source)
    if(!current)return
    if(source.action==='modhub'||source.action==='cheat'||source.action==='ce')tabEvents??=watchTabs()
    if(source.action==='modhub' && passages.dataset.swnWindow==='modloader'){
      manager??=management(current.panel,onBack)
      stopQuestion??=reloadQuestion(doc,onBack,()=>!!find('modhub') && passages.hasAttribute('data-sw-next'),
        ()=>manager?.takeImport())
    }
    if(source.action==='social' && passages.dataset.swnWindow==='social')
      restoreAvatars??=socialAvatars(current.panel)
    if((source.action==='ce'||(source.action==='cheat' && optionalMod(doc.defaultView,'cheat extended'))) && passages.dataset.swnWindow)
      restoreCheats??=cheatPanel(current.panel)
    for(const root of [shell,caption])content.observe(root,{
      subtree:true,childList:true,characterData:true,attributes:true,attributeOldValue:true,
      attributeFilter:['id','class','hidden','inert','aria-hidden','disabled','aria-disabled','data-overlay','data-translation-key','data-sf-owner','data-sw-owner']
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
    content.disconnect()
    delete passages.dataset.swnWindow
    // A mask can outlive dialog.close() until the native close event.
    if(blocked)return
    const {panel,source:{origin,button,action}}=current
    release()
    // The original close can still be focused when the grip reappears.
    // Do not steal focus handed to another window or a new page.
    if((doc.activeElement===doc.body || panel.contains(doc.activeElement)) && !doc.querySelector(':modal') &&
       shell?.contains(panel) && !panel.closest(foreign) &&
       origin.isConnected && find(action)===button && origin.getClientRects().length &&
       (origin!==button || (origin instanceof HTMLInputElement ?
        getComputedStyle(origin).visibility==='visible':!rail.classList.contains('stowed'))))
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
    offered.clear()
    forget()
    release()
    stopQuestion?.()
    stopQuestion=undefined
    shells=[]
    blocked=false
  }
  return {open,available,watch,leave}
}
