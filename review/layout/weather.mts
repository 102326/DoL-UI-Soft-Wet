import assert from 'node:assert/strict'
import type {Page} from 'playwright'
import {settle} from './desk-settings.mts'

export const weatherName='SoftWetWeather'
export async function weatherSettings(p:Page,mode:'关闭'|'静态'|'轻动态',strength=60){
  const toggle=p.locator('#ui-bar-toggle')
  if(await p.locator('#ui-bar.stowed').count())await toggle.tap()
  await p.locator('#sw-weather-settings').tap()
  const panel=p.getByRole('dialog',{name:'天气氛围'})
  await panel.getByRole('radio',{name:mode,exact:true}).check()
  const input=panel.getByRole('slider')
  if(mode!=='关闭')await input.fill(String(strength))
  else assert.ok(await input.isDisabled())
  await panel.getByRole('button',{name:'保存',exact:true}).tap()
  await panel.waitFor({state:'hidden'})
  await settle(p)
  if(await p.locator('[data-swn-shade]').count())await toggle.tap()
}

export async function weatherState(p:Page){
  return p.evaluate(()=>{
    const $=Reflect.get(window,'jQuery')
    const events=$._data(document,'events')
    const subscriptions=Object.entries(events).filter(([key])=>key.startsWith(':')).flatMap(([key,all])=>
      (all as any[]).filter(e=>e.namespace==='sww').map(()=>key)).sort()
    const node=document.getElementById('sw-weather-ribbons')
    return {subscriptions,rules:document.querySelectorAll('style[data-sww-rules]').length,
      effect:node?.dataset.effect??'',mode:node?.dataset.mode??'',opacity:node?getComputedStyle(node).opacity:'',
      animations:node?.getAnimations({subtree:true}).filter(a=>a instanceof CSSAnimation).length??0}
  })
}

export async function assertWeatherOff(p:Page){
  assert.deepEqual(await weatherState(p),{subscriptions:[],rules:0,effect:'',mode:'',opacity:'',animations:0})
}

// Only called from an opted-in disposable run. The real Weather service
// produces its normal signals. Never write a save in this scenario.
export async function simulateWeather(p:Page,name:string,temp:number,fog:number){
  return p.evaluate(({name,temp,fog})=>{
    const w=Reflect.get(window,'Weather')
    w.set(name,true,180)
    w.setTemperature(temp)
    w.FogGeneration.setFog(fog)
    const $=Reflect.get(window,'jQuery')
    $.event.trigger(':onWeatherChange')
    return [w.precipitation,w.fog,Math.round(w.insideTemperature-w.temperature)]
  },{name,temp,fog})
}

