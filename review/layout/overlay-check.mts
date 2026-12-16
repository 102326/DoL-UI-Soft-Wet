import assert from 'node:assert/strict'
import type {Page} from 'playwright'
import {exerciseOverlay,surveyOverlays} from './overlay-path.mts'
import {settings,settle} from './desk-settings.mts'
import {checkOverlayChanges,checkTabbedOverlay} from './overlay-edges.mts'

const openProfile=async(p:Page)=>{
  await p.locator('.grip').tap()
  await p.locator('#shortcuts').getByText('角色信息',{exact:true}).tap()
  await p.locator('#passages[data-swn-window=characteristics]').waitFor()
  await settle(p)
}

async function profileLayout(p:Page,font:number,controls:number,solid:boolean){
  const sample=await p.locator('#customOverlayContainer').evaluate(root=>{
    const area=root.querySelector('section')!
    const close=root.querySelector('.customOverlayClose')!
    const box=root.getBoundingClientRect(),c=close.getBoundingClientRect()
    const style=getComputedStyle(root)
    return {
      x:c.x,y:c.y,area:area.clientHeight,
      scroller:area.scrollHeight>area.clientHeight && ['auto','scroll'].includes(getComputedStyle(area).overflowY),
      fits:box.x>=0 && box.y>=0 && box.right<=innerWidth+.5 && box.bottom<=innerHeight+.5 &&
        root.scrollHeight<=root.clientHeight+1 && root.scrollWidth<=root.clientWidth+1 &&
        area.getBoundingClientRect().top>=c.bottom && area.scrollWidth<=area.clientWidth+1,
      hit:c.width>=44 && c.height>=44 && [3,c.width/2,c.width-3].every(x=>
        close.contains(document.elementFromPoint(c.x+x,c.y+c.height/2))),
      font:parseFloat(getComputedStyle(area).fontSize),
      controls:parseFloat(getComputedStyle(area.querySelector('summary')!).fontSize),
      accent:getComputedStyle(area.querySelector('summary')!).color,
      blur:style.backdropFilter,base:style.backgroundColor
    }
  })
  assert.ok(sample.scroller && sample.area>=130 && sample.fits && sample.hit,JSON.stringify(sample))
  assert.ok(Math.abs(sample.font-16*font/100)<.05 && Math.abs(sample.controls-16*controls/100)<.05)
  assert.equal(sample.accent,solid?'rgb(141, 213, 189)':'rgb(143, 201, 252)')
  assert.equal(sample.blur==='none',solid)
  assert.equal(sample.base.startsWith('rgb('),solid)
  return [sample.x,sample.y]
}

async function checkDirectory(p:Page,shot:(name:string)=>Promise<unknown>){
  const article=p.locator('#customOverlay > section')
  const close=p.locator('.customOverlayClose')
  const toggle=p.locator('#ui-bar-toggle')
  const shade=p.locator('[data-swn-shade]')
  const group=p.locator('#overlayButtons')
  const achievement=group.getByText('成就',{exact:true})
  const entries=article.locator('summary:visible')
  const surface=p.locator('#passages')
  await settings(p,120,120)
  await p.setViewportSize({width:390,height:700})
  await p.reload()
  await toggle.tap()
  await shade.waitFor()
  assert.ok(await achievement.isDisabled())
  await exerciseOverlay(p,'social','rail',async()=>{
    await settle(p)
    assert.equal(await surface.getAttribute('data-swn-window'),'social')
    assert.equal(await shade.count(),0)
    const query=article.getByRole('searchbox')
    const top=await close.boundingBox()
    await shot('social-phone')
    await query.fill('小满')
    assert.equal(await entries.count(),2)
    assert.deepEqual(await close.boundingBox(),top)
    await entries.last().tap()
    assert.equal(await article.locator('details[open]').count(),1)
    await query.focus()
    const original=await query.elementHandle()
    assert.ok(original)
    await query.evaluate((n:HTMLInputElement)=>n.setSelectionRange(0,1))
    for(const [width,height] of [[390,408],[844,390],[390,700]] as const){
      await p.setViewportSize({width,height})
      await settle(p)
      assert.ok(await query.evaluate((n:HTMLInputElement,node)=>n===node && n.matches(':focus') &&
        n.value==='小满' && n.selectionStart===0 && n.selectionEnd===1 &&
        n.getBoundingClientRect().height>=44 && n.getBoundingClientRect().bottom<=innerHeight,original))
      assert.equal(await article.locator('details[open]').count(),1)
    }
    await original.dispose()
    await query.fill('无人值班')
    assert.equal(await entries.count(),0)
    await query.fill('')
    assert.equal(await entries.count(),7)
    await entries.last().tap()
    // This summary fits before expansion but its last line would be cut
    // off. A native toggle is queued separately from the click event.
    await p.waitForFunction(()=>{
      const area=document.querySelector('#customOverlay > section')!
      const box=area.getBoundingClientRect()
      const row=area.querySelector('details:last-child[open]')?.getBoundingClientRect()
      return area.scrollTop>0 && row && row.top>=box.top-1 && row.bottom<=box.bottom+1
    })
    assert.deepEqual(await close.boundingBox(),top)
  })
  await shade.waitFor()
  await p.keyboard.press('Escape')
  await shade.waitFor({state:'detached'})
  await p.locator('a[href="#next"]').click()
  await toggle.tap()
  await shade.waitFor()
  assert.ok(await achievement.isEnabled())
  for(const kind of ['journal','feats'] as const){
    await exerciseOverlay(p,kind,'rail',async()=>{
      assert.equal(await surface.getAttribute('data-swn-window'),kind)
      await p.setViewportSize({width:390,height:430})
      await settle(p)
      const before=await close.boundingBox()
      if(kind==='journal'){
        assert.equal(await article.getByText('观测记录',{exact:true}).count(),2)
        await article.getByText('观测记录',{exact:true}).last().tap()
        assert.equal(await article.locator('details[open]').count(),2)
      }
      await entries.last().tap()
      assert.ok(await article.evaluate(n=>n.scrollTop>0 && n.scrollWidth<=n.clientWidth+1))
      assert.deepEqual(await close.boundingBox(),before)
      await p.setViewportSize({width:390,height:700})
      await settle(p)
      await article.evaluate(n=>n.scrollTop=0)
      await shot(kind+'-phone')
    })
    await shade.waitFor()
  }
  await p.keyboard.press('Escape')
  await p.setViewportSize({width:1280,height:800})
  await settle(p)
  if(await p.locator('#ui-bar.stowed').count())await toggle.click()
  await surveyOverlays(p,()=>{})
  await p.reload()
  await settings(p,100,100)
}

