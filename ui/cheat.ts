import {showFirstResult} from './filter-results'

const tools='#cheat_extended_options.CE-two-level-tabs'
const selectTab='.CE-subtab-bar > button[data-tab-id=featUnlocker]:is(.CEbuttonBarSelected,.CEtabSelected)'
const search='#CE_settingsDiv .dol-section > div > input[type=text]'
const sort=tools+' > .CE-category-bar > button[title]:not([data-category-id])'
const sorter='#ui-dialog.open > #ui-dialog-body > .CE-tab-sorter'
const foreign='[data-sw-owner],[data-sf-owner],[hidden],.hidden,[inert],[aria-hidden=true]'

// SugarCube temporarily masks the whole story for its external dialog.
// Keep the existing window mounted underneath. Never undo the mask.
export function underSorter(mask:Element,panel:HTMLElement){
  return mask.matches('#story[aria-hidden=true]:not([hidden],.hidden,[inert],[data-sw-owner],[data-sf-owner])') &&
    panel.matches('[data-overlay=cheats],[data-overlay=CEcheatMenu]') &&
    panel.querySelector(sort) && mask.ownerDocument.querySelector(sorter)
}

// CE has two native entry points. The category strip can live inside the
// list or in its title. Keep all searches, state changes and saves in CE.
export function cheatPanel(panel:HTMLElement){
  const doc=panel.ownerDocument,win=doc.defaultView!
  const events=new AbortController()
  const {signal}=events
  const capture={capture:true,signal}
  const content=panel.querySelector<HTMLElement>(':scope > #customOverlayContent')!
  const live=()=>!signal.aborted && panel.isConnected && !panel.closest(foreign) &&
    panel.closest('#passages[data-sw-next]:is([data-swn-window=cheats],[data-swn-window=CEcheatMenu])')
  const button=panel.querySelector<HTMLButtonElement>('#customOverlayTitle > button.CE-close-btn:not([aria-label])')
  button?.setAttribute('aria-label','关闭作弊拓展')

  function field(){
    if(!live() || !panel.querySelector(tools+' > '+selectTab))return
    const fields=content.querySelectorAll<HTMLInputElement>(search)
    const node=fields[0]
    const filter=node?.nextElementSibling
    if(fields.length===1 && node && !node.closest(foreign) &&
       filter instanceof HTMLSelectElement && [...filter.options].map(o=>o.value).join(',')==='all,unlocked,locked')
      return {node,filter}
  }

  // The achievement filter recreates both inputs on every input event.
  // Pre-edit text would destroy the active IME. Wait for the committed
  // event, including browsers which only finish with compositionend.
  let draft:{target:HTMLInputElement;initial:string;ended:boolean}|undefined
  let flush=0
  function cancel(){
    draft=undefined
    win.clearTimeout(flush)
  }
  panel.addEventListener('compositionstart',e=>{
    cancel()
    const target=field()?.node
    if(target && target===e.target)draft={target,initial:target.value,ended:false}
  },capture)
  panel.addEventListener('compositionend',e=>{
    const pending=draft
    if(!pending || pending.target!==e.target)return
    pending.ended=true
    flush=win.setTimeout(()=>{
      if(draft!==pending)return
      cancel()
      const {target,initial}=pending
      if(target===field()?.node && target.value!==initial)
        target.dispatchEvent(new InputEvent('input',{bubbles:true,inputType:'insertFromComposition',data:e.data}))
    },0)
  },capture)

  const restores=new WeakMap<Event,()=>void>()
  function before(e:Event){
    const current=field()
    if(!current)return
    const typing=e.type==='input'
    const control=typing?current.node:current.filter
    if(control!==e.target)return
    if(typing){
      if((draft?.target===control && !draft.ended) || (e instanceof InputEvent && e.isComposing)){
        e.stopPropagation()
        return
      }
      cancel()
    }
    if(control!==doc.activeElement)return
    const {value}=control
    const {selectionStart:start,selectionEnd:end,selectionDirection:direction}=current.node
    restores.set(e,()=>{
      if(control.isConnected || doc.activeElement!==doc.body)return
      const pair=field()
      const fresh=typing?pair?.node:pair?.filter
      if(!fresh || fresh.value!==value)return
      fresh.focus({preventScroll:true})
      if(fresh instanceof HTMLInputElement && start!==null && end!==null)
        fresh.setSelectionRange(start,end,direction??'none')
    })
  }
  for(const type of ['input','change']){
    panel.addEventListener(type,before,capture)
    panel.addEventListener(type,e=>restores.get(e)?.(),{signal})
  }

  // The sorting dialog lives outside the game overlay. Its own closer
  // rebuilds the toolbar. Return to the new command only within that toolbar.
  let cleanup:(()=>void)|undefined
  function command(){
    const matches=panel.querySelectorAll<HTMLButtonElement>(sort)
    const target=matches[0]
    if(matches.length===1 && target && /標籤頁管理|标签页管理/.test(target.title) &&
       !target.closest(foreign) && !target.disabled)return target
  }
  const commands=new WeakMap<Event,HTMLButtonElement>()
  panel.addEventListener('click',e=>{
    const source=command()
    if(source && e.target instanceof Node && source.contains(e.target) && live())commands.set(e,source)
  },capture)
  panel.addEventListener('click',e=>{
    const source=commands.get(e)
    const mask=panel.closest(foreign)
    if(!source || !source.isConnected || (!live() && !(mask && underSorter(mask,panel))))return
    const sheet=doc.querySelector(sorter)
    const popup=sheet?.closest<HTMLElement>('#ui-dialog')
    const bar=source.closest(tools)
    if(!popup || !bar)return
    cleanup?.()
    const close=popup.querySelector<HTMLButtonElement>('#ui-dialog-titlebar > #ui-dialog-close')
    const old=close?.getAttribute('aria-label')
    if(close && !old)close.setAttribute('aria-label','关闭标签页管理')
    const observer=new MutationObserver(()=>{
      if(doc.querySelector(sorter)===sheet)return
      cleanup?.()
      // CE centres the selected category after two layout frames. Reveal
      // its separate management button once that scroll has started.
      win.requestAnimationFrame(()=>win.requestAnimationFrame(()=>win.requestAnimationFrame(()=>{
        if(!live() || !bar.isConnected || doc.querySelector('#ui-dialog.open,:modal') ||
           (doc.activeElement!==doc.body && !popup.contains(doc.activeElement)))return
        const next=command()
        if(!next || !bar.contains(next))return
        next.focus({preventScroll:true})
        next.scrollIntoView({behavior:'instant',block:'nearest',inline:'nearest'})
      })))
    })
    observer.observe(popup,{childList:true,subtree:true,attributes:true,attributeFilter:['class']})
    cleanup=()=>{
      observer.disconnect()
      if(close && !old && close.getAttribute('aria-label')==='关闭标签页管理'){
        if(old===null)close.removeAttribute('aria-label')
        else close.setAttribute('aria-label','')
      }
      cleanup=undefined
    }
  },{signal})

  // Avoid scrolling the document or the character drawer behind a keyboard.
  const viewport=win.visualViewport
  function reveal(){
    if(!live())return
    const input=doc.activeElement
    const typing=input instanceof HTMLInputElement || input instanceof HTMLTextAreaElement
    const visible=viewport?viewport.offsetTop+viewport.height:win.innerHeight
    if(!typing || !content.contains(input) || !input.closest('#CE_settingsDiv')){
      content.style.removeProperty('--swn-keyboard')
      return
    }
    const area=content.getBoundingClientRect()
    const cut=Math.max(0,Math.ceil(area.bottom-visible))
    content.style.setProperty('--swn-keyboard',cut+'px')
    const r=input.getBoundingClientRect()
    if(r.bottom>visible-8)content.scrollTop+=Math.ceil(r.bottom-visible+8)
    if(input instanceof HTMLInputElement && input.value && input===field()?.node){
      const first=input.closest('.dol-section')?.querySelector(':scope > .dol-settings')
      if(first && !first.closest(foreign))showFirstResult(content,input,first)
    }
  }
  panel.addEventListener('focusin',reveal,{signal})
  viewport?.addEventListener('resize',reveal,{signal})
  viewport?.addEventListener('scroll',reveal,{signal})
  return ()=>{
    events.abort()
    cancel()
    cleanup?.()
    content.style.removeProperty('--swn-keyboard')
    if(button?.getAttribute('aria-label')==='关闭作弊拓展')button.removeAttribute('aria-label')
  }
}
