import type {StoneFree} from '../sdk/connect'
import {showFirstResult} from './filter-results'

const masked='[hidden],.hidden,[inert],[aria-hidden=true],[data-sw-owner],[data-sf-owner]'
const manager='#passages[data-sw-next][data-swn-window=modloader] #customOverlay[data-overlay=modloader]'
const trigger='button#modHubManagerToolsBtn[aria-expanded=true][aria-haspopup=menu][aria-controls=modHubManagerToolsMenu]'
const tools='body > #modHubManagerToolsMenu.modhub-manager-tools-menu[role=menu]'
const search='#modHubManagerControls .modhub-manager-search-field > input#modHubManagerSearch[type=search]'
const modal='body > #modHubConfirmOverlay.modhub-modal-backdrop > .modhub-modal-dialog[role=dialog][aria-modal=true]'
const rows='#modHubModManageContainer .modhub-list > li.modhub-item[data-mod-name]'

function available(n:Element){
  return !n.closest(masked) && !!n.getClientRects().length && getComputedStyle(n).visibility==='visible'
}

// The menu is a sibling of the game, not a descendant of the panel.
// Let ModHub's own Escape handler close it and focus its own trigger.
export function management(panel:HTMLElement,onBack:StoneFree['onBack']){
  const doc=panel.ownerDocument,win=doc.defaultView!
  const events=new AbortController()
  const {signal}=events
  const release=onBack?.(()=>{
    const menu=doc.querySelector(tools)
    const button=panel.querySelector(trigger)
    const action=doc.activeElement
    if(!action || !panel.matches(manager) || !menu || !button || !available(menu) ||
       !available(panel) || !available(action) || doc.querySelector(':modal,#ui-overlay.open,.modhub-modal-backdrop') ||
       !(action===button || (menu.contains(action) &&
         action.matches('.modhub-manager-tool-row > button:is(.modhub-manager-tool-action,.modhub-manager-tool-pin)'))))return false
    const escape=new KeyboardEvent('keydown',{key:'Escape',code:'Escape',bubbles:true,cancelable:true,composed:true})
    action.dispatchEvent(escape)
    return escape.defaultPrevented || !menu.isConnected || !menu.getClientRects().length
  })

  // Reveal a result beside the active query. Never scroll the story or
  // pull a user back after they have started browsing the filtered list.
  let frame=0
  function cancel(){
    if(frame)win.cancelAnimationFrame(frame)
    frame=0
  }
  function reveal(){
    cancel()
    const field=doc.activeElement
    if(!(field instanceof HTMLInputElement) || !field.matches(search) || !panel.contains(field))return
    const area=panel.querySelector<HTMLElement>(':scope > #customOverlayContent')
    if(!area)return
    const before=area.scrollTop
    frame=win.requestAnimationFrame(()=>{
      frame=0
      if(!panel.matches(manager) || field!==doc.activeElement || !area.contains(field) ||
         !available(field) || Math.abs(area.scrollTop-before)>1)return
      const first=[...area.querySelectorAll('#modHubModManageContainer .modhub-list > li.modhub-item')].find(available)
      if(first)showFirstResult(area,field,first)
    })
  }
  for(const type of ['focusin','input'])panel.addEventListener(type,reveal,{signal})
  for(const type of ['wheel','pointerdown','focusout'])panel.addEventListener(type,cancel,{signal,passive:true})
  let pending:ReturnType<typeof importTarget>
  panel.addEventListener('change',e=>{
    if(e.target instanceof HTMLInputElement && e.target.type==='file')pending=importTarget(e,signal)
  },{capture:true,signal})
  return {
    takeImport(){
      const target=pending
      pending=undefined
      return target
    },
    dispose(){events.abort();cancel();release?.()}
  }
}

