import { createDialog, createLayer, mountGraphic, fragment } from './dialog'
declare const __NEXT_BUILD__: string

const slot=Symbol.for('stone-free.next.host')
if (!Reflect.has(window,slot)) {
  Reflect.set(window,slot,Object.freeze({
    version:__NEXT_BUILD__, createDialog, createLayer, mountGraphic, fragment
  }))
}
