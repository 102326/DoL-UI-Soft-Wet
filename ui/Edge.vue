<script setup lang="ts">
import { computed, onMounted, onBeforeUnmount, ref, shallowRef, nextTick } from 'vue'
import type { SurfaceMotion } from '../host/motion'
import { material, materialFields } from './material'
import type { Tools } from './edge'
import { clampY, restingPosition, type GripLane } from './placement'
import type { Preferences, PreferenceStore } from './preferences'

const props = defineProps<{ tools: Tools; store: PreferenceStore; motion: SurfaceMotion }>()
const entries = [
  ['character','角色信息','M4 21v-2a8 6 0 0 1 16 0v2M8 7a4 4 0 1 0 8 0 4 4 0 1 0-8 0Z'],
  ['items','随身物品','M4 8h16l-1 13H5ZM8 9V6a4 4 0 0 1 8 0v3M9 14h6'],
  ['journal','日志','M5 3h14v18H5ZM3 7h4m-4 5h4m-4 5h4m4-9h5m-5 4h4'],
  ['places','附近地点','m2 6 7-3 6 3 7-3v15l-7 3-6-3-7 3ZM9 3v15m6-12v15'],
  ['immersion','沉浸阅读','M3 9V4h5m8 0h5v5M3 15v5h5m8 0h5v-5M7 10h10M7 14h7'],
  ['history','阅读回看','M3 4v6h6M3.5 10a9 9 0 1 1 .9 6M12 7v5l3 2'],
  ['settings','界面设置','M3 6h4m4 0h10M3 12h10m4 0h4M3 18h4m4 0h10M7 6a2 2 0 1 0 4 0 2 2 0 1 0-4 0M13 12a2 2 0 1 0 4 0 2 2 0 1 0-4 0M7 18a2 2 0 1 0 4 0 2 2 0 1 0-4 0']
] as const
const { store, tools, motion } = props
const doc = tools.anchor.ownerDocument
const win = doc.defaultView!
const edgeFields = ['edgeEnabled','edgeSwipe','edgeSide','edgeY','controls',...materialFields] as const
const prefs = shallowRef<Pick<Preferences,typeof edgeFields[number]>>(store.read())
const handle = ref<HTMLButtonElement>()
const panel = ref<HTMLElement>()
const open = ref(false)
const visible = ref(false)
function slide(show:boolean) {
  const node=panel.value
  if (!node) return
  motion.to(node,show,{
    enterMs:115,exitMs:85,x:side.value==='left'?-6:6,opacity:.55
  },()=>{if(!show) visible.value=false})
}
const choices=shallowRef(entries.filter(([name])=>tools.actions[name]))
const failure = ref(false)
const side = ref(prefs.value.edgeSide)
const center = ref(0)
const paint = computed(()=>({
  ...material(prefs.value), '--swn-action-size':15*prefs.value.controls/100+'px',
  '--center':center.value+'px'
}))
type Drag = {id:number; x:number; y:number; start:number; moved:boolean}
let drag: Drag | undefined
let suppressClick = false
let frame = 0
let reserved:GripLane|undefined

function place() {
  if (drag || !prefs.value.edgeEnabled) return
  side.value = prefs.value.edgeSide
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
  if(focus) handle.value?.focus({preventScroll:true})
  slide(false)
}
function toggle(keyboard=false) {
  if(open.value) { close(true); return }
  choices.value=entries.filter(([name])=>tools.actions[name] && (tools.available?.(name) ?? true))
  const fresh = !visible.value
  open.value=true
  visible.value=true
  slide(true)
  nextTick(()=>{
    if (!open.value) return
    if(fresh) panel.value?.scrollTo(0,0)
    if(keyboard) panel.value?.querySelector('button')?.focus()
  })
}
function activate(name: keyof Tools['actions']) {
  if (!handle.value) return
  // A new foreground surface takes over immediately. Do not leave a second
  // moving pane underneath it, including when the user returns straight away.
  leave()
  handle.value.focus({preventScroll:true})
  tools.actions[name]?.(handle.value)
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
function resize(){cancel();schedule()}
function leave(){
  cancel()
  motion.stop()
  open.value=false
  visible.value=false
}
let refreshTargets: (()=>void)|undefined
defineExpose({refresh:()=>refreshTargets?.()})
function observe() {
  const events=new AbortController()
  const {signal}=events
  const observer=new ResizeObserver(schedule)
  observer.observe(doc.body)
  // Equal-height passage replacements don't resize the body. Rebind only changed
  // targets and recalculate once even if the same controls merely moved.
  let watched=new Set<HTMLElement>()
  refreshTargets=()=>{
    const {controls,reading,lane}=tools.avoid()
    const next=new Set([...controls,...reading])
    if(lane)next.add(lane.node)
    for(const node of watched) if(!next.has(node)) observer.unobserve(node)
    for(const node of next) if(!watched.has(node)) observer.observe(node)
    watched=next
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
  return ()=>{
    refreshTargets=undefined
    events.abort()
    observer.disconnect()
    win.cancelAnimationFrame(frame)
    frame=0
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
    const reposition = !release || previous.edgeSide!==p.edgeSide || previous.edgeY!==p.edgeY
    release ??= observe()
    if (reposition) place()
  })
})
onBeforeUnmount(()=>{
  stop?.()
  release?.()
})
</script>
<template>
  <div v-if="prefs.edgeEnabled" class="edge sw-surface" :data-side="side" :style="paint" @keydown="key">
    <button ref="handle" class="grip" type="button" aria-label="快捷工具" :aria-expanded="open"
      aria-controls="shortcuts" aria-describedby="instructions" @pointerdown="begin" @pointermove="move"
      @pointerup="end" @pointercancel="lost" @lostpointercapture="lost" @click="onClick">
      <span class="lip sw-surface sw-glass">
        <svg aria-hidden="true" viewBox="0 0 20 64">
          <path d="M12 4v10m0 36v10" opacity=".5"/>
          <path class="turn" d="m13 25-6 7 6 7"/>
          <path d="M13 18v2m0 24v2" opacity=".7"/>
        </svg>
      </span>
    </button>
    <span id="instructions" hidden>点按开合，方向键移动，拖过中线换边。可在界面设置中找回。</span>
    <div v-show="visible" class="anchor" :inert="!open">
      <nav ref="panel" id="shortcuts" class="tools sw-surface sw-glass" aria-label="快捷工具">
        <header>快捷工具</header>
        <button v-for="[id,label,path] in choices" :key="id" class="sw-action" @click="activate(id)">
          <svg aria-hidden="true" viewBox="0 0 24 24"><path :d="path"/></svg>{{label}}
        </button>
        <button class="sw-action hide" @click="hide">
          <svg aria-hidden="true" viewBox="0 0 24 24"><path d="M3 3l18 18M3 9l-1 3q6 9 14 6M8 6q8-3 14 6l-3 4M10 10a3 3 0 0 0 4 4"/></svg>隐藏工具柄
        </button>
      </nav>
    </div>
    <span v-if="failure" role="alert">保存失败，位置与偏好未变</span>
  </div>
</template>