// A successful single-file import rebuilds the toolbar and scrolls to the
// new item. Only return to its name, never to an update or delete action.
function importTarget(event:Event,signal:AbortSignal){
  const input=event.target
  if(!(input instanceof HTMLInputElement) || !input.matches('#modHubImportFileInput[type=file]') ||
     input.files?.length!==1)return
  const panel=input.closest<HTMLElement>(manager)
  const trigger=panel?.querySelector('#modHubImportModBtn')
  if(!panel || !trigger || !available(panel))return
  const previous=new Set([...panel.querySelectorAll<HTMLElement>(rows)].map(n=>n.dataset.modName))
  return (message:string)=>{
    const doc=panel.ownerDocument
    if(signal.aborted || trigger.isConnected || !panel.matches(manager) || doc.activeElement!==doc.body ||
       doc.querySelector(':modal,#ui-overlay.open,body > .modhub-modal-backdrop') || !available(panel))return
    const matches=panel.querySelectorAll<HTMLElement>(rows+'.modhub-item-highlight')
    const item=matches[0],name=item?.dataset.modName
    if(matches.length!==1 || !name || previous.has(name) || !message.includes(name))return
    const title=item.querySelector<HTMLElement>(':scope > .modhub-item-info > .modhub-item-main > div.modhub-item-title')
    if(!title || title.hasAttribute('tabindex') || title.querySelector('a,button,input') || !available(title))return
    function release(){
      if(title?.getAttribute('tabindex')==='-1')title.removeAttribute('tabindex')
      title?.removeEventListener('blur',release)
      signal.removeEventListener('abort',release)
    }
    title.tabIndex=-1
    title.addEventListener('blur',release)
    signal.addEventListener('abort',release)
    title.focus({preventScroll:true})
    if(doc.activeElement!==title)release()
  }
}

// ModHub can ask to reload while importing or after releasing the overlay.
// Only the verified top-level question owns this shortcut. A nested or
// destructive confirmation must continue to use the original controls.
export function reloadQuestion(doc:Document,onBack:StoneFree['onBack'],recognized:()=>boolean,
    takeImport:()=>ReturnType<typeof importTarget>){
  let active:HTMLElement|undefined,release:(()=>void)|undefined
  let after:(()=>void)|undefined
  const removed=new MutationObserver(()=>{
    if(!active?.isConnected){
      const restore=after
      clear()
      if(recognized())restore?.()
    }
  })
  function clear(){
    removed.disconnect()
    release?.()
    release=undefined
    after=undefined
    active?.removeAttribute('data-swn-reload')
    active=undefined
  }
  function known(dialog:HTMLElement){
    return dialog.matches(modal) && !dialog.closest(masked) && !dialog.querySelector(masked) &&
      dialog.querySelector(':scope > .modhub-modal-header > .modhub-modal-title[data-modhub-i18n-key="重新载入游戏"]') &&
      dialog.querySelector(':scope > .modhub-modal-footer > .modhub-modal-btn-cancel:enabled') &&
      dialog.querySelectorAll('button').length===3
  }
  function focus(e:FocusEvent){
    const dialog=e.target instanceof Element && e.target.closest<HTMLElement>(modal)
    if(!dialog || dialog===active || !known(dialog) || !recognized())return
    clear()
    active=dialog
    const target=takeImport()
    const message=dialog.querySelector('.modhub-modal-message')?.textContent
    if(target && message)after=()=>target(message)
    dialog.dataset.swnReload=''
    removed.observe(doc.body,{childList:true})
    removed.observe(dialog.parentElement!,{childList:true})
    release=onBack?.(()=>{
      const close=dialog.querySelector<HTMLButtonElement>(':scope > .modhub-modal-header > button.modhub-modal-close:enabled')
      if(!close || !dialog.contains(doc.activeElement) || !known(dialog) || !recognized() ||
         !available(close) || doc.querySelectorAll('body > .modhub-modal-backdrop').length!==1 ||
         doc.querySelector(':modal,#ui-overlay.open'))return false
      close.click()
      return true
    })
  }
  doc.addEventListener('focusin',focus)
  return ()=>{doc.removeEventListener('focusin',focus);clear()}
}
