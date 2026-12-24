import {connect} from '../sdk/connect'
import type {PanelContent} from '../sdk/connect'
import {labels} from './conditions'
import {weather} from './effect'
import {read,save,modes,type Mode,type Preference} from './preferences'
import panelCss from './panel.css?inline'

declare const __NEXT_BUILD__:string
const id='SoftWetWeather'
const mods:string[]=Reflect.get(window,'modUtils')?.getModListName?.()??[]
const main=mods.indexOf('SoftWetNext')
const provider=main>=0 && main<mods.indexOf(id) && mods.lastIndexOf('SoftWetNext')===main &&
  Reflect.has(window,Symbol.for('stone-free.next.host'))?connect(id,__NEXT_BUILD__):undefined

function start(){
  let preference=read()
  let effect:ReturnType<typeof weather>
  let failure=false
  let feedback:(()=>void)|undefined
  function apply(value:Preference){
    preference=value
    failure=false
    if(preference.mode==='off'){
      effect?.dispose()
      effect=undefined
    }else if(effect)effect.update(preference)
    else effect=weather(preference,()=>{
      effect=undefined
      failure=true
      preference={...preference,mode:'off'}
      save(preference)
      feedback?.()
    })
  }
  function render({element,signal,close}:PanelContent){
    const style=document.createElement('style')
    style.textContent=panelCss
    // The Host reuses a shadow root. Keep the named radios in a form
    // owned by this opening so the root cannot retain a retired group.
    const box=document.createElement('form')
    box.addEventListener('submit',e=>e.preventDefault(),{signal})
    box.className='sww-panel'
    box.innerHTML='<p role="status"></p><fieldset><legend>边缘效果</legend></fieldset>'+
      '<label class="sww-strength">边缘强度 <output></output><input type="range" min="10" max="100" step="5"></label>'+
      '<p>仅在玻璃窗口边缘显示，角色侧栏更淡。室外随雨、雪和雾变化，室内湿冷时可见凝水。沉浸阅读时隐藏，减少动态时保持静态。</p>'+
      '<button type="button" class="sww-save">保存</button>'
    const status=box.querySelector<HTMLElement>('[role=status]')!
    const group=box.querySelector('fieldset')!
    const intensity=box.querySelector('input')!
    const strength=box.querySelector('output')!
    let mode=preference.mode
    function sync(){
      intensity.disabled=mode==='off'
      strength.value=intensity.value+'%'
    }
    for(const key of Object.keys(modes) as Mode[]){
      const label=document.createElement('label')
      const radio=document.createElement('input')
      radio.type='radio'
      radio.name='sww-motion'
      radio.value=key
      radio.checked=key===mode
      radio.addEventListener('change',()=>{if(radio.checked){mode=key;sync()}},{signal})
      label.append(radio,modes[key])
      group.append(label)
    }
    intensity.value=String(preference.strength)
    intensity.addEventListener('input',sync,{signal})
    function describe(){
      const shown=effect?.active
      const bar=document.querySelector('#ui-bar[data-sw-next]')
      status.textContent=failure?'资源读取失败，已关闭效果。请检查天气包。':
        preference.mode==='off'?'天气氛围已关闭':
        bar && getComputedStyle(bar).getPropertyValue('--swn-blur').trim()==='none'?
          '在界面设置中开启玻璃后可见':shown?'玻璃边缘 · '+labels[shown]:'当前页面没有可显示的天气'
    }
    feedback=describe
    signal.addEventListener('abort',()=>{
      if(feedback===describe)feedback=undefined
    },{once:true})
    sync()
    describe()
    box.querySelector('button')!.addEventListener('click',()=>{
      const value={mode,strength:intensity.valueAsNumber}
      apply(value)
      if(save(value))close()
      else status.textContent='暂时无法保存，本次设置仍生效。重载后请再检查。'
    },{signal})
    element.append(style,box)
  }
  provider!.registerPanel({id:'sw-weather-settings',title:'天气氛围',render})
  if(preference.mode!=='off')apply(preference)
}
if(provider)start()
