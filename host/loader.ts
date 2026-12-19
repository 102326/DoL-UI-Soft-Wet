import { createLayer, mountGraphic, fragment } from './dialog'
import { gameSurfaces } from './thalia'
import {presentSheet} from './sheet'
import {surfaceMotion} from './motion'
import {sidebar} from './dol'
import {panels} from './panels'
import {interfaces} from './interfaces'
declare const __NEXT_BUILD__: string

const slot=Symbol.for('stone-free.next.host')
if (!Reflect.has(window,slot)) {
  const region=sidebar(window)
  const {createDialog,onBack}=gameSurfaces(window)
  const tools=panels(window,region,createDialog)
  Reflect.set(window,slot,Object.freeze({
    version:__NEXT_BUILD__,apiVersion:1,createDialog,onBack,createLayer,mountGraphic,fragment,surfaceMotion,
    presentSheet:(node:HTMLElement,entry:HTMLElement,label:string,request:()=>boolean)=>
      presentSheet(node,entry,label,request,onBack),
    registerPanel:tools.registerPanel,registerInterface:interfaces(window,region,tools)
  }))
}
