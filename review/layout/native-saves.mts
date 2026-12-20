// Called only by the disposable Chrome context in loader-test. Use the
// game's own empty IndexedDB slots, never overwrite or clear a slot.
import assert from 'node:assert/strict'
import type {Page} from 'playwright'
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
  const enhanced=await p.locator('#sw-next-settings').count()>0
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
  await p.locator('#wardrobeList .wardrobeItem a').filter({hasText:/^\s*校服衬衫\s*$/}).click()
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
