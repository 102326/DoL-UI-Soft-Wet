// A controlled start and deterministic return to the same occupied slot.
// No import, deletion or in-place testing against an existing profile.
import assert from 'node:assert/strict'
import type {Page} from 'playwright'
import {inventory,makeInventory,once,saveCycle} from './save-cycle.mts'
import {checkSaveCards} from './slot-cards.mts'
import {exerciseRound} from './round-path.mts'
import {exerciseOverlay} from './overlay-path.mts'
import {enterReader} from './immersion.mts'
import {material,checkGlass} from './glass-edges.mts'
import {appearance,weatherSettings,simulateWeather,weatherState,assertWeatherOff} from './weather.mts'
import {selectHint,interruptHint} from './shop-hints.mts'
import {socialCheckpoint,type SocialProfile} from './social-health.mts'

type Cycle=Awaited<ReturnType<typeof saveCycle>>
type Report=(s:string)=>void

async function play(page:Page,passage:string){
  await page.evaluate(name=>{Reflect.get(window,'SugarCube').Engine.play(name)},passage)
}
async function shop(p:Page,via?:'hover'|'tap',trait=false){
  await play(p,'Shopping Centre Top')
  await once(p.locator('#passage-shopping-centre-top a[data-passage="Clothing Shop"]'))
  await once(p.locator('#clothingShop-div a').filter({hasText:/查看头饰$/}))
  await p.locator('#clothes-list[data-swn-shop=browse]').waitFor()
  const row=p.locator('#clothingShop-div .clothing-item:visible').first()
  if(via){
    // The 84-item fixture owns these hats. The native shortcut prefix
    // arrives after paint and must not push the pointer off the trait.
    const label=row.locator('.clothing-name:has(> a + span.white:last-child)')
    assert.ok(await label.evaluate(n=>n.getBoundingClientRect().height+0.1>=2*parseFloat(getComputedStyle(n).lineHeight)))
    const target=trait?p.locator('#shop-list-pages .clothing-traits > span.noDivider[tooltip]:visible').first():
      row.locator('.clothing-integrity[tooltip]')
    await selectHint(p,target,via==='hover')
  }
  else await once(row)
  await p.locator('#clothes-list[data-swn-shop=split] .clothing-details').waitFor()
}
async function wardrobe(p:Page,change=false){
  await once(p.locator('#passage-bedroom a[data-passage=Wardrobe]'))
  await once(p.locator('#wardrobeLinks a').filter({hasText:/^\s*上装\s*$/}))
  const rows=p.locator('#wardrobeList .wardrobeItem')
  await p.locator('[data-swn-inventory] .swn-rack').waitFor()
  await rows.first().waitFor({state:'attached'})
  assert.ok(await rows.count()>=14)
  const wide=await p.evaluate(()=>matchMedia('(min-width:960px) and (min-height:700px)').matches)
  assert.equal(await p.locator('[data-swn-inventory] .swn-rack [data-piece]:visible').count(),wide?14:12)
  if(change){
    await once(p.locator('[data-swn-inventory] article').filter({hasText:'校服衬衫'}).getByRole('button',{name:'穿上'}))
    assert.equal((await inventory(p)).worn,'school shirt')
  }
}
async function leaveWardrobe(p:Page){
  await once(p.locator('#passage-wardrobe a[data-passage=Bedroom]:visible'))
  await p.locator('#passage-bedroom').waitFor()
}
async function fight(p:Page){
  await play(p,'Possessed Fight Test')
  const choices=p.locator('#passages > .passage:not(.passage-out) a[data-passage="Possessed Fight"]')
  await choices.first().waitFor()
  assert.equal(await choices.count(),2)
  await once(choices.first())
  await exerciseRound(p,false)
  assert.equal((await inventory(p)).passage,'Possessed Fight')
}

