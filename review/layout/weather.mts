import assert from 'node:assert/strict'
import type {Page} from 'playwright'
import {settle} from './desk-settings.mts'
import {edges,material,checkRainEdges,checkGlass,weatherCycle,unpainted,opaquePreview,savedGlass} from './glass-edges.mts'
import {shortcutControls} from './shortcuts.mts'
import {enterReader} from './immersion.mts'
import {exerciseOverlay} from './overlay-path.mts'

export async function appearance(p:Page){
  assert.equal(await p.locator('#sw-weather-settings').count(),0)
  await p.locator('#sw-next-settings').tap()
  const panel=p.locator('dialog.settings[open]')
  await panel.getByRole('button',{name:'界面外观',exact:true}).tap()
  await panel.getByRole('radiogroup',{name:'天气氛围'}).waitFor()
  return panel
}

async function openWeather(p:Page){
  if(await p.locator('#ui-bar.stowed').count())await p.locator('#ui-bar-toggle').tap()
  return appearance(p)
}

async function finishWeather(p:Page,button:'保存'|'取消'){
  const panel=p.locator('dialog.settings[open]')
  await panel.getByRole('button',{name:button,exact:true}).tap()
  await panel.waitFor({state:'hidden'})
  await settle(p)
  if(await p.locator('[data-swn-shade]').count())await p.locator('#ui-bar-toggle').tap()
}

async function savedOffStrength(p:Page){
  const panel=await openWeather(p)
  const group=panel.getByRole('radiogroup',{name:'天气氛围'})
  assert.ok(await group.getByRole('radio',{name:'关闭',exact:true}).isChecked())
  const slider=panel.getByRole('slider',{name:'边缘强度'})
  assert.ok(await slider.isDisabled())
  const value=Number(await slider.inputValue())
  await finishWeather(p,'取消')
  return value
}

async function selectWeather(p:Page,mode:'关闭'|'静态'|'轻动态',strength=60){
  const panel=await openWeather(p)
  const group=panel.getByRole('radiogroup',{name:'天气氛围'})
  const radio=group.getByRole('radio',{name:mode,exact:true})
  if(!await radio.isChecked())await radio.tap()
  assert.ok(await radio.isChecked())
  const input=panel.getByRole('slider',{name:'边缘强度'})
  if(mode!=='关闭')await input.fill(String(strength))
  else assert.ok(await input.isDisabled())
}

export async function weatherSettings(p:Page,mode:'关闭'|'静态'|'轻动态',strength=60){
  await selectWeather(p,mode,strength)
  await finishWeather(p,'保存')
}

export async function weatherAnimations(p:Page){
  return p.evaluate(()=>{
    // Document.getAnimations() misses the open shadow root in Android
    // WebView. Count both roots, without double counting shared objects.
    const all=new Set(document.getAnimations())
    for(const host of document.querySelectorAll('[data-sw-next-tools] > div')){
      for(const a of host.shadowRoot?.getAnimations()??[])all.add(a)
    }
    return [...all].filter(a=>a instanceof CSSAnimation&&a.animationName.startsWith('swn-glass-')).length
  })
}

export async function weatherState(p:Page){
  const state=await p.evaluate(()=>{
    const $=Reflect.get(window,'jQuery')
    const events=$._data(document,'events')
    const subscriptions=Object.entries(events).filter(([key])=>key.startsWith(':')).flatMap(([key,all])=>
      (all as any[]).filter(e=>e.namespace==='sww').map(()=>key)).sort()
    const rules=document.querySelectorAll<HTMLStyleElement>('style[data-sww-rules]')
    const node=rules[0],rule=node?.sheet?.cssRules[0]
    const opacity=rule instanceof CSSStyleRule?rule.style.getPropertyValue('--sww-strength'):''
    return {subscriptions,rules:rules.length,effect:node?.dataset.swwRules??'',mode:node?.dataset.mode??'',opacity}
  })
  return {...state,animations:await weatherAnimations(p)}
}

export async function assertWeatherOff(p:Page){
  assert.deepEqual(await weatherState(p),{subscriptions:[],rules:0,effect:'',mode:'',opacity:'',animations:0})
  assert.equal(await p.locator('[data-swn-flow],style[data-swn-light],#sw-weather-ribbons,[data-sf-owner="SoftWetWeather"]').count(),0)
  await unpainted(p.locator('#ui-bar,#passages,.sheet,.tool-frame,#customOverlayContainer,#customOverlay'))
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
    return [w.precipitation,w.fog,w.insideTemperature-w.temperature]
  },{name,temp,fog})
}

