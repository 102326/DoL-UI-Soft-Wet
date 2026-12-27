// Called only by the disposable Chrome context in loader-test. Use the
// game's own empty IndexedDB slots, never overwrite or clear a slot.
import assert from 'node:assert/strict'
import type {Page} from 'playwright'
import {enterReader} from './immersion.mts'
import {inspectHistory} from './history.mts'
import {bedroom} from './native-clothes.mts'

async function snapshot(p:Page){
  return p.evaluate(()=>{
    const state=Reflect.get(window,'SugarCube').State
    const v=state.variables
    return {page:state.passage,location:v.location,money:v.money,time:v.timeStamp,
      worn:v.worn.upper.name,first:v.wardrobe.upper[0].name}
  })
}

async function slots(p:Page,title:boolean,used:number){
  const entry=p.locator(title?'#startCaption button':'#overlayButtons button').filter({hasText:/^存档$/})
  await entry.tap()
  const list=p.locator('#customOverlay[data-overlay=saves] #saveList > #saves-list-container')
  const enhanced=await p.locator('#sw-next-settings').count()>0
  if(enhanced){
    const cards=p.locator('[data-swn-saves]')
    await cards.waitFor()
    if(title)assert.ok(await cards.locator('.swn-create').isDisabled())
    await cards.getByRole('button',{name:'原始布局'}).click()
  }
  await list.waitFor()
  assert.ok(await p.evaluate(()=>Reflect.get(window,'idb').active &&
    !Reflect.get(window,'SugarCube').State.variables.ironmanmode))
  const row=(slot:number)=>list.locator('.savesListRow').filter({
    has:p.locator('.saveId').filter({hasText:new RegExp('^'+slot+'$')})
  })
  const load=(slot:number)=>row(slot).getByRole('button',{name:'读取',exact:true})
  for(const slot of [1,2,3]){
    assert.equal(await load(slot).isEnabled(),slot<=used)
    assert.equal(await row(slot).locator('.deleteButton').isEnabled(),slot<=used)
    assert.equal(!!(await row(slot).locator('.datestamp').textContent())!.trim(),slot<=used)
  }
  await p.setViewportSize({width:320,height:480})
  const slot=title?used:used+1
  const button=title?load(slot):row(slot).getByRole('button',{name:'保存',exact:true})
  await button.scrollIntoViewIfNeeded()
  if(enhanced){
    assert.equal(await p.locator('#passages').getAttribute('data-swn-window'),'saves')
    assert.ok(await row(slot).evaluate(n=>{
      const pane=n.closest('#customOverlayContent')!
      return pane.scrollWidth<=pane.clientWidth+1 && [...n.querySelectorAll('button')].every(b=>{
        const r=b.getBoundingClientRect()
        return r.width>=44 && r.height>=44
      })
    }),'save, load and delete targets fit the narrow window')
  }
  // The native save panel is a descendant of the incoming passage.
  // Its opacity transition temporarily puts even z-index 999 below #ui-bar.
  await p.waitForFunction(()=>{
    const panel=document.querySelector('#customOverlay[data-overlay=saves]')
    const scene=panel?.closest('.passage')
    return !!panel && (!scene || getComputedStyle(scene).opacity==='1')
  },undefined,{timeout:2000})
  const obstruction=await button.evaluate(n=>{
    const r=n.getBoundingClientRect()
    const hit=document.elementFromPoint(r.x+r.width/2,r.y+r.height/2)
    if(!n.contains(hit))return {
      box:[r.x,r.y,r.width,r.height], viewport:[innerWidth,innerHeight],
      hit:hit && [hit.localName,hit.id,hit.className], ancestor:hit?.closest('[id]')?.id
    }
  })
  assert.ok(!obstruction,'slot action must be unobstructed '+JSON.stringify({enhanced,title,slot,obstruction}))
  const hits=await button.evaluateHandle(n=>{
    let count=0
    n.addEventListener('click',()=>count++,true)
    return ()=>count
  })
  await button.tap()
  await list.waitFor({state:'hidden'})
  assert.equal(await hits.evaluate(read=>read()),1)
  await hits.dispose()
  await p.locator('#passage-bedroom').waitFor()
  assert.equal(await p.locator('.error,.saveMenuConfirm,[data-swn-window]').count(),0)
  await p.setViewportSize({width:1280,height:800})
}

