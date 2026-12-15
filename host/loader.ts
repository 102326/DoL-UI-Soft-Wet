import { createLayer, mountGraphic, fragment } from './dialog'
import { gameDialogs } from './lyra'
import {sidebar} from './dol'
import {panels} from './panels'
import {interfaces} from './interfaces'
declare const __NEXT_BUILD__: string

const slot=Symbol.for('stone-free.next.host')
if (!Reflect.has(window,slot)) {
  const region=sidebar(window)
  const createDialog=gameDialogs(window)
  const tools=panels(window,region,createDialog)
  Reflect.set(window,slot,Object.freeze({
    version:__NEXT_BUILD__,apiVersion:1,createDialog,createLayer,mountGraphic,fragment,
    registerPanel:tools.registerPanel,registerInterface:interfaces(window,region,tools)
  }))
}