async function moduleCycle(p:Page){
  const dialog=p.locator('dialog.settings[open]')
  for(const enabled of [false,true]){
    await once(p.locator('#sw-next-settings'))
    await once(dialog.getByRole('button',{name:'快捷工具',exact:true}))
    const group=dialog.getByText('页面增强',{exact:true})
    if(await group.count())await once(group)
    for(const name of ['正文指令区','商店','衣柜','战斗','原生弹窗']){
      const box=dialog.getByRole('switch',{name,exact:true})
      assert.equal(await box.isChecked(),!enabled,name)
      await once(box)
      assert.equal(await box.isChecked(),enabled,name)
    }
    await once(dialog.getByRole('button',{name:'保存',exact:true}))
    await dialog.waitFor({state:'hidden'})
    const styles=await p.locator('style[data-swn-module]').evaluateAll(nodes=>
      nodes.map(n=>n.getAttribute('data-swn-module')).sort())
    assert.deepEqual(styles,enabled?
      ['choicesEnabled','overlaysEnabled','roundEnabled','sheet','shopEnabled','wardrobeEnabled']:[])
    if(!enabled)assert.equal(await p.locator(
      '[data-swn-commands],[data-swn-choice],[data-swn-choice-icon],style[data-swn-command-insets]').count(),0)
    assert.equal(await p.locator('#passages[data-swn-native-only]').count(),Number(!enabled))
  }
}

async function readingCycle(p:Page,empty=false){
  await enterReader(p)
  const tools=p.locator('.reader-tools')
  await once(tools.getByText('回看',{exact:true}))
  const drawer=p.getByRole('dialog',{name:'阅读回看'})
  await drawer.waitFor()
  assert.equal((await drawer.locator('article').count())===0,empty)
  assert.equal(await drawer.locator('article :is(a,button,select,input,img,canvas,script)').count(),0)
  await once(drawer.getByRole('button',{name:'关闭',exact:true}))
  await drawer.waitFor({state:'hidden'})
  assert.ok(await tools.getByText('回看',{exact:true}).evaluate(n=>n.matches(':focus')))
  await once(tools.getByText('退出沉浸'))
  await p.locator('.grip').waitFor()
}

async function climate(p:Page,i:number){
  await assertWeatherOff(p)
  // Set the temporary weather only after saving. The same test slot
  // restores the original game state at the end of this iteration.
  const [kind,,delta]=await simulateWeather(p,'heavyPrecipitation',-15,0)
  assert.ok(kind==='snow' && delta>=8)
  const motion=i%2===0
  await weatherSettings(p,motion?'轻动态':'静态')
  await assertWeatherOff(p)
  const panel=await appearance(p)
  await material(p,'snow')
  const moving=motion && await p.evaluate(()=>!matchMedia('(prefers-reduced-motion:reduce)').matches)
  await checkGlass(panel.locator('.sheet'),.6,moving)
  const state=await weatherState(p)
  assert.equal(state.subscriptions.length,0)
  assert.equal(state.animations,moving?2:0)
  await once(panel.locator('button.close'))
  await panel.waitFor({state:'hidden'})
  await assertWeatherOff(p)
  await weatherSettings(p,'关闭')
  await assertWeatherOff(p)
  return motion ? (moving?'light':'reduced') : 'static'
}

async function locks(p:Page){
  return p.evaluate(()=>[document.documentElement,document.body,document.querySelector('#story')!].map(n=>{
    const style=getComputedStyle(n)
    return [n.hasAttribute('inert'),style.overflowY,style.position,style.pointerEvents]
  }))
}