async function changeShirt(p:Page){
  await p.locator('#passage-bedroom a[data-passage=Wardrobe]').click()
  await p.locator('#wardrobeLinks a').filter({hasText:/^\s*上装\s*$/}).click()
  if(await p.locator('#sw-next-settings').count()){
    await p.locator('[data-swn-inventory] article').filter({hasText:'校服衬衫'}).getByRole('button',{name:'穿上'}).click()
  }else await p.locator('#wardrobeList .wardrobeItem a').filter({hasText:/^\s*校服衬衫\s*$/}).click()
  assert.equal((await snapshot(p)).worn,'school shirt')
  await p.locator('#passage-wardrobe a[data-passage=Bedroom]:visible').click()
  await p.locator('#passage-bedroom').waitFor()
  return snapshot(p)
}

export async function checkSaves(first:Page,title:(action:'native'|'install'|'next'|'remove')=>Promise<Page>,
  report:(s:string)=>void){
  await bedroom(first)
  const start=await snapshot(first)
  assert.deepEqual(start,{page:'Bedroom',location:'home',money:500,time:0,worn:'sundress',first:'school shirt'})
  await slots(first,false,0)
  const native=await title('native')
  await slots(native,true,1)
  assert.deepEqual(await snapshot(native),start)
  const end=await changeShirt(native)
  assert.deepEqual(end,{...start,worn:'school shirt',first:'pyjama shirt'})
  report('IndexedDB: native bedroom saved to empty slot 1, restored from title and changed shirt')
  const next=await title('install')
  await slots(next,true,1)
  assert.deepEqual(await snapshot(next),start)
  assert.deepEqual(await changeShirt(next),end)
  await slots(next,false,1)
  report('Same slot with Next: matching start and end, saved changed outfit to empty slot 2 at 320 px')
  for(const action of ['next','remove'] as const){
    const fresh=await title(action)
    await slots(fresh,true,2)
    assert.deepEqual(await snapshot(fresh),end)
  }
  report('Slot 2 restored in fresh tabs with Next and after removal. Slot 1 populated, slot 3 still empty')
}

