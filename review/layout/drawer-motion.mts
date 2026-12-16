import assert from 'node:assert/strict'
import type {Page} from 'playwright'
import {settle} from './desk-settings.mts'

// Use the real department and outfit controls. Only the boundary checks use
// fixed times, so a slow automation client cannot miss a 94 ms reversal.
export async function checkDrawerMotion(page:Page,url:string,enabled=true){
  await page.setViewportSize({width:390,height:700})
  const pane=page.locator('[data-swn-sheet]:popover-open')
  const back=page.locator('[data-swn-return]')
  const rim=page.locator('[data-swn-rim]')
  const wardrobe=page.getByRole('button',{name:'套装详情',exact:true})
  const product=page.locator('.clothing-item').filter({hasText:'航标夹克'})
  async function clear(){
    await settle(page)
    assert.equal(await page.locator('[data-swn-return],[data-swn-sheet],:popover-open,#ui-bar[inert],#passages [inert]').count(),0)
  }
  for(const route of ['shop','wardrobe']){
    const shop=route==='shop'
    const trigger=shop?product:wardrobe
    const origin=shop?product.locator('a'):wardrobe
    const visits=()=>page.locator('#log').textContent()
    await page.emulateMedia({reducedMotion:'no-preference'})
    await page.goto(url+'?'+route)
    await trigger.tap()
    await pane.waitFor()
    await back.press('Escape')
    await clear()
    assert.ok(await origin.evaluate(n=>n.matches(':focus')))
    await rim.waitFor({state:'detached'})

    // Start in one task and flush only microtasks, including the page
    // observer. Check the very first state without sleeping or polling.
    const result=await trigger.evaluate(async el=>{
      if(!(el instanceof HTMLElement))throw Error('missing native trigger')
      const get=()=>document.querySelector<HTMLElement>('[data-swn-sheet]:popover-open')
      el.click()
      await Promise.resolve()
      const panel=get()
      if(!panel)throw Error('missing panel')
      const track=panel.getAnimations()[0]
      if(!track)return {animated:false}
      const duration=Number(track.effect!.getTiming().duration)
      const style=(node:Element)=>getComputedStyle(node).translate
      track.pause()
      track.currentTime=.8*duration
      const entered=style(panel)
      const inFocus=panel.querySelector('[data-swn-return]')===document.activeElement
      panel.querySelector<HTMLButtonElement>('[data-swn-return]')!.click()
      await Promise.resolve()
      await Promise.resolve()
      const edge=document.querySelector<HTMLElement>('[data-swn-rim]')
      if(!edge)throw Error('missing visual exit')
      const hit=document.elementFromPoint(innerWidth/2,Math.max(0,edge.getBoundingClientRect().top+8))
      const released=!get() && !document.querySelector('#ui-bar[inert],#passages [inert]') &&
        edge.getAttribute('aria-hidden')==='true' && edge.tabIndex<0 && !edge.childNodes.length &&
        getComputedStyle(edge).pointerEvents==='none' &&
        !!hit && !edge.contains(hit)
      const reversed=edge.getAnimations()[0]===track && track.playbackRate<0 &&
        Math.round(duration/-track.playbackRate)===94 && style(edge)===entered
      track.pause()
      track.currentTime=.48*duration
      const exiting=style(edge)
      const source=el.isConnected?el:
        [...document.querySelectorAll<HTMLElement>('.clothing-item')].find(n=>n.textContent.includes('航标夹克'))!
      source.click()
      await Promise.resolve()
      await Promise.resolve()
      const next=get()
      const resumed=!!next && !edge.isConnected && next.getAnimations()[0]===track &&
        track.playbackRate>0 && style(next)===exiting && entered!==exiting
      return {animated:true,duration,inFocus,released,reversed,resumed}
    })
    if(enabled){
      assert.deepEqual(result,{animated:true,duration:156,inFocus:true,released:true,reversed:true,resumed:true},route)
      await pane.evaluate(n=>Promise.allSettled(n.getAnimations().map(a=>a.finished)))
      assert.equal(await pane.evaluate(n=>n.getAnimations().length),0)
      assert.equal(await visits(),shop?'选看 3　试穿 0':'换装 0 次')
    }else assert.deepEqual(result,{animated:false})
    await back.tap()
    await clear()
    assert.ok(await origin.evaluate(n=>n.matches(':focus')))
    await rim.waitFor({state:'detached'})
    // A separate physical tap must reach the list even during the visual
    // exit. Do not put a locator retry between the two inputs.
    const picked=await trigger.boundingBox()
    assert.ok(picked)
    const tap=()=>page.touchscreen.tap(picked.x+picked.width/2,picked.y+picked.height/2)
    const times=process.argv.includes('--input-stress')?8:1
    const before=enabled?3:2
    await tap()
    for(let i=0;i<times;i++){
      await pane.evaluate(n=>Promise.allSettled(n.getAnimations().map(a=>a.finished)))
      const close=await back.boundingBox()
      assert.ok(close)
      await page.touchscreen.tap(close.x+close.width/2,close.y+close.height/2)
      await tap()
      await pane.waitFor()
      assert.ok(await back.evaluate(n=>n.matches(':focus')))
    }
    assert.equal(await visits(),shop?'选看 '+(before+1+times)+'　试穿 0':'换装 0 次')
    await page.keyboard.press('Escape')
    await clear()
    await page.emulateMedia({reducedMotion:'reduce'})
    await trigger.tap()
    assert.equal(await pane.evaluate(n=>n.getAnimations().length),0)
    await page.touchscreen.tap(12,10)
    await clear()
    assert.equal(await rim.count(),0)
    assert.ok(await origin.evaluate(n=>n.matches(':focus')))
    await page.emulateMedia({reducedMotion:'no-preference'})
    await trigger.tap()
    await pane.waitFor()
    if(shop){
      // Trying on an item repaints the same task. Don't replay its entrance.
      await page.locator('.try-button').tap()
      assert.equal(await pane.evaluate(n=>n.getAnimations().length),0,'try-on replayed the entrance')
      assert.match((await visits())!,/试穿 1$/)
    }
    await pane.evaluate(n=>Promise.allSettled(n.getAnimations().map(a=>a.finished)))
    await back.evaluate(n=>(n as HTMLElement).click())
    if(enabled){
      await page.evaluate(()=>document.dispatchEvent(new Event(':passageinit')))
      assert.equal(await rim.count(),0)
    }
    await clear()
  }
  await page.goto(url+'?shop')
  await page.evaluate(()=>Object.defineProperty(Element.prototype,'animate',{value:undefined,configurable:true}))
  await product.tap()
  await back.tap()
  await clear()
  assert.equal(await rim.count(),0)
  assert.ok(await product.locator('a').evaluate(n=>n.matches(':focus')))
}
