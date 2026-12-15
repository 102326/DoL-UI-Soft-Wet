import type * as Host from '../host/dialog'
import { preferences } from './preferences'
import { material } from './material'
import { mountSettings } from './settings-entry'
import { mountEdge } from './edge'
import css from './game.css?inline'

declare const __NEXT_BUILD__: string
type Runtime = typeof Host & { version:string }
type Loader = {
  getModListName():string[]
  getMod(name:string):{version:string}|undefined
}
interface GameWindow extends Window {
  StartConfig?:{version?:unknown}
  modUtils?: Loader
  jQuery?:(doc:Document)=>{on(events:string,fn:()=>void):void;off(events:string,fn:()=>void):void}
}

function pair(win:GameWindow):Runtime|undefined {
  const host:Runtime|undefined=Reflect.get(win,Symbol.for('stone-free.next.host'))
  const loader=win.modUtils
  if (!loader || typeof loader.getModListName!=='function' || typeof loader.getMod!=='function'
    || !host || host.version!==__NEXT_BUILD__ || typeof host.createDialog!=='function'
    || typeof host.createLayer!=='function')return
  const ids=loader.getModListName().filter(id=>id==='DoLGameUI'||id==='StoneFreeHost')
  if(ids.length!==2 || ids[0]!=='StoneFreeHost' || ids[1]!=='DoLGameUI'
    || ids.some(id=>loader.getMod(id)?.version!==__NEXT_BUILD__))return
  return host
}

// Add a version only after checking its actual caption, navigation and passage lifecycle.
function roots(win:GameWindow) {
  if(win.StartConfig?.version!=='0.5.12.13')return
  const doc=win.document
  const rail=doc.querySelector<HTMLElement>('body > #ui-bar')
  const caption=rail?.querySelector<HTMLElement>(':scope > #ui-bar-body > #story-caption')
  const passages=doc.querySelector<HTMLElement>('body > #story > #passages')
  if(!rail || !caption || !passages || !rail.querySelector('#ui-bar-toggle'))return
  return {rail,caption,passages}
}

function attach(host:Runtime, nodes:NonNullable<ReturnType<typeof roots>>) {
  const {rail,caption,passages}=nodes
  const opener=document.createElement('button')
  opener.id='sw-next-settings'
  opener.type='button'
  opener.textContent='界面设置'
  const edgeSlot=document.createElement('div')
  edgeSlot.dataset.swNextTools=''
  // The native bar stacks at 300. A left-docked grip must still receive taps.
  edgeSlot.style.cssText='position:relative;z-index:301'
  const style=document.createElement('style')
  const store=preferences(()=>localStorage,'soft-wet.next.game.v1')
  const undo:(()=>void)[]=[]
  function syncCaption(){
    // During play the portrait occupies the top of the bar. Its controls scroll separately.
    const group=caption.querySelector('#storyCaptionContent > #overlayButtons')
    if(group) {
      if(group.nextElementSibling!==opener)group.after(opener)
    } else if(caption.previousElementSibling!==opener)caption.before(opener)
  }
  function release(){
    for(const stop of undo.splice(0).reverse())stop()
    opener.remove()
    edgeSlot.remove()
    style.remove()
    rail.removeAttribute('data-sw-next')
    passages.removeAttribute('data-sw-next')
  }

  function native(action:'character'|'journal') {
    const labels=action==='character'?['CHARACTERISTICS','属性','屬性']:['JOURNAL','日志','日誌']
    const buttons=caption.querySelectorAll<HTMLButtonElement>(
      '#overlayButtons > button.link-internal.macro-button, #overlayButtons > .sidebarButtonSplit > button.link-internal.macro-button')
    const found=[...buttons].filter(b=>labels.includes(b.textContent.trim().toUpperCase()))
    const target=found[0]
    if(found.length===1 && target?.isConnected && !target.matches(':disabled,[aria-disabled=true]') &&
      !target.closest('[inert],[hidden]') && target.getClientRects().length)return target
  }

  try {
    syncCaption()
    document.body.append(edgeSlot)
    rail.dataset.swNext=''
    passages.dataset.swNext=''
    document.head.append(style)
    style.textContent=css
    const vars=document.createElement('style')
    document.head.append(vars)
    undo.push(()=>vars.remove())
    undo.push(store.subscribe(p=>{
      const m=material(p)
      vars.textContent=`#ui-bar[data-sw-next]{
        --swn-accent:${m['--sw-accent']}; --swn-button:${p.controls}%;
        --swn-density:${m['--sw-density']}; --swn-blur:${m['--sw-blur']};
      }
      #passages[data-sw-next]{
        --swn-font:${p.font}%; --swn-gap:${p.gap}px; --swn-line:${p.line/100};
      }`
    }))
    const settings=mountSettings(host.createDialog,opener,store)
    undo.push(settings)
    const syncOverlay=()=>{
      edgeSlot.hidden=rail.classList.contains('gateBlur') ||
        !!document.querySelector('#ui-overlay.open') ||
        !!passages.querySelector('#customOverlayContainer')?.getClientRects().length
    }
    const state=new MutationObserver(syncOverlay)
    const watch=()=>{
      state.disconnect()
      for(const node of [rail,document.getElementById('ui-overlay'),passages.querySelector('#customOverlayContainer')]){
        if(node)state.observe(node,{attributes:true,attributeFilter:['class','style','hidden']})
      }
      syncOverlay()
    }
    const changes=new MutationObserver(syncCaption)
    changes.observe(caption,{childList:true})
    undo.push(()=>{changes.disconnect();state.disconnect()})
    watch()
    const edge=mountEdge(host.createLayer,store,{
      anchor:opener,parent:edgeSlot,
      actions:{
        settings:settings.openFrom,
        character:()=>native('character')?.click(),
        journal:()=>native('journal')?.click()
      },
      available:key=>key==='settings'||((key==='character'||key==='journal') && !!native(key)),
      avoid:()=>({
        controls:[...document.querySelectorAll<HTMLElement>('#ui-bar button, #passages :is(button,a,input,select,textarea)')],
        reading:[...passages.querySelectorAll<HTMLElement>('.passage > :is(p,h1,h2)')]
      })
    })
    undo.push(edge)
    return {nodes,release,refresh(){syncCaption();watch();edge.refresh()}}
  } catch(error){release();throw error}
}

function start(win:GameWindow) {
  const host=pair(win)
  const events=win.jQuery?.(document)
  if(!host || !events){
    console.warn('[Soft & Wet Next] Inactive: check the matching Host and UI pair and load order.')
    return
  }
  let live:ReturnType<typeof attach>|undefined
  const eventsList=':storyready.swNext :passageend.swNext'
  function refresh(){
    const next=roots(win)
    if(next && live && live.nodes.rail===next.rail && live.nodes.caption===next.caption &&
       live.nodes.passages===next.passages){live.refresh();return}
    live?.release()
    live=undefined
    if(!next || !host || document.getElementById('sw-next-settings'))return
    try{live=attach(host,next)}
    catch(error){console.warn('[Soft & Wet Next] Native layout retained.',error)}
  }
  function dispose(){
    events?.off(eventsList,refresh)
    win.removeEventListener('pagehide',leave)
    live?.release()
    live=undefined
  }
  function leave(e:PageTransitionEvent){if(!e.persisted)dispose()}
  events.on(eventsList,refresh)
  win.addEventListener('pagehide',leave)
  refresh()
}
start(window)
