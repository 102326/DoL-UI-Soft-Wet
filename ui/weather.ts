import type {Region,StoneFree} from '../sdk/connect'
import type {Preferences,PreferenceStore} from './preferences'
import {weather} from '../weather/effect'
import {labels,environment,type Effect} from '../weather/conditions'
import {attachTexture,windowLight} from './glass-edges'
import {glassRain} from './glass-rain'

type Selection=Pick<Preferences,'weatherMode'|'weatherStrength'|'glass'|'rainFlow'>
export type WeatherPreview=ReturnType<typeof weatherPanel>['preview']

// The old test ZIP owns its own entry and hooks. Never start two providers.
function separatePackage(){
  try{return Reflect.get(window,'modUtils')?.getModListName?.().includes('SoftWetWeather')===true}
  catch{return false}
}

export function weatherPanel(host:StoneFree,region:Region,store:PreferenceStore,root:ShadowRoot,
  watch:(notify?:()=>void)=>void){
  const {passages}=region
  const light=windowLight(),changes=new EventTarget()
  let period:string|undefined
  const legacy=separatePackage()
  let status:Effect|'failed'|undefined,rain:'moving'|'failed'|undefined
  // A failed start can reuse a decoded rain sheet. Derive the hint from
  // both providers, even when the still needs no new decode callback.
  function message(){
    if(rain==='moving')return '玻璃边缘 · 雨滴汇流'
    if(status==='failed')return '天气资源读取失败。关闭后重新开启可重试。'
    if(rain==='failed' && status==='rain')return '汇流已停用，显示静态雨滴。重新开启汇流可重试。'
    if(status)return '玻璃边缘 · '+labels[status]
    return period?period+' · 窗缘微光':''
  }
  let last=''
  function notify(){
    const current=message()
    if(last===current)return
    last=current
    changes.dispatchEvent(new Event('change'))
  }
  // Only surfaces owned by the existing window adapters qualify. A stowed
  // or replaced sidebar is neither an owner nor permission to start work.
  function eligible(){
    return passages.isConnected && (passages.hasAttribute('data-swn-window') ||
      (root.host.isConnected && !!root.querySelector(
        'dialog.settings[open] > .sheet.sw-glass:not([inert]),.anchor:not([inert]) > .tool-frame.sw-glass')))
  }
  const flow=glassRain(host,passages,root,refresh)
  const effect=weather(passages,eligible,()=>Reflect.get(window,'modUtils')?.getModZip?.('SoftWetNext'),
    url=>attachTexture(root,url),state=>{
    if(state==='failed'){light.clear();period=undefined;watch()}
    status=state
    notify()
  })
  let draft:Selection|undefined
  let disposed=false
  function refresh(){
    if(disposed)return
    const p=draft??store.read()
    const enabled=!legacy && p.glass && p.weatherMode!=='off'
    const present=enabled && eligible()
    const stream=enabled && p.rainFlow && p.weatherMode==='light'
    const sky=present?environment(passages):undefined
    const rainy=stream && sky?.effect==='rain'
    const flowing=flow.update(rainy?p.weatherStrength:undefined,stream)
    effect.update(enabled && !flowing?{mode:rainy?'static':p.weatherMode,strength:p.weatherStrength}:undefined)
    const area=region.character
    const clock=area?.toggle.isConnected && area.stats.isConnected?area.toggle.dataset.swnTime:undefined
    period=light.update(effect.failed?undefined:sky,clock,p.weatherStrength)
    rain=flowing?'moving':rainy && flow.failed?'failed':undefined
    notify()
    watch(present && !effect.failed?refresh:undefined)
  }
  const preview={changes,get message(){return message()},legacy,refresh,change(value?:Selection){
    draft=value
    refresh()
  }}
  return {preview,refresh,dispose(){
    disposed=true
    watch()
    light.clear()
    flow.stop()
    effect.dispose()
  }}
}