export async function checkWeather(p:Page,report:(line:string)=>void){
  const light=p.locator('#sw-weather-ribbons')
  const wait=async(effect:string)=>{
    await p.locator('#sw-weather-ribbons[data-effect="'+effect+'"]').waitFor()
    await settle(p)
    const state=await weatherState(p)
    assert.equal(state.rules,1)
    assert.deepEqual(state.subscriptions,[':onWeatherChange',':passageend',':storyready'])
    assert.equal(await light.count(),1)
    assert.ok(await light.evaluate(el=>{
      const left=getComputedStyle(el.firstElementChild!,'::before')
      const sides=[...el.children].map(c=>c.getBoundingClientRect())
      return el instanceof HTMLElement && el.inert && el.getAttribute('aria-hidden')==='true' &&
        getComputedStyle(el).pointerEvents==='none' && left.backgroundImage.startsWith('url("data:image/webp;base64,') &&
        sides.every(r=>r.width>0 && r.width<=128 && r.y===0 && r.bottom===innerHeight) &&
        getComputedStyle(el.firstElementChild!).maskImage!=='none' &&
        !el.contains(document.elementFromPoint(innerWidth-8,innerHeight/2))
    }))
    return state
  }
  const enter=async(page:string)=>{
    await p.evaluate(name=>Reflect.get(window,'SugarCube').Engine.play(name),page)
    await p.waitForFunction(name=>document.querySelector('.passage:not(.passage-out)')?.getAttribute('data-passage')===name,page)
    await settle(p)
    assert.equal(await p.locator('.passage:not(.passage-out) .error').count(),0)
  }
  await assertWeatherOff(p)
  const cold=await simulateWeather(p,'heavyPrecipitation',-15,0)
  assert.equal(cold[0],'snow')
  assert.ok(cold[2]>=8)
  await assertWeatherOff(p)
  // Time from the actual save click to a second frame with the decoded
  // ribbon. The UI and browser are both included, without a timing gate.
  const cost=await p.evaluateHandle(()=>{
    const values={start:0,frames:0}
    const collect=(e:Event)=>{
      if(!(e.composedPath()[0] instanceof Element) || !(e.composedPath()[0] as Element).matches('.sww-save'))return
      values.start=performance.now()
      document.removeEventListener('click',collect,true)
    }
    document.addEventListener('click',collect,true)
    const added=new MutationObserver(()=>{
      if(!values.start || !document.getElementById('sw-weather-ribbons'))return
      added.disconnect()
      requestAnimationFrame(()=>requestAnimationFrame(()=>{values.frames=performance.now()-values.start}))
    })
    added.observe(document.body,{childList:true})
    return values
  })
  await weatherSettings(p,'静态',65)
  const frost=await wait('condensation')
  await p.waitForFunction(state=>state.frames>0,cost)
  const ms=await cost.evaluate(state=>Math.round(state.frames))
  await cost.dispose()
  report('First condensation image, save click to second frame '+ms+' ms, '+JSON.stringify(frost))
  assert.equal(frost.animations,0)
  assert.equal(frost.opacity,'0.65')
  await p.locator('#passage-bedroom a[data-passage="Domus Street"]').first().tap()
  const snow=await wait('snow')
  assert.equal(snow.animations,0)
  assert.equal((await simulateWeather(p,'heavyPrecipitation',18,0))[0],'rain')
  await wait('rain')
  await weatherSettings(p,'轻动态',45)
  const rain=await wait('rain')
  assert.equal(rain.animations,2)
  const previous=await light.elementHandle()
  assert.ok(previous)
  await p.emulateMedia({reducedMotion:'reduce'})
  assert.equal((await wait('rain')).animations,0)
  await p.emulateMedia({reducedMotion:'no-preference'})
  await enter('Domus Street')
  assert.equal((await wait('rain')).animations,2)
  assert.ok(await previous.evaluate(n=>n.isConnected))
  await p.locator('#overlayButtons button').filter({hasText:/^日志$/}).tap()
  await p.waitForFunction(()=>getComputedStyle(document.querySelector('#sw-weather-ribbons')!).opacity==='0')
  assert.ok(await light.evaluate(n=>n.getAnimations({subtree:true}).filter(a=>a instanceof CSSAnimation).every(a=>a.playState==='paused')))
  await p.locator('#customOverlay .customOverlayClose').tap()
  await p.waitForFunction(()=>getComputedStyle(document.querySelector('#sw-weather-ribbons')!).opacity==='0.45')
  assert.ok(await previous.evaluate(n=>n.isConnected))
  await previous.dispose()
  report('Simulated native signals in 0.5.13.8: condensation indoors, outdoor snow and rain, same node through passage refresh and journal, two animated edges, reduced motion')
  await simulateWeather(p,'clear',14,.65)
  await wait('fog')
  await simulateWeather(p,'clear',14,0)
  await light.waitFor({state:'detached'})
  assert.equal((await weatherState(p)).rules,0)
  await simulateWeather(p,'heavyPrecipitation',20,0)
  await wait('rain')
  await enter('Possessed Fight Test')
  await p.locator('a[data-passage="Possessed Fight"]').first().tap()
  await p.locator('#next a[data-passage]').first().waitFor()
  await light.waitFor({state:'detached'})
  assert.equal((await weatherState(p)).rules,0)
  await weatherSettings(p,'关闭')
  await assertWeatherOff(p)
  report('Outdoor fog, clear weather and controlled combat withdrawal, off removes all weather hooks, styles and animation')
}
