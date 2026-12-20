import assert from 'node:assert/strict'
import type {Locator} from 'playwright'
import {dragUp} from './input-check.mts'

// A locator click would scroll the target into view. Use the coordinates
// available to a player after each gesture, including for the close button.
async function point(item:Locator){
  return item.evaluate(el=>{
    const r=el.getBoundingClientRect(),x=r.x+r.width/2,y=r.y+r.height/2
    const hit=el.contains(document.elementFromPoint(x,y))
    return {x,y,hit,top:r.top,bottom:r.bottom,width:r.width,height:r.height}
  })
}

// Check the original buttons only. Never exercise a destructive row action.
async function targets(items:Locator){
  const boxes=await items.evaluateAll(ns=>ns.map(n=>{
    const r=n.getBoundingClientRect()
    const hit=document.elementFromPoint(r.left+r.width/2,r.top+r.height/2)
    return {name:n.id||n.className,width:r.width,height:r.height,
      hit:n.contains(hit)||n.matches(':disabled'),spill:n.scrollWidth-n.clientWidth}
  }))
  assert.ok(boxes.length)
  for(const b of boxes)assert.ok(b.width>=44 && b.height>=44 && b.hit && b.spill<=1,JSON.stringify(b))
}

async function tools(panel:Locator){
  const page=panel.page()
  const button=panel.locator('#modHubManagerToolsBtn')
  const menu=page.locator('body > #modHubManagerToolsMenu')
  await targets(button)
  await button.tap()
  await menu.waitFor()
  await targets(menu.locator('button:visible'))
  assert.ok(await menu.locator('.modhub-manager-tool-action').first().evaluate(n=>n.matches(':focus')))
  await page.keyboard.press('ArrowRight')
  assert.equal(await menu.locator('button.modhub-manager-tool-pin:focus').count(),1)
  await page.keyboard.press('Escape')
  await menu.waitFor({state:'hidden'})
  assert.ok(await button.evaluate(n=>n.matches(':focus')))
  await page.keyboard.press('ArrowUp')
  await menu.waitFor()
  assert.ok(await menu.locator('.modhub-manager-tool-action').last().evaluate(n=>n.matches(':focus')))
  await page.keyboard.press('Escape')
  await menu.waitFor({state:'hidden'})
  assert.ok(await button.evaluate(n=>n.matches(':focus')))
  assert.ok((await point(button)).hit)
}

async function advance(area:Locator){
  // Never start a gesture on an install, delete, toggle or drag control.
  const before=await area.evaluate(el=>{
    const r=el.getBoundingClientRect()
    const blocked='a,label,button,input,select,summary,[role=button],[draggable=true],.modhub-drag-handle'
    const safe=(x:number,y:number)=>{
      const hit=document.elementFromPoint(x,y)
      return hit && el.contains(hit) && !hit.closest(blocked)
    }
    // Long names change the height of a row. Look on both sides of the
    // list for a patch of plain content, clear of adjacent controls.
    for(let y=r.bottom-20;y>=Math.max(210,r.top+r.height*.60);y-=10){
      for(let x=r.left+16;x<=r.right-16;x+=12){
        if(safe(x,y) && safe(x-6,y) && safe(x+6,y) && safe(x,y-6) && safe(x,y+6))
          return {x,y,offset:el.scrollTop}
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
  await tools(panel)
  assert.equal(await rows.locator('.modhub-item-title').count(),original.length)
  assert.ok(await rows.evaluateAll(ns=>ns.every(n=>{
    const text=n.querySelectorAll('.modhub-item-title,.modhub-item-desc')
    return text.length===2 && [...text].every(t=>t.textContent?.trim() &&
      t.clientHeight && t.scrollHeight<=t.clientHeight+1 && t.scrollWidth<=t.clientWidth+1)
  })),'A mod name or its status is clipped')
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
    assert.ok(input.height>=44 && input.width>=44)
    await targets(area.locator('#modHubBatchToggleBtn'))
    await page.touchscreen.tap(input.x,input.y)
    assert.ok(await field.evaluate(n=>document.activeElement===n))
    await page.keyboard.insertText('SoftWetNext')
    await rows.nth(1).waitFor({state:'hidden'})
    assert.equal(await rows.count(),1)
    assert.match((await entries())[0]!,/SoftWetNext/)
    assert.equal(await field.inputValue(),'SoftWetNext')
    // A visible row can be entirely below the scroller's bottom edge.
    // Check before touching Clear or letting a locator scroll the panel.
    await page.waitForFunction(()=>{
      const area=document.querySelector('#customOverlayContent')!.getBoundingClientRect()
      const field=document.querySelector('#modHubManagerSearch')!
      const row=[...document.querySelectorAll('#modHubModManageContainer .modhub-list > li.modhub-item')]
        .find(n=>n.getClientRects().length)?.getBoundingClientRect()
      return row && field===document.activeElement && field.getBoundingClientRect().top>=area.top-1 &&
        row.bottom<=area.bottom+1
    })
    assert.ok((await point(rows.first())).hit && (await point(field)).hit,'Filtered result or field covered')
    const reset=await point(clear)
    await targets(clear)
    await page.touchscreen.tap(reset.x,reset.y)
    await rows.nth(original.length-1).waitFor()
    assert.equal(await field.inputValue(),'')
    await reveal(rows.last())
    const actions=rows.last().locator('.modhub-btn-group > button:visible')
    assert.ok(await actions.count()>=4)
    await targets(actions)
    await targets(rows.last().locator('.modhub-drag-handle'))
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
