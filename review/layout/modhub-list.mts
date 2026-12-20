import assert from 'node:assert/strict'
import type {Locator} from 'playwright'
import {dragUp} from './input-check.mts'

// A locator click would scroll the target into view. Use the coordinates
// available to a player after each gesture, including for the close button.
async function point(item:Locator){
  return item.evaluate(el=>{
    const r=el.getBoundingClientRect(),x=r.x+r.width/2,y=r.y+r.height/2
    const hit=el.contains(document.elementFromPoint(x,y))
    return {x,y,hit,top:r.top,bottom:r.bottom}
  })
}

async function advance(area:Locator){
  // Never start a gesture on an install, delete, toggle or drag control.
  const before=await area.evaluate(el=>{
    const r=el.getBoundingClientRect()
    for(const fraction of [.82,.74,.68]){
      for(const inset of [23,32,14,r.width/2]){
        const x=r.left+inset,y=r.top+r.height*fraction
        const hit=document.elementFromPoint(x,y)
        if(hit && el.contains(hit) && !hit.closest('a,label,button,input,select,summary,[role=button],[draggable=true],.modhub-drag-handle')){
          return {x,y,offset:el.scrollTop}
        }
      }
    }
  })
  assert.ok(before,'No safe start point for a vertical swipe')
  await dragUp(area,before)
  assert.ok(await area.evaluate(n=>n.scrollTop)>before.offset,'The management list did not advance')
}

export async function checkInstalledMods(panel:Locator){
  const page=panel.page()
  const area=panel.locator('#customOverlayContent')
  const field=area.locator('#modHubManagerSearch')
  const clear=area.locator('#modHubManagerSearchClear')
  const rows=area.locator('#modHubModManageContainer .modhub-list > li.modhub-item:visible')
  const close=panel.locator('button.customOverlayClose')
  const entries=()=>rows.evaluateAll(items=>items.map(n=>(n as HTMLElement).innerText.trim()))
  await rows.filter({hasText:'SoftWetNext'}).waitFor()
  const original=await entries()
  assert.ok(original.length>1)
  const scroll=await page.evaluate(()=>scrollY)
  const clicks=await panel.evaluateHandle(n=>{
    const log:string[]=[]
    const record=(e:Event)=>{
      const target=e.target as Element
      const control=target.closest('input,button')
      log.push(control?.id||target.localName)
    }
    n.addEventListener('click',record,true)
    return {log,stop:()=>n.removeEventListener('click',record,true)}
  })
  let swipes=0
  try{
    async function reveal(target:Locator){
      for(;;){
        const item=await point(target)
        const bounds=await point(area)
        if(item.hit && item.top>=bounds.top-1 && item.bottom<=bounds.bottom+1)return item
        assert.ok(item.bottom>bounds.bottom && swipes<original.length+3,JSON.stringify({item,bounds,swipes}))
        await advance(area)
        swipes++
        assert.ok((await point(close)).hit,'Manager close control is covered')
      }
    }
    const input=await reveal(field)
    await page.touchscreen.tap(input.x,input.y)
    assert.ok(await field.evaluate(n=>document.activeElement===n))
    await page.keyboard.insertText('SoftWetNext')
    await rows.nth(1).waitFor({state:'hidden'})
    assert.equal(await rows.count(),1)
    assert.match((await entries())[0]!,/SoftWetNext/)
    assert.equal(await field.inputValue(),'SoftWetNext')
    const reset=await point(clear)
    assert.ok(reset.hit,'Search clear control is covered')
    await page.touchscreen.tap(reset.x,reset.y)
    await rows.nth(original.length-1).waitFor()
    assert.equal(await field.inputValue(),'')
    await reveal(rows.last())
    assert.ok(swipes>1)
    assert.deepEqual(await entries(),original)
    assert.deepEqual(await clicks.evaluate(c=>c.log),['modHubManagerSearch','modHubManagerSearchClear'])
    assert.ok(await area.evaluate(n=>n.scrollWidth<=n.clientWidth+1))
    assert.equal(await page.evaluate(()=>scrollY),scroll)
    assert.equal(await page.locator('#ui-bar.stowed').count(),0)
    return {count:original.length,swipes}
  }finally{
    await clicks.evaluate(c=>c.stop())
    await clicks.dispose()
  }
}
