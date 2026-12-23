import assert from 'node:assert/strict'
import type {Page} from 'playwright'
import {prepareTabbed} from './overlay-edges.mts'
import {settle} from './desk-settings.mts'

export async function checkJumpEdges(p:Page,url:string){
  await p.setViewportSize({width:1280,height:800})
  await p.goto(url+'?rail')
  await p.locator('#ui-bar[data-sw-next]').waitFor()
  if(await p.locator('#ui-bar.stowed').count())await p.locator('#ui-bar-toggle').click()
  await prepareTabbed(p)
  await p.emulateMedia({reducedMotion:'reduce'})
  await p.locator('#overlayButtons button').filter({hasText:'社交'}).click()
  const area=p.locator('#customOverlayContent')
  const bar=p.locator('#customOverlay [data-swn-jumps]')
  const set=async(long:boolean)=>{
    await area.evaluate((el,fill)=>{
      el.innerHTML='<h3>交接</h3><p></p><h3>航标</h3><h3 hidden>隐藏标题</h3><p></p>'
      if(fill)for(const row of el.querySelectorAll('p'))row.textContent='港口观测记录。'.repeat(420)
    },long)
    await settle(p)
  }
  try{
    await set(true)
    await bar.waitFor()
    assert.equal(await bar.locator('button').count(),3)
    const target=bar.getByText('航标')
    await target.tap()
    assert.ok(await area.evaluate(n=>n.scrollTop>200))
    await bar.getByText('回顶').tap()
    assert.equal(await area.evaluate(n=>n.scrollTop),0)
    const old=await target.elementHandle()
    await old!.evaluate(b=>{
      const heading=document.querySelectorAll('#customOverlayContent h3')[1]!
      heading.replaceWith(heading.cloneNode(true))
      if(b instanceof HTMLButtonElement)b.click()
    })
    await settle(p)
    assert.equal(await area.evaluate(n=>n.scrollTop),0)
    await set(false)
    await bar.waitFor({state:'detached'})
    await set(true)
    await bar.waitFor()
    await bar.evaluate(el=>el.closest('#customOverlay')!.lastElementChild!.before(el.cloneNode(true)))
    await settle(p)
    assert.equal(await p.locator('#passages[data-swn-window]').count(),0)
    // Only the foreign clone remains, and calling a retired button does nothing.
    assert.equal(await bar.count(),1)
    await old!.evaluate(b=>{if(b instanceof HTMLButtonElement)b.click()})
    assert.equal(await area.evaluate(n=>n.scrollTop),0)
    await old!.dispose()
    await bar.evaluate(el=>el.remove())
    await bar.waitFor()
    await p.locator('.customOverlayClose').click()
    await bar.waitFor({state:'detached'})
  }finally{await p.emulateMedia({reducedMotion:'no-preference'})}
}
