import type { DressSheet } from './studio'

import { createApp, h, nextTick, shallowRef } from 'vue'
import type { createDialog } from '../host/dialog'
import type { PreferenceStore } from './preferences'
import type { ReadingPreview } from './reading'
import type { LocalFonts } from './local-font'
import type { WeatherPreview } from './weather'
import type { Report } from './feedback'
import Settings from './Settings.vue'
import css from './settings.css?inline'

const bindings = new WeakMap<HTMLButtonElement, () => void>()

export function mountSettings(createSurface: typeof createDialog, trigger: HTMLButtonElement, store: PreferenceStore,
  {dress, returnTarget, reading, fonts, weather, report, exitMs=0, root}: {
    report?:()=>Report
    weather?:WeatherPreview
    root?:ShadowRoot
    fonts?:LocalFonts
    exitMs?:number
    dress?:DressSheet; returnTarget?:()=>HTMLElement; reading?:(panel:HTMLDialogElement)=>ReadingPreview|undefined
  } = {}) {
  bindings.get(trigger)?.()
  const settings=shallowRef<InstanceType<typeof Settings>>()
  const entrance={enterMs:140,exitMs,y:6}
  const surface = createSurface(trigger.ownerDocument, css, 'heading', cancel, unmount,entrance,root)
  surface.panel.classList.add('settings')
  const initial = shallowRef(store.read())
  const preview = shallowRef<ReadingPreview>()
  function endPreview(){
    preview.value?.()
    preview.value=undefined
  }
  let from: HTMLElement = trigger
  let app: ReturnType<typeof createApp> | undefined
  let light:Animation|undefined
  function stopLight(){
    light?.cancel()
    light=undefined
  }
  let disposed = false
  function unmount() {
    stopLight()
    const old = app
    const origin = from
    app = undefined
    endPreview()
    old?.unmount()
    // The shortcut can disappear when settings are saved or while the window is open.
    if (origin!==trigger) nextTick(()=>{
      const doc=trigger.ownerDocument
      if (!disposed && !app && !origin.isConnected && doc.activeElement===doc.body)
        (returnTarget?.() ?? trigger).focus({preventScroll:true})
    })
  }
  function cancel(){
    if(!settings.value?.back())close()
  }
  function close() {
    if (!app || surface.closing) return
    stopLight()
    surface.close()
  }
  function open() { openFrom(trigger) }
  function openFrom(origin: HTMLElement) {
    if (disposed || (app && !surface.closing)) return
    from = origin
    initial.value = store.read()
    try {
      endPreview()
      preview.value=reading?.(surface.panel)
      if (!app) {
        app = createApp({
          render: () => h(Settings, {
            ref:settings,
            initial: initial.value, dress, fonts, weather, report, preview:preview.value,
            save: store.commit,
            onClose: close,
            onSaved: close
          })
        })
        app.mount(surface.panel)
      }
      const grip=origin.getRootNode()===root && origin.matches('button.grip')
      // Enter through the grip without moving the newly interactive controls.
      entrance.enterMs=grip?0:140
      surface.show(origin)
      if(grip && surface.panel.open){
        const trace=light=shine(surface.panel,origin)
        const forget=()=>{if(light===trace)light=undefined}
        trace?.finished.then(forget,forget)
      }
      weather?.refresh()
    } catch (error) {
      unmount()
      throw error
    }
  }
  function dispose() {
    if (disposed) return
    disposed = true
    bindings.delete(trigger)
    trigger.removeEventListener('click', open)
    surface.dispose()
  }
  bindings.set(trigger, dispose)
  trigger.addEventListener('click', open)
  // Loading a save can replace the passage without replacing the rail.
  // Discard the old preview and release the shadow-root modal as well.
  return Object.assign(dispose, {openFrom,leave(){
    endPreview()
    close()
  }})
}

// A short-lived line on the rim. It never owns focus or delays the modal.
function shine(panel:HTMLDialogElement,grip:HTMLElement){
  const view=panel.ownerDocument.defaultView
  const side=grip.dataset.prism
  if(!view || !grip.isConnected || (side!=='left' && side!=='right') || panel.ownerDocument.hidden)return
  const reduced=view.matchMedia('(prefers-reduced-motion: reduce)')
  const line=panel.querySelector<HTMLElement>('.prism-light')
  if(!line || reduced.matches || !line.animate)return
  const events=new AbortController(),options={signal:events.signal}
  let trace:Animation|undefined
  const stop=()=>trace?.cancel()
  const attached=new MutationObserver(()=>{
    if(!grip.isConnected || !line.isConnected || !panel.contains(line))stop()
  })
  function clear(){
    attached.disconnect()
    events.abort()
    delete line!.dataset.from
  }
  try{
    line.dataset.from=side
    const offset=side==='left'?'-65%':'65%'
    trace=line.animate([
      {translate:offset,opacity:.2},{opacity:.95,offset:.4},{translate:'0%',opacity:0}
    ],{duration:190,easing:'cubic-bezier(.24,.68,.4,1)'})
    trace.finished.then(clear,clear)
    attached.observe(grip.parentElement!,{childList:true})
    attached.observe(line.parentElement!,{childList:true})
    view.addEventListener('resize',stop,options)
    reduced.addEventListener('change',stop,options)
    panel.ownerDocument.addEventListener('visibilitychange',stop,options)
    return trace
  }catch{
    stop()
    clear()
  }
}