export async function checkSessionSignals(p:Page,report:(s:string)=>void){
  const events=await p.evaluateHandle(()=>{
    const $=Reflect.get(window,'jQuery')
    const game=Reflect.get(window,'SugarCube')
    const {State:state,Save:{onLoad}}=game
    const seen:string[]=[]
    let active=state.active,save=state.variables.saveId
    const listener=(ev:Event)=>{
      const id=state.variables.saveId
      seen.push(ev.type+'/'+state.passage+(state.active!==active?'+state':'')+
        (save!==id?Number.isSafeInteger(id)?'+new':'-new':''))
      active=state.active
      save=id
    }
    const names=':passageinit :historyupdate :passageend'
    $(document).on(names,listener)
    const load=()=>seen.push('load')
    onLoad.add(load)
    return {read:()=>seen.splice(0),stop:()=>{onLoad.delete(load);$(document).off(names,listener)}}
  })
  async function expect(expected:string[]){
    assert.deepEqual(await events.evaluate(e=>e.read()),expected)
  }
  const wear=[':passageinit/Bedroom',':historyupdate/Wardrobe+state',':passageend/Wardrobe',
    ':passageinit/Wardrobe',':historyupdate/Bedroom+state',':passageend/Bedroom']
  const loaded=['load',':historyupdate/Bedroom+state',':passageinit/Bedroom',':passageend/Bedroom']
  try{
    await bedroom(p)
    const start=await snapshot(p)
    await expect([':passageinit/Start',':historyupdate/Start2+state',':passageend/Start2+new',
      ':passageinit/Start2',':historyupdate/Orphanage Intro+state',':passageend/Orphanage Intro',
      ':passageinit/Orphanage Intro',':historyupdate/Bedroom+state',':passageend/Bedroom'])
    report('New game: first numeric save ID at Start2 passage end, retained into Bedroom')
    await slots(p,false,0)
    await expect([])
    const changed=await changeShirt(p)
    await expect(wear)
    const history=await inspectHistory(p)
    assert.ok(history>0)
    assert.deepEqual(await snapshot(p),changed)
    const entry=p.locator('#overlayButtons button').filter({hasText:/^存档$/})
    const list=p.locator('#customOverlayContent [data-swn-saves]')
    const close=p.locator('#customOverlay .customOverlayClose')
    await entry.click()
    await list.waitFor()
    await close.click()
    await list.waitFor({state:'hidden'})
    assert.deepEqual(await snapshot(p),changed)
    await expect([])
    await entry.click()
    await list.waitFor()
    const first=list.locator('article[data-slot="1"]')
    const ask=p.locator('#saveList > ul.buttons label').filter({hasText:/^读取$/}).locator('input')
    if(!await ask.isChecked())await ask.click()
    const load=first.getByRole('button',{name:'读取',exact:true})
    const confirm=p.locator('#saveList .saveBorder > input.saveMenuConfirm')
    await load.click()
    await confirm.waitFor()
    await p.locator('#saveList .saveBorder > button.saveMenuConfirm').click()
    await load.waitFor()
    assert.deepEqual(await snapshot(p),changed)
    await expect([])
    const failure=await p.evaluate(async()=>{
      const idb=Reflect.get(window,'idb')
      const rows=await idb.getSaveDetails()
      if(rows.length!==1||rows[0].slot!==1)throw Error('Only the disposable slot expected')
      try{return String(await idb.loadState(3))}catch{return 'rejected'}
    })
    assert.deepEqual(await snapshot(p),changed)
    assert.equal(failure,'false')
    await expect([])
    await close.click()
    await list.waitFor({state:'hidden'})
    assert.equal(await inspectHistory(p),history)
    await entry.click()
    await list.waitFor()
    report('Open/close, cancelled load and failed empty-slot load keep current history and reading drawer')
    await load.click()
    await confirm.click()
    await list.waitFor({state:'hidden'})
    await p.waitForFunction(()=>Reflect.get(window,'SugarCube').State.variables.worn.upper.name==='sundress')
    assert.deepEqual(await snapshot(p),start)
    await expect(loaded)
    assert.equal(await inspectHistory(p),0)
    await changeShirt(p)
    await expect(wear)
    await enterReader(p)
    await p.locator('.reader-tools').getByText('回看',{exact:true}).tap()
    const panel=p.getByRole('dialog',{name:'阅读回看'})
    await panel.waitFor()
    assert.ok(await panel.locator('article').count()>0)
    const word=await panel.locator('article > div').first().evaluate(body=>{
      const walker=document.createTreeWalker(body,NodeFilter.SHOW_TEXT)
      for(let n=walker.nextNode();n;n=walker.nextNode()){
        const word=n.textContent?.match(/[\u4e00-\u9fff]{2,5}/)?.[0]
        if(word)return word
      }
    })
    assert.ok(word,'Expected searchable prose in the disposable session')
    await panel.getByRole('button',{name:'查找',exact:true}).tap()
    await panel.getByRole('searchbox').fill(word)
    assert.equal(await panel.locator('article mark').first().textContent(),word)
    await p.evaluate(async()=>{
      const idb=Reflect.get(window,'idb')
      const rows=await idb.getSaveDetails()
      if(rows.length!==1||rows[0].slot!==1)throw Error('Only the disposable slot expected')
      await idb.loadState(1)
    })
    assert.deepEqual(await snapshot(p),start)
    await expect(loaded)
    await panel.waitFor({state:'hidden'})
    assert.equal(await p.locator('[data-swn-immersive],[data-swn-quiet],.reader-tools').count(),0)
    assert.equal(await inspectHistory(p),0)
    report('UI and IDB loads clear history including an active search, close the drawer and release the scroll lock')
  }finally{
    await events.evaluate(e=>e.stop())
    await events.dispose()
  }
}
