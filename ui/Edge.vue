<script setup lang="ts">
import { computed, onMounted, onBeforeUnmount, ref, shallowRef, nextTick, watch } from 'vue'
import type { SurfaceMotion } from '../host/motion'
import { material, materialFields } from './material'
import type { Tools } from './edge'
import {choicesFor,dockFrame,type Choice} from './shortcut-panel'
import {currentPassage} from './passage'
import { clampY, restingPosition, type GripLane } from './placement'
import type { Preferences, PreferenceStore } from './preferences'

const props = defineProps<{ tools: Tools; store: PreferenceStore; motion: SurfaceMotion }>()
const { store, tools, motion } = props
const doc = tools.anchor.ownerDocument
const win = doc.defaultView!
const edgeFields = ['edgeEnabled','edgeSwipe','edgeSide','edgeY','shortcutOrder','shortcutLayout','controls','prismMotion',...materialFields] as const
const prefs = shallowRef<Pick<Preferences,typeof edgeFields[number]>>(store.read())
const handle = ref<HTMLButtonElement>()
const panel = ref<HTMLElement>()
const open = ref(false)
// v-show applies its display update in the post-flush queue as well.
// Report an opening only once the tool frame has real bounds.
watch(open,show=>{
  if(show)nextTick(()=>{if(open.value)tools.windowChanged?.()})
  else tools.windowChanged?.()
},{flush:'post'})
const visible = ref(false)
function slide(show:boolean) {
  const node=panel.value?.parentElement
  if (!node) return
  motion.to(node,show,{
    enterMs:115,exitMs:85,x:side.value==='left'?-6:6,opacity:.55
  },()=>{
    if(show || open.value)return
    visible.value=false
    if(!dock.value)choices.value=[]
  })
}
const choices=shallowRef<Choice[]>([])
const dock=shallowRef<ReturnType<typeof dockFrame>>()
const bar=ref<HTMLElement>()
const first=computed(()=>choices.value.slice(0,3))
const {passages,rail}=tools.region??{}
let releaseBack:(()=>void)|undefined
let suspended=false
const failure = ref(false)
const side = ref(prefs.value.edgeSide)
const center = ref(0)
const trayHeight = ref(0)
const paint = computed(()=>({
  ...material(prefs.value), '--swn-action-size':15*prefs.value.controls/100+'px',
  '--center':center.value+'px',
  '--dock-left':(dock.value?.left??0)+'px','--dock-width':(dock.value?.width??0)+'px',
  '--dock-foot':`max(env(safe-area-inset-bottom,0px),${dock.value?.below??trayHeight.value}px)`
}))
type Drag = {id:number; x:number; y:number; start:number; moved:boolean}
let drag: Drag | undefined
let suppressClick = false
let frame = 0
let reserved:GripLane|undefined