export async function checkWeatherOpening(p:Page,report:(line:string)=>void){
  await weatherSettings(p,'静态',await savedOffStrength(p))
  for(const [name,next] of [['Start','Start2'],['Start2','Orphanage Intro'],['Orphanage Intro','Bedroom']] as const){
    const current=p.locator('#passages > .passage:not(.passage-out)[data-passage="'+name+'"]')
    await current.waitFor()
    await settle(p)
    const state=await weatherState(p)
    assert.equal(state.rules,0)
    assert.equal(state.subscriptions.length,0)
    const action=name==='Start'?current.locator('button').filter({hasText:/开始游戏[！!]$/}):
      current.locator('[data-passage="'+next+'"]:visible')
    await action.tap()
  }
  await p.locator('#passage-bedroom').waitFor()
  await weatherSettings(p,'关闭')
  await assertWeatherOff(p)
  report('Title, new game and introduction have no weather surface even when enabled')
}

export async function checkWeather(p:Page,report:(line:string)=>void){
  const light=p.locator(edges),bar=p.locator('#ui-bar')
  const wait=async(effect:string)=>{
    await material(p,effect)
    const state=await weatherState(p)
    assert.equal(state.rules,1)
    assert.equal(state.effect,effect)
    assert.deepEqual(state.subscriptions,[])
    const motion=state.mode==='light' && await p.evaluate(()=>!matchMedia('(prefers-reduced-motion:reduce)').matches)
    await checkGlass(p.locator('dialog.settings[open] .sheet'),Number(state.opacity),motion)
    return state
  }
  const excluded=async()=>{
    await light.waitFor({state:'detached'})
    await settle(p)
    const state=await weatherState(p)
    assert.equal(state.rules,0)
    assert.equal(state.animations,0)
    assert.equal(state.subscriptions.length,0)
    await unpainted(p.locator('#ui-bar,#story,#passages,.passage,.sheet,.tool-frame,#customOverlayContainer,#customOverlay'))
  }
  const verifyExcludedPage=async()=>{
    await excluded()
    await openWeather(p)
    await excluded()
    await finishWeather(p,'取消')
  }
  const enter=async(page:string)=>{
    await p.evaluate(name=>Reflect.get(window,'SugarCube').Engine.play(name),page)
    await p.waitForFunction(name=>document.querySelector('.passage:not(.passage-out)')?.getAttribute('data-passage')===name,page)
    await settle(p)
    assert.equal(await p.locator('.passage:not(.passage-out) .error').count(),0)
  }
  await assertWeatherOff(p)
  const strength=await savedOffStrength(p)
  const cold=await simulateWeather(p,'heavyPrecipitation',-15,0)
  assert.equal(cold[0],'snow')
  assert.ok(cold[2]>=8)
  await assertWeatherOff(p)
  // Time from the actual mode selection to a second frame with the decoded
  // ribbon. The UI and browser are both included, without a timing gate.
  const cost=await p.evaluateHandle(()=>{
    const values={start:0,frames:0}
    const collect=(e:Event)=>{
      if(!(e.composedPath()[0] instanceof Element) || !(e.composedPath()[0] as Element).matches('input[name=weather]'))return
      values.start=performance.now()
      document.removeEventListener('click',collect,true)
    }
    document.addEventListener('click',collect,true)
    const added=new MutationObserver(()=>{
      if(!values.start || !document.querySelector('style[data-sww-rules]'))return
      added.disconnect()
      requestAnimationFrame(()=>requestAnimationFrame(()=>{values.frames=performance.now()-values.start}))
    })
    added.observe(document.head,{childList:true})
    return values
  })
  await selectWeather(p,'静态',65)
  const frost=await wait('snow')
  await p.waitForFunction(state=>state.frames>0,cost)
  const ms=await cost.evaluate(state=>Math.round(state.frames))
  await cost.dispose()
  report('First indoor snow image, preview tap to second frame '+ms+' ms, '+JSON.stringify(frost))
  assert.equal(frost.animations,0)
  assert.equal(frost.opacity,'0.65')
  await finishWeather(p,'保存')
  await excluded()
  await opaquePreview(p,.65)
  await savedGlass(p,.65)
  await excluded()
  report('Opaque glass release and restore for journal and quick panel. Original sky unpainted')
  const frames:[string,Awaited<ReturnType<typeof checkGlass>>][]=[]
  for(const kind of ['journal','characteristics','social','saves','options','feats'] as const){
    await exerciseOverlay(p,kind,'rail',async()=>{
      const frame=p.locator('dialog#customOverlayContainer:modal, div#customOverlayContainer:not(.hidden) > #customOverlay')
      await p.locator('#passages[data-swn-window]').waitFor()
      await material(p,'snow')
      frames.push([kind,await checkGlass(frame,.65,false)])
      await unpainted(p.locator('div#customOverlayContainer,dialog#customOverlayContainer > #customOverlay'))
    },close=>close.tap())
    await excluded()
  }
  await p.locator('.grip').tap()
  const tray=p.locator('.tool-frame')
  await material(p,'snow')
  frames.push(['quick',await checkGlass(tray,.65,false)])
  await p.locator('#shortcuts .hide').tap({trial:true})
  await p.keyboard.press('Escape')
  await tray.waitFor({state:'hidden'})
  await excluded()
  const shortcut=shortcutControls(p)
  await shortcut.edit()
  await shortcut.layout('底栏')
  await shortcut.save()
  await p.setViewportSize({width:390,height:520})
  await settle(p)
  if(!await p.locator('#ui-bar.stowed').count())await p.locator('#ui-bar-toggle').tap()
  await p.locator('#ui-bar.stowed').waitFor({state:'attached'})
  await unpainted(bar)
  await shortcut.usable()
  await shortcut.more.tap()
  await material(p,'snow')
  frames.push(['more',await checkGlass(tray,.65,false)])
  await unpainted(shortcut.bar)
  await shortcut.menu.locator('.hide').scrollIntoViewIfNeeded()
  await shortcut.menu.locator('.hide').tap({trial:true})
  await checkGlass(tray,.65,false)
  await shortcut.action('日志').tap()
  await tray.waitFor({state:'hidden'})
  const close=p.locator('#customOverlay .customOverlayClose')
  await close.waitFor()
  await material(p,'snow')
  frames.push(['narrow journal',await checkGlass(p.locator('div#customOverlayContainer:not(.hidden) > #customOverlay'),.65,false)])
  await close.tap()
  await close.waitFor({state:'hidden'})
  await shortcut.more.waitFor()
  assert.ok(await shortcut.more.evaluate(n=>n.matches(':focus')))
  await p.setViewportSize({width:1280,height:800})
  await settle(p)
  if(await p.locator('#ui-bar.stowed').count())await p.locator('#ui-bar-toggle').tap()
  await shortcut.edit()
  await shortcut.layout('侧边工具柄')
  await shortcut.save()
  await shortcut.grip.waitFor()
  await excluded()
  report('Glass controls, overlays and folded rail. Each last close releases the material '+JSON.stringify(frames))
  const mildBase=22.5
  const mild=await simulateWeather(p,'heavyPrecipitation',mildBase,0)
  assert.equal(mild[0],'rain')
  assert.ok(mild[2]!<8)
  await selectWeather(p,'轻动态',100)
  const indoors=await wait('rain')
  assert.equal(indoors.opacity,'1')
  assert.equal(indoors.animations,2)
  const cycle=await weatherCycle(p.locator('dialog.settings[open] .sheet'),'rain')
  report('Wet pane, 150 distinct rivulet frames and one full repeat of the secondary drips '+JSON.stringify(cycle))
  await simulateWeather(p,'clear',mildBase,0)
  await excluded()
  const again=await simulateWeather(p,'heavyPrecipitation',mildBase,0)
  assert.ok(again[0]==='rain' && again[2]!<8,JSON.stringify(again))
  await wait('rain')
  const rainPanel=p.locator('dialog.settings[open]')
  const flow=rainPanel.getByRole('switch',{name:'雨滴汇流'})
  assert.equal(await flow.isChecked(),false)
  await flow.check()
  await checkRainEdges(rainPanel)
  await light.waitFor({state:'detached'})
  await finishWeather(p,'保存')
  await excluded()
  await exerciseOverlay(p,'journal','rail',async()=>{
    await checkRainEdges(p.locator('#customOverlayContainer'))
    assert.equal(await light.count(),0)
  },close=>close.tap())
  await excluded()
  await openWeather(p)
  assert.ok(await flow.isChecked())
  await checkRainEdges(rainPanel)
  await flow.uncheck()
  await wait('rain')
  await finishWeather(p,'保存')
  await excluded()
  report('Rain flow opt-in, both rendered edges in settings and journal, lossless return to WebP')
  await exerciseOverlay(p,'journal','rail',async()=>{
    await material(p,'rain')
    await checkGlass(p.locator('dialog#customOverlayContainer:modal, div#customOverlayContainer:not(.hidden) > #customOverlay'),1,true)
    assert.equal((await weatherState(p)).animations,2)
  },close=>close.tap())
  await excluded()
  report('Indoor rain at 100% on settings and journal only, clear then rain. Temperature gaps '+[mild[2],again[2]].map(Number).map(d=>d.toFixed(2)).join(', ')+' C')
  await enterReader(p)
  await excluded()
  await p.locator('.reader-tools').getByText('退出沉浸').tap()
  await p.locator('.grip').waitFor()
  await simulateWeather(p,'heavyPrecipitation',-15,0)
  await selectWeather(p,'静态',65)
  await wait('snow')
  await finishWeather(p,'保存')
  await p.locator('#passage-bedroom a[data-passage="Domus Street"]').first().tap()
  await p.locator('#passages > .passage:not(.passage-out)[data-passage="Domus Street"]').waitFor()
  await openWeather(p)
  const snow=await wait('snow')
  assert.equal(snow.animations,0)
  assert.equal((await simulateWeather(p,'heavyPrecipitation',18,0))[0],'rain')
  await wait('rain')
  await finishWeather(p,'取消')
  await selectWeather(p,'轻动态',45)
  const rain=await wait('rain')
  assert.equal(rain.animations,2)
  const previous=await light.elementHandle()
  assert.ok(previous)
  await p.emulateMedia({reducedMotion:'reduce'})
  assert.equal((await wait('rain')).animations,0)
  await p.emulateMedia({reducedMotion:'no-preference'})
  assert.equal((await wait('rain')).animations,2)
  assert.ok(await previous.evaluate(n=>n.isConnected))
  await finishWeather(p,'保存')
  await excluded()
  assert.ok(await previous.evaluate(n=>!n.isConnected))
  await previous.dispose()
  await enter('Domus Street')
  await exerciseOverlay(p,'journal','rail',async()=>{
    await material(p,'rain')
    await checkGlass(p.locator('dialog#customOverlayContainer:modal, div#customOverlayContainer:not(.hidden) > #customOverlay'),.45,true)
    assert.equal((await weatherState(p)).animations,2)
  },close=>close.tap())
  await excluded()
  report('Simulated native signals in 0.5.13.8, indoor and outdoor snow and rain, two animated edges per frame, reduced motion')
  await openWeather(p)
  await simulateWeather(p,'clear',14,.65)
  await wait('fog')
  await simulateWeather(p,'clear',14,0)
  await excluded()
  await simulateWeather(p,'heavyPrecipitation',-15,0)
  await wait('snow')
  await finishWeather(p,'取消')
  await enter('Bedroom')
  await openWeather(p)
  await wait('snow')
  await finishWeather(p,'取消')
  await p.locator('#passage-bedroom a[data-passage=Wardrobe]').tap()
  await p.locator('#wardrobeLinks').waitFor()
  await verifyExcludedPage()
  await enter('Bedroom')
  await openWeather(p)
  await wait('snow')
  await finishWeather(p,'取消')
  await enter('Shopping Centre Top')
  await p.locator('#passage-shopping-centre-top a[data-passage="Clothing Shop"]').tap()
  await p.locator('#clothingShop-div').waitFor()
  await verifyExcludedPage()
  await enter('Bedroom')
  await openWeather(p)
  await wait('snow')
  await finishWeather(p,'取消')
  await enter('Possessed Fight Test')
  await p.locator('a[data-passage="Possessed Fight"]').first().tap()
  await p.locator('#next a[data-passage]').first().waitFor()
  await verifyExcludedPage()
  await weatherSettings(p,'关闭')
  await assertWeatherOff(p)
  report('Outdoor fog, no material in clear weather, immersion, wardrobe, shop or combat. Off removes all weather hooks, styles and animation')
  // Disabling the effect keeps the last saved intensity. Restore the test
  // profile only after checking what the player sees when reopening settings.
  assert.equal(await savedOffStrength(p),45)
  if(strength!==45){
    await weatherSettings(p,'静态',strength)
    await weatherSettings(p,'关闭')
  }
  assert.equal(await savedOffStrength(p),strength)
  await assertWeatherOff(p)
  report('Off kept the last saved 45% strength. Restored original '+strength+'% through settings')
}
