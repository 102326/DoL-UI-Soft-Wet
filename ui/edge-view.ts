import {html,svg,render,nothing} from 'lit'
import {repeat} from 'lit/directives/repeat.js'
import {styleMap} from 'lit/directives/style-map.js'
import type { SurfaceMotion } from '../host/motion'
import { material, materialFields } from './material'
import type { Tools } from './edge'
import {choicesFor,dockFrame,type Choice} from './shortcut-panel'
import {currentPassage} from './passage'
import { clampY, restingPosition, type GripLane } from './placement'
import type { Preferences, PreferenceStore } from './preferences'

export function edgeView(slot:HTMLElement,store:PreferenceStore,tools:Tools,motion:SurfaceMotion){
  const doc = tools.anchor.ownerDocument
  const win = doc.defaultView!
  const edgeFields = ['edgeEnabled','edgeSwipe','edgeSide','edgeY','shortcutOrder','shortcutLayout','controls','prismMotion',...materialFields] as const
  let prefs:Pick<Preferences,typeof edgeFields[number]>=store.read()
  let handle:HTMLButtonElement|undefined,panel:HTMLElement|undefined,bar:HTMLElement|undefined
  let open=false,visible=false,disposed=false
  function slide(show:boolean) {
    const node=panel?.parentElement
    if (!node) return
    motion.to(node,show,{
      enterMs:115,exitMs:85,x:side==='left'?-6:6,opacity:.55
    },()=>{
      if(show || open)return
      visible=false
      if(!dock)choices=[]
      draw()
    })
  }
  let choices:Choice[]=[]
  let dock:ReturnType<typeof dockFrame>
  const {passages,rail}=tools.region??{}
  let releaseBack:(()=>void)|undefined
  let suspended=false
  let failure=false,side=prefs.edgeSide,center=0,trayHeight=0
  const paint=()=>({
    ...material(prefs), '--swn-action-size':15*prefs.controls/100+'px',
    '--center':center+'px',
    '--dock-left':(dock?.left??0)+'px','--dock-width':(dock?.width??0)+'px',
    '--dock-foot':`max(env(safe-area-inset-bottom,0px),${dock?.below??trayHeight}px)`
  })
  type Drag = {id:number; x:number; y:number; start:number; moved:boolean}
  let drag: Drag | undefined
  let suppressClick = false
  let frame = 0
  let reserved:GripLane|undefined

  function updateChoices(){
    if(disposed || suspended || (!open && !dock) || tools.root?.querySelector(':modal'))return
    drawSoon()
    const next=choicesFor(tools,prefs.shortcutOrder)
    // Keep an open menu tied to the exact actions that the player saw.
    // Withdraw invalid bedroom links without substituting a new target.
    choices=open?choices.filter(c=>c.id!=='wardrobe' && c.id!=='mirror' ||
      next.some(n=>n.id===c.id && n.key===c.key)):next
  }
  let observed:HTMLElement|undefined
  const doors=new MutationObserver(records=>{
    // Status meters and clocks also redraw. Only follow the action links,
    // their ancestors and potential new copies.
    const selector='a[data-passage="Wardrobe"],a[data-passage="Mirror"]'
    for(const r of records){
      const el=r.target instanceof Element?r.target:r.target.parentElement
      if(!el)continue
      if(el.closest('a') || (r.type==='attributes' && el.querySelector(selector)) ||
        (r.type==='childList' && [...r.addedNodes,...r.removedNodes].some(n=>
          n instanceof Element && (n.matches(selector) || n.querySelector(selector)))))return updateChoices()
    }
  })
  function watchDoors(){
    const page=passages && !suspended && (open || dock) ? currentPassage(passages):undefined
    const next=page?.id==='passage-bedroom'?page:undefined
    if(observed===next)return
    doors.disconnect()
    observed=next
    if(next)doors.observe(next,{childList:true,subtree:true,characterData:true,attributes:true,
      attributeFilter:['id','class','style','data-passage','hidden','inert','aria-hidden','role','tabindex',
        'disabled','aria-disabled','data-sf-owner','data-sw-owner','href','onclick']})
  }
  function positionDock(){
    const next=prefs.shortcutLayout==='bottom' && !suspended?dockFrame(tools):undefined
    if(!!next!==!!dock){
      leave()
      dock=next
      passages?.toggleAttribute('data-swn-dock',!!next)
      watchDoors()
      if(next)updateChoices()
      else choices=[]
    }else if(next && (next.left!==dock?.left || next.width!==dock.width || next.below!==dock.below))
      dock=next
    return !!next
  }
  function place() {
    if (drag || !prefs.edgeEnabled || suspended) return
    drawSoon()
    const docked=positionDock()
    rail?.toggleAttribute('data-swn-left-grip',!docked && prefs.edgeSide==='left')
    if(docked){
      reserved?.clear()
      reserved=undefined
      return
    }
    side = prefs.edgeSide
    trayHeight=rail?.matches('[data-swn-overview=sheet].stowed')
      ? Math.max(0,Math.ceil(win.innerHeight-rail.getBoundingClientRect().top)):0
    const targets=tools.avoid()
    const {y,inset,alongside}=restingPosition(prefs,win.innerWidth,win.innerHeight,targets)
    center=y
    if(reserved!==targets.lane)reserved?.clear()
    reserved=targets.lane
    reserved?.reserve(side,inset,alongside)
  }
  function schedule() {
    if (!frame && !drag && prefs.edgeEnabled)
      frame = win.requestAnimationFrame(()=>{ frame=0; place() })
  }
  function save(change: Partial<Pick<Preferences,'edgeEnabled'|'edgeSide'|'edgeY'>>) {
    failure = false
    try { store.commit(change); return true }
    catch { failure=true; place(); return false }
  }
  function close(focus=false) {
    if (!open) return
    open=false
    drawSoon()
    releaseBack?.()
    releaseBack=undefined
    watchDoors()
    if(focus) handle?.focus({preventScroll:true})
    slide(false)
  }
  function toggle(keyboard=false) {
    if(open) { close(true); return }
    if(suspended)return
    choices=choicesFor(tools,prefs.shortcutOrder)
    const fresh = !visible
    open=true
    visible=true
    watchDoors()
    releaseBack=tools.onBack?.(()=>{
      if(!open || suspended || tools.root?.querySelector(':modal') || doc.querySelector(':modal,:popover-open,#ui-overlay.open'))return false
      close(true)
      return true
    })
    draw()
    slide(true)
    queueMicrotask(()=>{
      if (!open) return
      if(fresh) panel?.scrollTo(0,0)
      if(keyboard) panel?.querySelector('button')?.focus()
    })
  }
  function activate(choice:Choice,e:MouseEvent) {
    const button=e.currentTarget as HTMLButtonElement
    const origin=bar?.contains(button)?button:handle
    if(disposed || suspended || (!open && !bar?.contains(button)) || !origin || !button.isConnected || !button.getClientRects().length ||
      button.closest('[inert]') || !choices.includes(choice) || tools.root?.querySelector(':modal') ||
      doc.querySelector(':modal,:popover-open,#ui-overlay.open'))return
    leave()
    origin.focus({preventScroll:true})
    choice.run(origin)
    if(dock)queueMicrotask(updateChoices)
  }
  function hide() {
    if (!save({edgeEnabled:false})) return
    close()
    const target=tools.returnTarget?.() ?? tools.anchor
    target.focus({preventScroll:true})
  }
  function onClick(e: MouseEvent) {
    if (suppressClick && e.detail) return
    toggle(!e.detail)
  }
  function begin(e: PointerEvent) {
    if (!e.isPrimary || e.button!==0 || drag || !handle) return
    handle.setPointerCapture(e.pointerId)
    suppressClick=false
    drag={id:e.pointerId,x:e.clientX,y:e.clientY,start:center,moved:false}
  }
  function move(e: PointerEvent) {
    if (!drag || e.pointerId!==drag.id) return
    const dx=e.clientX-drag.x, dy=e.clientY-drag.y
    if (!drag.moved && Math.hypot(dx,dy)<8) return
    drag.moved=true
    drawSoon()
    center=clampY(drag.start+dy,win.innerHeight)
    side=e.clientX<win.innerWidth/2?'left':'right'
  }
  function cancel() {
    if (!drag) return
    const {id}=drag
    suppressClick=true
    drag=undefined
    if(handle?.hasPointerCapture(id)) handle.releasePointerCapture(id)
    place()
  }
  function lost(e: PointerEvent) {
    if (e.pointerId===drag?.id) cancel()
  }
  function end(e: PointerEvent) {
    if (!drag || e.pointerId!==drag.id) return
    move(e)
    const {x,y,moved}=drag
    drag=undefined
    if (!moved) return // Native click handles a tap, Enter and Space.
    suppressClick=true
    const inward=(e.clientX-x)*(prefs.edgeSide==='left'?1:-1)
    const dy=Math.abs(e.clientY-y)
    const switched=side!==prefs.edgeSide
    if (!switched && inward>dy && inward>=26 && prefs.edgeSwipe) {
      place()
      toggle()
    } else if(switched || dy>=8) {
      const edgeY=center/win.innerHeight
      if (!switched && edgeY===prefs.edgeY) place()
      else save({edgeSide:side, edgeY})
    } else place()
  }
  function key(e: KeyboardEvent) {
    if(e.defaultPrevented || e.isComposing || e.metaKey || e.altKey || e.ctrlKey || e.shiftKey) return
    if(e.key==='Escape' && (open || drag)) {
      e.preventDefault()
      e.stopPropagation()
      cancel()
      close(true)
      return
    }
    if (drag) return
    const step=e.key==='ArrowUp'?-1:e.key==='ArrowDown'?1:0
    if (open && step) {
      const buttons=Array.from(panel!.querySelectorAll('button'))
      const idx=buttons.findIndex(b=>b===e.target)
      e.preventDefault()
      buttons[(idx<0 ? step>0?0:buttons.length-1 : (idx+step+buttons.length)%buttons.length)]?.focus()
      return
    }
    if(dock){
      if(e.key==='ArrowLeft' || e.key==='ArrowRight'){
        const buttons=Array.from(bar!.querySelectorAll('button'))
        const idx=buttons.findIndex(b=>b===e.target)
        if(idx>=0){
          e.preventDefault()
          buttons[(idx+(e.key==='ArrowLeft'?-1:1)+buttons.length)%buttons.length]?.focus()
        }
      }
      return
    }
    if(e.target!==handle) return
    if (step) {
      e.preventDefault()
      const {y}=restingPosition(prefs,win.innerWidth,win.innerHeight,tools.avoid(),{from:center,step})
      if (y!==center) save({edgeY:y/win.innerHeight})
    } else if(e.key==='ArrowLeft' || e.key==='ArrowRight') {
      e.preventDefault()
      save({edgeSide:e.key==='ArrowLeft'?'left':'right'})
    }
  }
  function outside(e: Event) {
    if(!open)return
    const path=e.composedPath()
    if(!(handle && path.includes(handle)) && !(panel && path.includes(panel)))close()
  }
  function resize(){cancel();schedule();updateChoices()}
  function leave(){
    drawSoon()
    releaseBack?.()
    releaseBack=undefined
    cancel()
    motion.stop()
    open=false
    visible=false
    if(!dock)choices=[]
    watchDoors()
  }
  let refreshTargets: (()=>void)|undefined
  function suspend(retire=false){
    suspended=true
    rail?.removeAttribute('data-swn-left-grip')
    leave()
    if(retire)choices=[]
    passages?.removeAttribute('data-swn-dock')
  }
  function refresh(){
    suspended=false
    if(dock)passages?.toggleAttribute('data-swn-dock',true)
    refreshTargets?.()
    watchDoors()
    updateChoices()
    draw()
  }
  function observe() {
    const events=new AbortController()
    const {signal}=events
    const observer=new ResizeObserver(schedule)
    observer.observe(doc.body)
    // A hidden native list can replace its controls without a resize or
    // passage change. The grip must not keep those nodes alive until exit.
    const watched=new Set<WeakRef<HTMLElement>>()
    refreshTargets=()=>{
      const {controls,reading,lane,swipes=[],folded=[]}=tools.avoid()
      const next=new Set([...controls,...reading,...swipes,...folded])
      if(lane)next.add(lane.node)
      if(typeof WeakRef==='undefined'){
        observer.disconnect()
        observer.observe(doc.body)
      }else{
        for(const ref of watched){
          const node=ref.deref()
          if(node && next.delete(node))continue
          if(node)observer.unobserve(node)
          watched.delete(ref)
        }
      }
      for(const node of next){
        observer.observe(node)
        if(typeof WeakRef!=='undefined')watched.add(new WeakRef(node))
      }
      schedule()
    }
    refreshTargets()
    win.addEventListener('resize',resize,{signal})
    win.addEventListener('blur',leave,{signal})
    doc.addEventListener('visibilitychange',leave,{signal})
    doc.addEventListener('scroll',schedule,{signal,capture:true,passive:true})
    doc.addEventListener('pointerdown',outside,{signal,capture:true})
    doc.addEventListener('focusin',outside,{signal,capture:true})
    // When both ends of a focus change retarget to the same host the
    // document doesn't receive focusin. Check the owning surface in-root too.
    tools.root?.addEventListener('focusin',outside,{signal,capture:true})
    doc.addEventListener('toggle',schedule,{signal,capture:true})
    function adjust(){
      if(prefs.shortcutLayout==='bottom')schedule()
    }
    doc.addEventListener('focusin',adjust,{signal,capture:true})
    doc.addEventListener('focusout',adjust,{signal,capture:true})
    win.visualViewport?.addEventListener('resize',adjust,{signal})
    tools.root?.addEventListener('close',()=>queueMicrotask(updateChoices),{signal,capture:true})
    return ()=>{
      refreshTargets=undefined
      events.abort()
      observer.disconnect()
      win.cancelAnimationFrame(frame)
      frame=0
      dock=undefined
      passages?.removeAttribute('data-swn-dock')
      rail?.removeAttribute('data-swn-left-grip')
      choices=[]
      leave()
      reserved?.clear()
      reserved=undefined
    }
  }
  let release: (()=>void)|undefined
  let queued=false,reported=false
  const stop=store.subscribe(edgeFields,p=>{
    if(disposed)return
    drawSoon()
    const previous=prefs
    prefs=p
    failure=false
    if (!p.edgeEnabled) {
      release?.()
      release=undefined
      return
    }
    const reposition = !release || previous.edgeSide!==p.edgeSide || previous.edgeY!==p.edgeY ||
      previous.shortcutLayout!==p.shortcutLayout
    release ??= observe()
    if (reposition) place()
    if(previous.shortcutOrder!==p.shortcutOrder)updateChoices()
  })

  function drawSoon(){
    if(!queued && !disposed){
      queued=true
      queueMicrotask(()=>{if(queued)draw()})
    }
  }
  function draw(){
    queued=false
    if(disposed)return
    render(prefs.edgeEnabled?html`
      <div class=${dock?'edge sw-surface bottom':'edge sw-surface'} data-side=${side} style=${styleMap(paint())} @keydown=${key}>
        ${dock?html`
          <nav class="dock sw-surface sw-glass" aria-label="常用快捷项">
            ${repeat(choices.slice(0,3),c=>c.key,item=>html`
              <button class="sw-action" type="button" aria-label=${item.label} title=${item.label}
                @click=${(e:MouseEvent)=>activate(item,e)}><svg aria-hidden="true" viewBox="0 0 24 24"><path d=${item.path}/></svg>${item.short}</button>`)}
            <button type="button" class="sw-action more" aria-expanded=${open} aria-controls="shortcuts"
              @click=${(e:MouseEvent)=>toggle(!e.detail)}><svg aria-hidden="true" viewBox="0 0 24 24"><path d="M5 12h.2m6.7 0h.2m6.7 0h.2" stroke-width="4"/></svg>更多
            </button>
          </nav>`:html`
          <button class="grip" type="button" aria-label="快捷工具" aria-expanded=${open}
            data-prism=${prefs.prismMotion && prefs.glass?side:nothing}
            aria-controls="shortcuts" aria-describedby="instructions" @pointerdown=${begin} @pointermove=${move}
            @pointerup=${end} @pointercancel=${lost} @lostpointercapture=${lost} @click=${onClick}>
            <span class="lip sw-surface sw-glass"><svg aria-hidden="true" viewBox="0 0 20 64">
                ${[17,47].map(y=>svg`<g class="facet" transform="translate(10 ${y})">
                  <path fill="currentColor" fill-opacity=".14" d="M0-8 5 0 0 8-5 0Z"/>
                  <path fill="currentColor" stroke="none" d="M0-8 0 0-5 0Z M0 0 5 0 0 8Z"/>
                </g>`)}
                <path class="turn" d="m12.5 27-5 5 5 5"/>
              </svg>
            </span>
          </button>`}
        <span id="instructions" hidden>点按开合，方向键移动，拖过中线换边。可在界面设置中找回。</span>
        <div class="anchor" style=${visible?'':'display:none'} ?inert=${!open}>
          <div class="tool-frame sw-surface sw-glass">
            <nav id="shortcuts" class="tools" aria-label="快捷工具">
              <header>快捷工具</header>
              ${repeat(choices,c=>c.key,item=>html`
                <button class="sw-action" @click=${(e:MouseEvent)=>activate(item,e)}><svg aria-hidden="true" viewBox="0 0 24 24"><path d=${item.path}/></svg>${item.label}</button>`)}
              <button class="sw-action hide" @click=${hide}><svg aria-hidden="true" viewBox="0 0 24 24"><path d="M3 3l18 18M3 9l-1 3q6 9 14 6M8 6q8-3 14 6l-3 4M10 10a3 3 0 0 0 4 4"/></svg>${prefs.shortcutLayout==='bottom'?'隐藏底栏':'隐藏工具柄'}</button>
            </nav>
          </div>
        </div>
        ${failure?html`<span role="alert">保存失败，位置与偏好未变</span>`:nothing}
      </div>`:nothing,slot)
    handle=slot.querySelector<HTMLButtonElement>('.grip,.more')??undefined
    panel=slot.querySelector<HTMLElement>('#shortcuts')??undefined
    bar=slot.querySelector<HTMLElement>('.dock')??undefined
    if(reported!==open){
      reported=open
      tools.windowChanged?.()
    }
  }
  draw()
  return {refresh,leave:suspend,dispose(){
    disposed=true
    stop()
    release?.()
    render(nothing,slot)
  }}
}
