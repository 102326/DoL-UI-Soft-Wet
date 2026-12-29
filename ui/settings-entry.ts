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
  const surface = createSurface(trigger.ownerDocument, css, 'heading', cancel, unmount,
    {enterMs:140, exitMs, y:6},root)
  surface.panel.classList.add('settings')
  const initial = shallowRef(store.read())
  const preview = shallowRef<ReadingPreview>()
  function endPreview(){
    preview.value?.()
    preview.value=undefined
  }
  let from: HTMLElement = trigger
  let app: ReturnType<typeof createApp> | undefined
  let disposed = false
  function unmount() {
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
      surface.show(origin)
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