async function recovery(p:Page,cycle:Cycle,report:Report){
  const baseline=await inventory(p),original=await locks(p)
  assert.equal(baseline.items.flat().length,84)
  await cycle.save()
  await wardrobe(p,true)
  await leaveWardrobe(p)
  const change=await inventory(p)
  assert.notDeepEqual(baseline,change)
  await cycle.save(true)
  await cycle.load('confirmed')
  assert.deepEqual(await inventory(p),change)
  const clean=async()=>{
    await p.locator('#passage-bedroom:not(.passage-out)').waitFor()
    await p.locator('.passage-out').first().waitFor({state:'detached'})
    await p.locator('#img > canvas.mainCanvas').waitFor()
    await p.locator('.grip').waitFor()
    await p.waitForTimeout(350)
    assert.deepEqual(await inventory(p),change)
    assert.deepEqual(await locks(p),original)
    // Locators also inspect open shadow roots. document.querySelector
    // alone misses the settings dialog blocking a newly loaded passage.
    for(const sel of ['dialog[open],:popover-open,#customOverlayContainer:visible,#ui-overlay.open',
      '[data-swn-immersive],[data-swn-quiet],[data-swn-history],.reading-drawer article,.reader-tools,[data-swn-peek]',
      '#sw-weather-ribbons,style[data-sww-rules],[data-swn-inventory],[data-swn-round-plan],[data-swn-saves]',
      '.error,.saveMenuConfirm,[data-swn-window],[data-swn-trial],[data-swn-sheet],[data-swn-zoomed]',
      '[data-swn-round-summary],[data-swn-shop],[data-swn-wardrobe],[data-swn-return],.canvas-mannequin']){
      assert.equal(await p.locator(sel).count(),0,sel)
    }
    await assertWeatherOff(p)
    assert.deepEqual(await p.evaluate(()=>({
      popups:document.querySelectorAll('.tooltip-popup').length,
      handlers:(Reflect.get(window,'jQuery')._data(window,'events')?.resize??[])
        .filter((r:{namespace:string})=>r.namespace==='tooltip').length
    })),{popups:0,handlers:0},'No leftover tooltip or window handler after a load')
    assert.equal(await p.locator('#sw-weather-settings').count(),0)
    assert.equal(await p.locator('#sw-next-settings').count(),1)
    assert.equal(await p.locator('.grip').count(),1)
    await p.locator('#passage-bedroom a[data-passage=Wardrobe]').tap({trial:true})
  }
  await clean()
  report('84 items across eight categories · new slot, outfit change, cancel and confirm overwrite, confirmed load')
  await cycle.save()
  await cycle.load('direct')
  await clean()
  report('Direct save and load with native confirmations off · one record pair and one passage render')
  async function restore(from:string){
    await cycle.load('interrupt')
    await clean()
    report('Interrupted '+from+' · original inventory, movement, layers and scroll state restored')
  }
  await once(p.locator('#overlayButtons button').filter({hasText:/^日志$/}))
  await p.locator('#passages[data-swn-window=journal]').waitFor()
  await restore('journal')
  if(await p.evaluate(()=>!navigator.userAgent.includes('Android'))){
    await shop(p,'hover')
    await restore('hovered shop meter')
    await shop(p,'hover',true)
    await restore('hovered shop trait')
    for(const kind of ['icon','caption','warmth'] as const){
      await shop(p,'hover',true)
      await interruptHint(p,kind,()=>cycle.load('interrupt'))
      await clean()
      report('Loaded during a live detail '+kind+' hint · original callback removed, other resize subscriber retained')
    }
  }
  await shop(p,'tap',true)
  await restore('tapped shop trait')
  await shop(p,'tap')
  await p.setViewportSize({width:390,height:700})
  await p.locator('#clothes-list[data-swn-shop=sheet] [data-swn-return]').waitFor()
  await cycle.load('interrupt')
  await p.locator('#passage-bedroom').waitFor()
  assert.equal(await p.locator(':popover-open,[data-swn-sheet],[data-swn-shop]').count(),0)
  await p.setViewportSize({width:1280,height:800})
  // Thalia keeps the sidebar folded when leaving its phone layout.
  // Use its toggle before comparing the portrait in the desktop layout.
  await p.waitForTimeout(500)
  if(await p.locator('#ui-bar.stowed').count())await once(p.locator('#ui-bar-toggle'))
  await p.locator('#ui-bar:not(.stowed)[data-swn-overview=desk]').waitFor()
  await clean()
  report('Loaded from a 390px shop sheet · no popover or inert area left')
  await wardrobe(p)
  await once(p.getByRole('button',{name:'放大立绘',exact:true}))
  await p.getByRole('dialog',{name:'立绘预览',exact:true}).waitFor()
  await restore('wardrobe zoom')
  const entry=p.locator('#sw-next-settings')
  const dialog=p.locator('dialog.settings[open]')
  const font=dialog.getByRole('slider',{name:'正文字号'})
  await once(entry)
  const saved=await font.inputValue()
  await font.fill(saved==='135'?'125':'135')
  await restore('unsaved settings')
  await once(entry)
  assert.equal(await font.inputValue(),saved)
  await once(dialog.getByText('取消',{exact:true}))
  await dialog.waitFor({state:'hidden'})
  await enterReader(p)
  await once(p.locator('.reader-tools').getByText('回看',{exact:true}))
  await p.getByRole('dialog',{name:'阅读回看'}).waitFor()
  await restore('immersive reading and history')
  await readingCycle(p,true)
  return clean
}