function updateChoices(){
  if(suspended || (!open.value && !dock.value) || tools.root?.querySelector(':modal'))return
  const next=choicesFor(tools,prefs.value.shortcutOrder)
  // Keep an open menu tied to the exact actions that the player saw.
  // Withdraw invalid bedroom links without substituting a new target.
  choices.value=open.value?choices.value.filter(c=>c.id!=='wardrobe' && c.id!=='mirror' ||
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
  const page=passages && !suspended && (open.value || dock.value) ? currentPassage(passages):undefined
  const next=page?.id==='passage-bedroom'?page:undefined
  if(observed===next)return
  doors.disconnect()
  observed=next
  if(next)doors.observe(next,{childList:true,subtree:true,characterData:true,attributes:true,
    attributeFilter:['id','class','style','data-passage','hidden','inert','aria-hidden','role','tabindex',
      'disabled','aria-disabled','data-sf-owner','data-sw-owner','href','onclick']})
}
function positionDock(){
  const next=prefs.value.shortcutLayout==='bottom' && !suspended?dockFrame(tools):undefined
  if(!!next!==!!dock.value){
    leave()
    dock.value=next
    passages?.toggleAttribute('data-swn-dock',!!next)
    watchDoors()
    if(next)updateChoices()
    else choices.value=[]
  }else if(next && (next.left!==dock.value?.left || next.width!==dock.value.width || next.below!==dock.value.below))
    dock.value=next
  return !!next
}
function place() {
  if (drag || !prefs.value.edgeEnabled || suspended) return
  const docked=positionDock()
  rail?.toggleAttribute('data-swn-left-grip',!docked && prefs.value.edgeSide==='left')
  if(docked){
    reserved?.clear()
    reserved=undefined
    return
  }
  side.value = prefs.value.edgeSide
  trayHeight.value=rail?.matches('[data-swn-overview=sheet].stowed')
    ? Math.max(0,Math.ceil(win.innerHeight-rail.getBoundingClientRect().top)):0
  const targets=tools.avoid()
  const {y,inset,alongside}=restingPosition(prefs.value,win.innerWidth,win.innerHeight,targets)
  center.value=y
  if(reserved!==targets.lane)reserved?.clear()
  reserved=targets.lane
  reserved?.reserve(side.value,inset,alongside)
}
function schedule() {
  if (!frame && !drag && prefs.value.edgeEnabled)
    frame = win.requestAnimationFrame(()=>{ frame=0; place() })
}
function save(change: Partial<Pick<Preferences,'edgeEnabled'|'edgeSide'|'edgeY'>>) {
  failure.value = false
  try { store.commit(change); return true }
  catch { failure.value=true; place(); return false }
}
function close(focus=false) {
  if (!open.value) return
  open.value=false
  releaseBack?.()
  releaseBack=undefined
  watchDoors()
  if(focus) handle.value?.focus({preventScroll:true})
  slide(false)
}
function toggle(keyboard=false) {
  if(open.value) { close(true); return }
  if(suspended)return
  choices.value=choicesFor(tools,prefs.value.shortcutOrder)
  const fresh = !visible.value
  open.value=true
  visible.value=true
  watchDoors()
  releaseBack=tools.onBack?.(()=>{
    if(!open.value || suspended || tools.root?.querySelector(':modal') || doc.querySelector(':modal,:popover-open,#ui-overlay.open'))return false
    close(true)
    return true
  })
  slide(true)
  nextTick(()=>{
    if (!open.value) return
    if(fresh) panel.value?.scrollTo(0,0)
    if(keyboard) panel.value?.querySelector('button')?.focus()
  })
}
function activate(choice:Choice,e:MouseEvent) {
  const button=e.currentTarget as HTMLButtonElement
  const origin=bar.value?.contains(button)?button:handle.value
  if(suspended || (!open.value && !bar.value?.contains(button)) || !origin || !button.isConnected || !button.getClientRects().length ||
    button.closest('[inert]') || !choices.value.includes(choice) || tools.root?.querySelector(':modal') ||
    doc.querySelector(':modal,:popover-open,#ui-overlay.open'))return
  leave()
  origin.focus({preventScroll:true})
  choice.run(origin)
  if(dock.value)nextTick(updateChoices)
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
  if (!e.isPrimary || e.button!==0 || drag || !handle.value) return
  handle.value.setPointerCapture(e.pointerId)
  suppressClick=false
  drag={id:e.pointerId,x:e.clientX,y:e.clientY,start:center.value,moved:false}
}
function move(e: PointerEvent) {
  if (!drag || e.pointerId!==drag.id) return
  const dx=e.clientX-drag.x, dy=e.clientY-drag.y
  if (!drag.moved && Math.hypot(dx,dy)<8) return
  drag.moved=true
  center.value=clampY(drag.start+dy,win.innerHeight)
  side.value=e.clientX<win.innerWidth/2?'left':'right'
}
function cancel() {
  if (!drag) return
  const {id}=drag
  suppressClick=true
  drag=undefined
  if(handle.value?.hasPointerCapture(id)) handle.value.releasePointerCapture(id)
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
  const inward=(e.clientX-x)*(prefs.value.edgeSide==='left'?1:-1)
  const dy=Math.abs(e.clientY-y)
  const switched=side.value!==prefs.value.edgeSide
  if (!switched && inward>dy && inward>=26 && prefs.value.edgeSwipe) {
    place()
    toggle()
  } else if(switched || dy>=8) {
    const edgeY=center.value/win.innerHeight
    if (!switched && edgeY===prefs.value.edgeY) place()
    else save({edgeSide:side.value, edgeY})
  } else place()
}
function key(e: KeyboardEvent) {
  if(e.defaultPrevented || e.isComposing || e.metaKey || e.altKey || e.ctrlKey || e.shiftKey) return
  if(e.key==='Escape' && (open.value || drag)) {
    e.preventDefault()
    e.stopPropagation()
    cancel()
    close(true)
    return
  }
  if (drag) return
  const step=e.key==='ArrowUp'?-1:e.key==='ArrowDown'?1:0
  if (open.value && step) {
    const buttons=Array.from(panel.value!.querySelectorAll('button'))
    const idx=buttons.findIndex(b=>b===e.target)
    e.preventDefault()
    buttons[(idx<0 ? step>0?0:buttons.length-1 : (idx+step+buttons.length)%buttons.length)]?.focus()
    return
  }
  if(dock.value){
    if(e.key==='ArrowLeft' || e.key==='ArrowRight'){
      const buttons=Array.from(bar.value!.querySelectorAll('button'))
      const idx=buttons.findIndex(b=>b===e.target)
      if(idx>=0){
        e.preventDefault()
        buttons[(idx+(e.key==='ArrowLeft'?-1:1)+buttons.length)%buttons.length]?.focus()
      }
    }
    return
  }
  if(e.target!==handle.value) return
  if (step) {
    e.preventDefault()
    const {y}=restingPosition(prefs.value,win.innerWidth,win.innerHeight,tools.avoid(),{from:center.value,step})
    if (y!==center.value) save({edgeY:y/win.innerHeight})
  } else if(e.key==='ArrowLeft' || e.key==='ArrowRight') {
    e.preventDefault()
    save({edgeSide:e.key==='ArrowLeft'?'left':'right'})
  }
}
function outside(e: Event) {
  if(!open.value)return
  const path=e.composedPath()
  if(!(handle.value && path.includes(handle.value)) && !(panel.value && path.includes(panel.value)))close()
}
function resize(){cancel();schedule();updateChoices()}
function leave(){
  releaseBack?.()
  releaseBack=undefined
  cancel()
  motion.stop()
  open.value=false
  visible.value=false
  if(!dock.value)choices.value=[]
  watchDoors()
}
let refreshTargets: (()=>void)|undefined
function suspend(retire=false){
  suspended=true
  rail?.removeAttribute('data-swn-left-grip')
  leave()
  if(retire)choices.value=[]
  passages?.removeAttribute('data-swn-dock')
}
defineExpose({leave:suspend,refresh(){
  suspended=false
  if(dock.value)passages?.toggleAttribute('data-swn-dock',true)
  refreshTargets?.()
  watchDoors()
  updateChoices()
}})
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
    if(prefs.value.shortcutLayout==='bottom')schedule()
  }
  doc.addEventListener('focusin',adjust,{signal,capture:true})
  doc.addEventListener('focusout',adjust,{signal,capture:true})
  win.visualViewport?.addEventListener('resize',adjust,{signal})
  tools.root?.addEventListener('close',()=>nextTick(updateChoices),{signal,capture:true})
  return ()=>{
    refreshTargets=undefined
    events.abort()
    observer.disconnect()
    win.cancelAnimationFrame(frame)
    frame=0
    dock.value=undefined
    passages?.removeAttribute('data-swn-dock')
    rail?.removeAttribute('data-swn-left-grip')
    choices.value=[]
    leave()
    reserved?.clear()
    reserved=undefined
  }
}
let release: (()=>void)|undefined
let stop: (()=>void)|undefined
onMounted(()=>{
  stop=store.subscribe(edgeFields,p=>{
    const previous=prefs.value
    prefs.value=p
    failure.value=false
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
})
onBeforeUnmount(()=>{
  stop?.()
  release?.()
})
</script>
<template>
  <div v-if="prefs.edgeEnabled" class="edge sw-surface" :class="{bottom:dock}" :data-side="side" :style="paint" @keydown="key">
    <nav v-if="dock" ref="bar" class="dock sw-surface sw-glass" aria-label="常用快捷项">
      <button v-for="item in first" :key="item.key" class="sw-action" type="button" :aria-label="item.label"
        :title="item.label" @click="activate(item,$event)">
        <svg aria-hidden="true" viewBox="0 0 24 24"><path :d="item.path"/></svg>{{item.short}}
      </button>
      <button ref="handle" type="button" class="sw-action more" :aria-expanded="open" aria-controls="shortcuts" @click="toggle(!$event.detail)">
        <svg aria-hidden="true" viewBox="0 0 24 24"><path d="M5 12h.2m6.7 0h.2m6.7 0h.2" stroke-width="4"/></svg>更多
      </button>
    </nav>
    <button v-else ref="handle" class="grip" type="button" aria-label="快捷工具" :aria-expanded="open"
      :data-prism="prefs.prismMotion && prefs.glass ? side : undefined"
      aria-controls="shortcuts" aria-describedby="instructions" @pointerdown="begin" @pointermove="move"
      @pointerup="end" @pointercancel="lost" @lostpointercapture="lost" @click="onClick">
      <span class="lip sw-surface sw-glass">
        <svg aria-hidden="true" viewBox="0 0 20 64">
          <g v-for="y in [17,47]" :key="y" class="facet" :transform="'translate(10 '+y+')'">
            <path fill="currentColor" fill-opacity=".14" d="M0-8 5 0 0 8-5 0Z"/>
            <path fill="currentColor" stroke="none" d="M0-8 0 0-5 0Z M0 0 5 0 0 8Z"/>
          </g>
          <path class="turn" d="m12.5 27-5 5 5 5"/>
        </svg>
      </span>
    </button>
    <span id="instructions" hidden>点按开合，方向键移动，拖过中线换边。可在界面设置中找回。</span>
    <div v-show="visible" class="anchor" :inert="!open">
      <div class="tool-frame sw-surface sw-glass">
        <nav ref="panel" id="shortcuts" class="tools" aria-label="快捷工具">
          <header>快捷工具</header>
          <button v-for="item in choices" :key="item.key" class="sw-action" @click="activate(item,$event)">
            <svg aria-hidden="true" viewBox="0 0 24 24"><path :d="item.path"/></svg>{{item.label}}
          </button>
          <button class="sw-action hide" @click="hide">
            <svg aria-hidden="true" viewBox="0 0 24 24"><path d="M3 3l18 18M3 9l-1 3q6 9 14 6M8 6q8-3 14 6l-3 4M10 10a3 3 0 0 0 4 4"/></svg>{{prefs.shortcutLayout==='bottom'?'隐藏底栏':'隐藏工具柄'}}
          </button>
        </nav>
      </div>
    </div>
    <span v-if="failure" role="alert">保存失败，位置与偏好未变</span>
  </div>
</template>
