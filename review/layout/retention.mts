// Use a fresh Chrome context per arm. Keep the same native targets except
// for the first empty save slot. Compare within the same upstream mix.
import assert from 'node:assert/strict'
import type {Page} from 'playwright'
import {makeInventory,once} from './save-cycle.mts'
import {metrics} from './stability.mts'
import {socialCheckpoint,type SocialProfile} from './social-health.mts'

export async function checkRetention(p:Page,active:boolean,report:(s:string)=>void,profile:SocialProfile='mixed'){
  assert.equal(await p.locator('#passages[data-sw-next]').count(),Number(active))
  const owner=await makeInventory(p)
  const panel=p.locator('#customOverlayContainer:not(.hidden) #customOverlay')
  const rail=p.locator('#overlayButtons button')
  const home=p.locator('#passage-bedroom:not(.passage-out)')
  // Keep the probe outside the game state. A Playwright element handle
  // would itself pin the very subtree we are trying to measure.
  const visits=await p.evaluateHandle(()=>{
    const refs:{links:WeakRef<Element>,pane?:WeakRef<Element>}[]=[]
    return {
      capture(){
        const page=document.querySelector('#passage-wardrobe:not(.passage-out)')
        const links=page?.querySelector('#wardrobeLinks')
        const pane=page?.querySelector('[data-swn-inventory]')
        if(!links)throw Error('Missing current wardrobe')
        refs.push({links:new WeakRef(links),pane:pane?new WeakRef(pane):undefined})
        return !!pane
      },
      sample(){
        const retained=(key:'links'|'pane')=>refs.flatMap((v,i)=>{
          const el=v[key]?.deref()
          return el?[{visit:i+1,connected:el.isConnected}]:[]
        })
        return {visits:refs.length,links:retained('links'),pane:retained('pane')}
      }
    }
  })
  const probe=await metrics(p)
  const collect=async(tag:string)=>{
    const sample=await probe.sample()
    report('Retention '+tag+' '+JSON.stringify({...sample,wardrobe:await visits.evaluate(v=>v.sample())}))
    return sample
  }
  const social=async()=>{
    const inspect=await socialCheckpoint(p,profile)
    await once(rail.filter({hasText:/^社交$/}))
    const sample=await inspect()
    await once(panel.locator('.customOverlayClose'))
    await panel.waitFor({state:'hidden'})
    return sample
  }
  const shoppingCentre=async(stage:string)=>{
    await p.evaluate(()=>Reflect.get(window,'SugarCube').Engine.play('Shopping Centre Top'))
    await p.locator('#passage-shopping-centre-top:not(.passage-out)').waitFor()
    const sample=await social()
    report('Shopping Centre Top · social '+stage+' '+JSON.stringify(sample))
    if(sample.errors)report('OPEN: Shopping Centre Top · social / relation-box · setup.loveAlias[T.npcData.nam] is not a function')
    await p.evaluate(()=>Reflect.get(window,'SugarCube').Engine.play('Bedroom'))
    await home.waitFor()
    await p.waitForTimeout(500)
    return sample
  }
  try{
    assert.equal((await shoppingCentre('before load')).errors,0)
    const initial=await collect('start')
    const rows:typeof initial[]=[]
    for(let i=1;i<=20;i++){
      assert.equal((await social()).errors,0,'Fresh social view before loading')
      await once(home.locator('a[data-passage=Mirror]'))
      const mirror=p.locator('#passage-mirror:not(.passage-out)')
      await once(mirror.locator('#mirror > a').filter({hasText:/改变发型/}))
      await mirror.locator('#hairGridSides').waitFor()
      await once(mirror.locator('#mirror > a').filter({hasText:/返回$/}))
      await once(mirror.locator('a[data-passage=Bedroom]:visible').filter({hasText:/^\s*(?:\(\d+\)\s*)?离开\s*$/}))
      await once(home.locator('a[data-passage=Wardrobe]'))
      await p.locator('#wardrobeLinks').waitFor()
      if(active)await p.locator('[data-swn-inventory]').waitFor()
      assert.equal(await visits.evaluate(v=>v.capture()),active)
      await once(p.locator('#passage-wardrobe a[data-passage=Bedroom]:visible'))
      await home.waitFor()
      await p.waitForTimeout(350)
      if(i===1||i%5===0)rows.push(await collect('clean-'+i))
    }
    const last=rows.at(-1)!
    assert.equal(last.logEntries,initial.logEntries)
    for(const row of rows){
      for(const key of ['documents','styles','images','canvases','dialogs'] as const)assert.equal(row[key],rows[0]![key],key)
    }
    // A single synthetic slot, never overwrite or load an existing save.
    await once(rail.filter({hasText:/^存档$/}))
    const slot=panel.locator('#saveList .savesListRow').filter({has:p.locator('.saveId').filter({hasText:/^1$/})})
    await slot.waitFor({state:'attached'})
    const write=active?panel.locator('[data-swn-saves] article[data-slot="1"]').getByRole('button',{name:'保存',exact:true}):
      slot.locator('.saveButton button').first()
    assert.ok(await p.evaluate(async o=>{
      const db=Reflect.get(window,'idb'),g=Reflect.get(window,'SugarCube'),v=g.State.variables
      return !v.ironmanmode&&v.saveId===o.id&&v.saveName===o.name&&db.active&&!db.lock&&
        !g.Save.slots.count()&&!(await db.getSaveDetails()).length
    },owner))
    await once(write)
    await panel.waitFor({state:'hidden'})
    await p.evaluate(async o=>{
      const db=Reflect.get(window,'idb'),rows=await db.getSaveDetails(),item=rows[0]
      if(db.lock||rows.length!==1||item.slot!==1||item.data.metadata?.saveName!==o.name||item.data.metadata?.saveId!==o.id)
        throw Error('Unexpected slot after the first save')
      await db.loadState(1)
    },owner)
    await home.waitFor()
    await p.waitForTimeout(500)
    await collect('loaded')
    const after=[]
    for(let i=1;i<=10;i++){
      const s=await social()
      after.push(s)
      if(i===1||i===5||i===10)await collect('reopen-'+i)
    }
    report('Social after one load '+JSON.stringify(after))
    // Include a settled reading so an in-flight fade cannot masquerade
    // as retained listeners in the paired measurements.
    await p.waitForTimeout(1200)
    await collect('settled')
    const retired=await visits.evaluate(v=>v.sample())
    assert.equal(retired.visits,20)
    if(retired.pane.length)report('OPEN: wardrobe panels still reachable after load and GC. Inspect retaining paths before attribution.')
    if(after.some(s=>s.errors))report('OPEN: Social renders an error after load. Compare the matching control before attribution.')
    await shoppingCentre('after load')
  }finally{await Promise.all([visits.dispose(),probe.close()])}
}