// Sample the same bedroom after a load and outside the timed section.
// CDP totals include native game and partner resources as well as this UI.
export async function metrics(raw:Page){
  const cdp=await raw.context().newCDPSession(raw)
  await cdp.send('Performance.enable')
  async function sample(){
    await cdp.send('HeapProfiler.collectGarbage')
    const {metrics}=await cdp.send('Performance.getMetrics')
    const total=(name:string)=>{
      const m=metrics.find(v=>v.name===name)
      assert.ok(m,name)
      return m.value
    }
    const group='next-stability'
    const listeners:number[]=[]
    try{
      for(const expression of ['window','document','document.body','document.querySelector("#passages")','document.querySelector("#ui-bar")']){
        const {result}=await cdp.send('Runtime.evaluate',{expression,objectGroup:group})
        assert.ok(result.objectId)
        const list=await cdp.send('DOMDebugger.getEventListeners',{objectId:result.objectId})
        listeners.push(list.listeners.length)
      }
    }finally{
      await cdp.send('Runtime.releaseObjectGroup',{objectGroup:group})
    }
    const live=await raw.evaluate(()=>{
      const all=[...document.querySelectorAll('*')]
      for(const node of all){
        if(node.shadowRoot)all.push(...node.shadowRoot.querySelectorAll('*'))
      }
      const count=(name:string)=>all.filter(n=>n.localName===name).length
      // One jQuery dispatch listener can retain many callbacks. Count the
      // delegated entries and the Loader's log separately from CDP totals.
      const events=Reflect.get(window,'jQuery')?._data?.(document,'events')
      const wardrobeHandlers=events ? events.mousedown?.filter((v:{selector?:string})=>v.selector==='.wardrobe-action a').length??0 : null
      const logs=Reflect.get(window,'modModLoadController')?.logRecordBeforeAnyLogHookRegister
      return {live:all.length,images:count('img'),canvases:count('canvas'),styles:count('style'),dialogs:count('dialog'),
        wardrobeHandlers,logEntries:Array.isArray(logs)?logs.length:null}
    })
    return {...live,listeners,documents:total('Documents'),nodes:total('Nodes'),
      events:total('JSEventListeners'),heapMiB:Math.round(total('JSHeapUsedSize')/104857.6)/10}
  }
  return {sample,close:()=>cdp.detach()}
}

const median=(values:number[])=>{
  const ordered=[...values].sort((a,b)=>a-b)
  return Math.round((ordered[Math.floor((ordered.length-1)/2)]!+ordered[Math.floor(ordered.length/2)]!)/2)
}