export async function checkOverlays(page:Page,shot:(name:string)=>Promise<unknown>){
  await page.setViewportSize({width:1280,height:800})
  await page.reload()
  await checkTabbedOverlay(page)
  for(const [width,height] of [[390,700],[1280,800]] as const){
    await page.setViewportSize({width,height})
    await page.reload()
    await exerciseOverlay(page,'characteristics','tool')
    await exerciseOverlay(page,'journal','tool')
    if(await page.locator('#ui-bar.stowed').count())await page.locator('#ui-bar-toggle').tap()
    await exerciseOverlay(page,'characteristics','rail')
  }
  await settings(page,120,120)
  const profile=page.locator('#customOverlay > section')
  const first=profile.locator('summary').first(),last=profile.locator('summary').last()
  const origin=page.locator('.grip')
  await openProfile(page)
  await first.click()
  assert.equal(await profile.locator('details[open]').count(),1)
  const retained=await first.elementHandle()
  assert.ok(retained)
  for(const [width,height,photo] of [[1280,800,'wide'],[390,700,'phone'],[844,390,'landscape'],[320,480,'']] as const){
    await page.setViewportSize({width,height})
    await settle(page)
    assert.ok(await first.evaluate((n,old)=>n===old && n.parentElement?.hasAttribute('open'),retained))
    const before=await profileLayout(page,120,120,false)
    if(photo)await shot('profile-'+photo)
    const paper=await page.evaluate(()=>scrollY)
    const box=await profile.boundingBox()
    assert.ok(box)
    await page.mouse.move(box.x+box.width/2,box.y+box.height/2)
    await page.mouse.wheel(0,1500)
    await page.waitForFunction(()=>{
      const el=document.querySelector('#customOverlay > section')!
      return el.scrollTop>0 && el.scrollTop+el.clientHeight>=el.scrollHeight-1
    })
    await page.mouse.wheel(0,500)
    await settle(page)
    assert.equal(await page.evaluate(()=>scrollY),paper)
    assert.deepEqual(await profileLayout(page,120,120,false),before)
    await last.tap()
    assert.ok(await last.evaluate(n=>n.parentElement?.hasAttribute('open')))
    await last.tap()
    await profile.evaluate(el=>{el.scrollTop=0})
    await settle(page)
  }
  await retained.dispose()
  await page.keyboard.press('Escape')
  await origin.waitFor()
  assert.ok(await origin.evaluate(e=>e.matches(':focus')))
  assert.equal(await page.locator('[data-swn-window]').count(),0)
  await page.setViewportSize({width:1280,height:800})
  await page.reload()
  await settings(page,150,140,true)
  await page.setViewportSize({width:320,height:480})
  await page.reload()
  await openProfile(page)
  await profileLayout(page,150,140,true)
  await shot('profile-solid')
  const bodyTop=await page.evaluate(()=>scrollY)
  const control=await page.locator('.customOverlayClose').boundingBox()
  const cdp=await page.context().newCDPSession(page)
  try{
    const box=await profile.boundingBox()
    assert.ok(box)
    // During a fling Chrome can consume the next tap to stop scrolling
    // without sending a click. Observe the scroller before starting the drag.
    const scroll=await profile.evaluateHandle(section=>{
      const state={ended:false}
      section.addEventListener('scrollend',()=>{state.ended=true},{once:true})
      return state
    })
    const point=(dy:number)=>({x:box.x+box.width/2,y:box.y+box.height*.82-dy})
    await cdp.send('Input.dispatchTouchEvent',{type:'touchStart',touchPoints:[point(0)]})
    for(const dy of [12,48,98,135,150,152]){
      await cdp.send('Input.dispatchTouchEvent',{type:'touchMove',touchPoints:[point(dy)]})
    }
    await cdp.send('Input.dispatchTouchEvent',{type:'touchEnd',touchPoints:[]})
    await page.waitForFunction(()=>document.querySelector('#customOverlay > section')!.scrollTop>0)
    await page.waitForFunction(state=>state.ended,scroll)
    await scroll.dispose()
    assert.equal(await page.evaluate(()=>scrollY),bodyTop)
    assert.deepEqual(await page.locator('.customOverlayClose').boundingBox(),control)
  }finally{await cdp.detach()}
  await page.locator('.customOverlayClose').tap()
  await origin.waitFor()
  assert.ok(await origin.evaluate(e=>e.matches(':focus')))
  await page.setViewportSize({width:1280,height:800})
  await page.reload()
  await settings(page,100,100)
  await checkDirectory(page,shot)
  await checkOverlayChanges(page)
}
