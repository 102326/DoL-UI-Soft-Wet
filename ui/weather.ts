import {shallowRef} from 'vue'
import type {Region} from '../sdk/connect'
import type {Preferences,PreferenceStore} from './preferences'
import {weather} from '../weather/effect'
import {labels} from '../weather/conditions'
import {attachTexture} from './glass-edges'

type Selection=Pick<Preferences,'weatherMode'|'weatherStrength'|'glass'>
export type WeatherPreview=ReturnType<typeof weatherPanel>['preview']

// The old test ZIP owns its own entry and hooks. Never start two providers.
function separatePackage(){
  try{return Reflect.get(window,'modUtils')?.getModListName?.().includes('SoftWetWeather')===true}
  catch{return false}
}

export function weatherPanel({passages}:Region,store:PreferenceStore,root:ShadowRoot,
  watch:(notify?:()=>void)=>void){
  const legacy=separatePackage()
  const message=shallowRef('')
  // Only surfaces owned by the existing window adapters qualify. A stowed
  // or replaced sidebar is neither an owner nor permission to start work.
  function eligible(){
    return passages.isConnected && (passages.hasAttribute('data-swn-window') ||
      (root.host.isConnected && !!root.querySelector(
        'dialog.settings[open] > .sheet.sw-glass:not([inert]),.anchor:not([inert]) > .tool-frame.sw-glass')))
  }
  const effect=weather(passages,eligible,()=>Reflect.get(window,'modUtils')?.getModZip?.('SoftWetNext'),
    url=>attachTexture(root,url),state=>{
    if(state==='failed')watch()
    message.value=state==='failed'?'天气资源读取失败。关闭后重新开启可重试。':
      state?'玻璃边缘 · '+labels[state]:''
  })
  let draft:Selection|undefined
  function refresh(){
    const p=draft??store.read()
    const enabled=!legacy && p.glass && p.weatherMode!=='off'
    effect.update(enabled?{mode:p.weatherMode,strength:p.weatherStrength}:undefined)
    watch(enabled && !effect.failed && eligible()?effect.refresh:undefined)
  }
  const preview={message,legacy,refresh,change(value?:Selection){
    draft=value
    refresh()
  }}
  return {preview,refresh,dispose(){
    watch()
    effect.dispose()
  }}
}