// Both drivers use the same 20 iterations at 1280 × 800. Elapsed times
// include the input driver, native transitions and actionability waits.
export async function checkStability(p:Page,raw:Page,report:Report,rounds=20,start:'empty'|'cards'='empty',profile:SocialProfile='mixed'){
  assert.ok(Number.isInteger(rounds)&&rounds>0&&rounds<=20)
  assert.deepEqual(await p.evaluate(()=>[innerWidth,innerHeight]),[1280,800])
  if(start==='cards')return checkSaveCards(p,report,run)
  const owner=await makeInventory(p)
  const cycle=await saveCycle(p,owner)
  try{await run(cycle)}finally{await cycle.close()}

  async function run(cycle:Cycle){
    const clean=await recovery(p,cycle,report)
    const probe=await metrics(raw)
    try{
      const samples:Awaited<ReturnType<typeof probe.sample>>[]=[]
      const checkpoint=async(i:number)=>{
        const row=await probe.sample()
        report('Snapshot '+JSON.stringify({i,...row}))
        if(i)samples.push(row)
        return row
      }
      const times:Record<string,number[]>={}
      const weatherModes:Awaited<ReturnType<typeof climate>>[]=[]
      async function phase<T>(key:string,fn:()=>Promise<T>){
        const start=performance.now()
        const result=await fn()
        const values=times[key]??=[]
        values.push(Math.round(performance.now()-start))
        return result
      }
      const phases=['save','shop','wardrobe','social','journal','settings','history','weather','modules','fight','load']
      const counts=await cycle.stats()
      let socialErrors=0
      await clean()
      const baseline=await checkpoint(0)
      for(let i=1;i<=rounds;i++){
        const start=await cycle.stats()
        const ms=performance.now()
        await phase('save',()=>cycle.save())
        await phase('shop',async()=>{
          await shop(p)
          await play(p,'Bedroom')
          await p.locator('#passage-bedroom:not(.passage-out)').waitFor()
          await p.locator('[data-swn-shop]').waitFor({state:'detached'})
        })
        await phase('wardrobe',async()=>{
          await wardrobe(p)
          await leaveWardrobe(p)
        })
        const inspect=await socialCheckpoint(p,profile)
        await phase('social',()=>exerciseOverlay(p,'social','rail',async()=>{
          socialErrors+=(await inspect()).errors
        },once))
        await phase('journal',()=>exerciseOverlay(p,'journal','rail',undefined,once))
        await phase('settings',async()=>{
          const entry=p.locator('#sw-next-settings')
          await once(entry)
          const dialog=p.locator('dialog.settings[open]')
          await once(dialog.getByText('界面外观',{exact:true}))
          await once(dialog.getByText('取消',{exact:true}))
          await dialog.waitFor({state:'hidden'})
          assert.ok(await entry.evaluate(n=>n.matches(':focus')))
        })
        await phase('history',()=>readingCycle(p))
        const weatherMode=await phase('weather',()=>climate(p,i))
        weatherModes.push(weatherMode)
        await phase('modules',()=>moduleCycle(p))
        await phase('fight',()=>fight(p))
        await phase('load',()=>cycle.load('direct'))
        const elapsed=Math.round(performance.now()-ms)
        await clean()
        const end=await cycle.stats()
        const displays=end.displays-start.displays
        assert.deepEqual([end.saves-counts.saves,end.details-counts.details,displays],[i,i,9])
        const durations=Object.fromEntries(phases.map(k=>[k,times[k]!.at(-1)]))
        report('Iteration '+JSON.stringify({i,elapsed,displays,weatherMode,...durations}))
        if(i===1||i%5===0||i===rounds)await checkpoint(i)
      }
      // An odd five-round window starts with three static visits and ends
      // with three moving visits. Compare only like-for-like work.
      const comparison:Record<string,number[]>={}
      function compare(key:string,values:number[]){
        if(values.length>=10)comparison[key]=[median(values.slice(0,5)),median(values.slice(-5))]
        else report('Samples (ms) '+key+' '+JSON.stringify(values))
      }
      for(const key of phases)if(key!=='weather')compare(key,times[key]!)
      for(const mode of new Set(weatherModes)){
        compare('weather.'+mode,times.weather!.filter((_,i)=>weatherModes[i]===mode))
      }
      report('First/last medians (ms) '+JSON.stringify(comparison))
      const handlers=[baseline,...samples].map(row=>row.wardrobeHandlers)
      if(handlers.some(n=>n===null))report('UNKNOWN: jQuery event data unavailable for wardrobe')
      else if(handlers.at(-1)!>handlers[0]!)report('OPEN: delegated wardrobe mousedown callbacks '+handlers.join(' → '))
      if(socialErrors)report('OPEN: Social / relation-box · setup.loveAlias[T.npcData.nam] is not a function in '+socialErrors+'/'+rounds+' cycles')
      if(profile==='patched')report('Checked social fix in '+rounds+' cycles: named relations visible, alias functions present, no widget errors or added logs')
      // A small fluctuation in a shared WebView is possible. Continuous
      // growth at every post-load checkpoint was the retained-widget bug.
      if(rounds===20){
        for(const key of ['events','live','images','canvases','styles','dialogs','documents'] as const){
          const values=samples.map(row=>row[key])
          assert.ok(!values.every((v,i)=>!i||v>values[i-1]!),key+' kept growing '+values.join(' → '))
        }
      }
      report('Completed '+rounds+' uninterrupted cycles with reading, weather, five modules off and back on, one native write pair and one direct load per cycle')
    }finally{await probe.close()}
  }
}
