import {checkSaveEdges} from './save-edges.mts'
import {checkSettingsSearch} from './settings-search.mts'
import {checkFeedback} from './feedback.mts'
import {checkDiagnostics} from './diagnostics.mts'
import {checkShelfEdges} from './shelf-edges.mts'
import {appearanceNext} from './appearance-next.mts'
import {checkModules} from './modules.mts'
import {checkPosition} from './position.mts'
import {checkCue} from './reading-cue.mts'
import {checkCommands} from './commands.mts'
import {checkEdgeRelease} from './edge-release.mts'
import assert from 'node:assert/strict'
import {resolve} from 'node:path'
import {pathToFileURL} from 'node:url'
import {chromium} from 'playwright'
import {checkReading} from './reading.mts'
import {checkTypeface} from './typeface.mts'
import {checkDismissal,checkShopTaps} from './input-check.mts'
import {checkHintGuards} from './shop-hints.mts'
import {checkShop} from './shop-check.mts'
import {checkSheetOwnership} from './sheet-edges.mts'
import {checkDrawerMotion} from './drawer-motion.mts'
import {checkPreviewScroll,checkSettingsRoot,checkInk,checkPalettes} from './ink-check.mts'
import {checkPrism} from './prism.mts'
import {checkWardrobeSource} from './wardrobe-check.mts'
import {checkPortraitZoom} from './portrait-zoom.mts'
import {checkShortcuts} from './shortcuts.mts'
import {checkDeskLayers} from './layers.mts'
import {checkImmersion} from './immersion.mts'
import {checkHistory} from './history.mts'
import {checkJumpEdges} from './jump-edges.mts'
import {checkPlanEdges} from './plan-edges.mts'
import {checkFormEdges} from './form-edges.mts'
import {checkRound} from './round-check.mts'
import {checkOverlays} from './overlay-check.mts'
import {checkSocialProbe} from './social-check.mts'
import {checkRail,checkSample,withinFrame,checkHiddenStart} from './rail.mts'

const out=resolve(import.meta.dirname,'../../dist')
const url=pathToFileURL(resolve(out,'desk.html')).href
const railUrl=url+'?rail'
const browser=await chromium.launch({channel:'chrome'})
try {
  const errors:string[]=[]
  async function deskPage(){
    const page=await browser.newPage({offline:true,hasTouch:true,viewport:{width:1280,height:800}})
    page.setDefaultTimeout(3500)
    page.on('pageerror',e=>errors.push(e.message))
    page.on('request',r=>{
      const desk=r.isNavigationRequest() && r.frame()===page.mainFrame() && [url,railUrl,url+'?shop',url+'?wardrobe',url+'?round'].includes(r.url())
      if(!desk && !r.url().startsWith('data:'))errors.push('unexpected external request')
    })
    return page
  }
  const social=await deskPage()
  await checkSocialProbe(social)
  await social.close()
  console.log('PASS social probe: hidden names and errors without Loader logs')
  // Keep the original tap coordinates independent of other tests' stored
  // preferences and the hidden-rail init script.
  const shelf=await deskPage()
  await checkShelfEdges(shelf,url)
  await shelf.close()
  const saves=await deskPage()
  await checkSaveEdges(saves,url)
  await saves.close()
  const appearance=await deskPage()
  await appearanceNext(appearance,url)
  await appearance.close()
  const modules=await deskPage()
  await checkFormEdges(modules,url)
  await checkModules(modules,url)
  await checkHintGuards(modules,url)
  await modules.close()
  const toolsPage=await deskPage()
  await checkShortcuts(toolsPage,url)
  await toolsPage.close()
  const prism=await deskPage()
  await checkPrism(prism,url)
  await prism.close()
  console.log('PASS prism: both sides, reachability, interrupts, focus, undo and saved effects')
  const immersive=await deskPage()
  await checkImmersion(immersive,url)
  await immersive.close()
  const returns=await deskPage()
  await checkDeskLayers(returns,url)
  await returns.close()
  const history=await deskPage()
  await checkHistory(history,url)
  await history.close()
  const lookup=await deskPage()
  await checkSettingsSearch(lookup,url)
  await lookup.close()
  const diagnostic=await deskPage()
  await checkDiagnostics(diagnostic,url)
  await diagnostic.close()
  const feedback=await deskPage()
  await checkFeedback(feedback,url)
  await feedback.close()
  const position=await deskPage()
  await checkEdgeRelease(position,url)
  await checkPosition(position,url)
  await position.close()
  const cue=await deskPage()
  await checkCue(cue,url)
  await cue.close()
  const commands=await deskPage()
  await checkCommands(commands,url)
  await commands.close()
  const fallback=await deskPage()
  await checkEdgeRelease(fallback,url,true)
  await fallback.close()
  console.log('PASS grip: same-passage replacement releases observed controls with and without WeakRef')
  const taps=await deskPage()
  await checkDismissal(taps,url)
  await checkShopTaps(taps,url)
  await checkSheetOwnership(taps,url)
  await checkDrawerMotion(taps,url)
  console.log('PASS drawers: immediate return, same-track reversal and reduced motion in shop and wardrobe')
  console.log('PASS sheets: in-flight returns, page ownership, background recovery and retired wardrobe controls')
  await taps.close()
  console.log('PASS desk: immediate dismissal, independent next tap and native item hits at both phone widths')
  // The item test intentionally ends with its grip hidden in preferences.
  const ink=await deskPage()
  await checkPreviewScroll(ink,url)
  await checkSettingsRoot(ink,url)
  await checkInk(ink,url)
  console.log('PASS ink: shared modal root, independent slots, focus, scales and segments at seven sizes')
  await ink.close()
  const palette=await deskPage()
  await checkPalettes(palette,url)
  console.log('PASS palettes: previous record, keyboard preview, discard, panel, grip, reload and section reset')
  await palette.close()
  const fonts=await deskPage()
  await fonts.setViewportSize({width:390,height:700})
  await fonts.goto(url)
  const loaded=await checkTypeface(fonts,async()=>{await fonts.reload()},true)
  console.log('PASS reading font: cancel event and invalid input.',loaded?
    'PASS local file, discard, failed save, retry, reload and reset':'SKIP valid file (set DOL_NEXT_TEST_TTF)')
  await fonts.close()
  const zoom=await deskPage()
  await checkPortraitZoom(zoom,url,name=>zoom.screenshot({path:resolve(out,'desk-'+name+'.png')}))
  console.log('PASS portrait: live layers, outfit colour, touch, focus, rotation and teardown')
  await zoom.close()
  const page=await deskPage()
  await page.addInitScript(()=>{
    const read=Storage.prototype.getItem
    const calls={read:0,journal:0,passage:0}
    Reflect.set(window,'counts',calls)
    Storage.prototype.getItem=function(key:string) {
      if(key==='soft-wet.next.game.v1')calls.read++
      return read.call(this,key)
    }
    document.addEventListener('click',e=>{
      if(e.target instanceof HTMLButtonElement && e.target.closest('#overlayButtons') && e.target.textContent==='日志')calls.journal++
    })
    document.addEventListener(':passageend',()=>calls.passage++)
  })
  const counts=()=>page.evaluate(()=>Reflect.get(window,'counts'))
  const settings=page.locator('#sw-next-settings')
  const grip=page.locator('.grip')
  const bar=page.locator('#ui-bar-toggle')
  const menu=page.locator('#shortcuts')
  const dialog=page.getByRole('dialog',{name:'界面设置'})
  const save=dialog.getByRole('button',{name:'保存',exact:true})
  const slider=dialog.getByRole('slider',{name:'正文字号'})
  const tools=dialog.getByRole('button',{name:'快捷工具'})
  const enabled=dialog.getByRole('switch',{name:'显示贴边工具柄'})
  const focus=()=>page.evaluate(()=>document.activeElement?.id)
  const railClosed=async()=>{
    assert.equal(await bar.getAttribute('aria-expanded'),'false')
    assert.equal(await page.locator('#story').evaluate(e=>(e as HTMLElement).inert),false)
    await grip.waitFor()
  }
  const shot=async(name:string)=>page.screenshot({path:resolve(out,'desk-'+name+'.png')})
  const settle=()=>page.evaluate(()=>new Promise<void>(done=>requestAnimationFrame(()=>requestAnimationFrame(()=>done()))))
  const art=page.locator('#portrait[data-drawn]')
  const settingClosed=async()=>{await dialog.waitFor({state:'hidden'});await settle()}
  const width=(width:number,height:number)=>page.setViewportSize({width,height})
  const rect=async(sel:string)=>{
    const box=await page.locator(sel).boundingBox()
    assert.ok(box,sel)
    return [box.x,box.y,box.width,box.height].map(Math.round)
  }

  await page.goto(url)
  await art.waitFor()
  await settings.click()
  await slider.fill('120')
  await save.click()
  await settingClosed()
  assert.equal(await focus(),'sw-next-settings')
  await page.reload()
  await art.waitFor()
  assert.equal(await page.locator('.passage').evaluate(e=>getComputedStyle(e).fontSize),'19.2px')
  const opener=await settings.elementHandle()
  const native=await page.locator('#overlayButtons').elementHandle()
  const stay=await page.locator('#story-caption').elementHandle()
  assert.ok(opener && native && stay)
  await page.click('#reference')
  await settle()
  assert.deepEqual(await rect('#ui-bar'),[0,0,281,800])
  assert.deepEqual(await rect('#ui-bar-body'),[0,40,280,760])
  assert.deepEqual(await rect('#storyCaptionDiv'),[0,192,280,759])
  assert.deepEqual(await rect('#storyCaptionContent'),[0,218,280,568])
  // The sole interface retires one 44px launcher and its 6px margin.
  assert.equal(await page.locator('#sf-choose').count(),1)
  assert.ok(await page.locator('#sf-choose').isHidden())
  assert.equal(await page.locator('#storyCaptionContent').evaluate(e=>e.scrollHeight),694)
  assert.deepEqual(await rect('#overlayButtons'),[5,610,270,241])
  assert.deepEqual(await rect('#sw-next-settings'),[13,857,254,44])
  assert.deepEqual((await rect('#passages')).slice(0,3),[352,32,864])
  await shot('reference')
  await settings.click()
  assert.equal(await slider.inputValue(),'120')
  assert.ok(await page.locator('#storyCaptionContent').evaluate(e=>e.scrollTop>0))
  await page.keyboard.press('Escape')
  await settingClosed()
  assert.equal(await focus(),'sw-next-settings')
  for(const [link,height,y] of [['#stop1',715,878],['#stop2',737,900],['#stop0',694,857]] as const) {
    await page.locator('a[href="'+link+'"]').click()
    await settle()
    assert.equal(await page.locator('#storyCaptionContent').evaluate(e=>e.scrollHeight),height)
    assert.ok(Math.abs((await rect('#sw-next-settings'))[1]!-y)<=1)
    assert.equal(await settings.count(),1)
    await settings.click()
    await page.keyboard.press('Escape')
    await settingClosed()
    assert.equal(await focus(),'sw-next-settings')
  }
  await page.click('#reading')
  await page.locator('#ui-bar-body').evaluate(e=>{e.scrollTop=0})
  await shot('wide')
  const next=page.locator('a[href="#next"]')
  const contentTop=async()=> (await next.boundingBox())!.y
  const oldTop=await contentTop()
  await page.click('.pack button')
  assert.ok(await page.locator('#contents').isVisible())
  await page.click('.pack button')
  assert.equal(await contentTop(),oldTop)
  await next.click()
  assert.ok(await opener.evaluate(el=>el===document.querySelector('#sw-next-settings')))
  assert.ok(await stay.evaluate(el=>el===document.querySelector('#story-caption')))
  assert.equal(await native.evaluate(el=>el.isConnected),false)
  assert.equal(await page.locator('#overlayButtons + #sw-next-settings').count(),1)
  await grip.click()
  await menu.getByText('日志').click()
  await page.locator('#customOverlay[data-overlay=journal]').waitFor()
  assert.ok(await grip.isHidden())
  await page.keyboard.press('Escape')
  await grip.waitFor()
  assert.deepEqual(await counts(),{read:1,journal:1,passage:4})
  await page.click('a[href="#tide"]')
  await page.click('.customOverlayClose')
  assert.ok(await page.locator('a[href="#tide"]').evaluate(e=>e.matches(':focus')))
  assert.equal(await page.locator('#extension').evaluate(e=>getComputedStyle(e).color),'rgb(217, 188, 160)')
  assert.ok(await page.locator('#overlayButtons [disabled]').isDisabled())
  console.log('PASS desk: measured offsets, click after scroll, retained and replaced controls, native journal once')

  await width(390,700)
  // setViewportSize can resolve before the source's matchMedia change event.
  await settle()
  await railClosed()
  await grip.click()
  await menu.getByText('界面设置').click()
  const sheet=dialog.locator('.reading-sheet')
  await sheet.evaluate(async el=>{await Promise.allSettled(el.getAnimations().map(a=>a.finished))})
  await settle()
  assert.ok(await sheet.evaluate(el=>Math.abs(el.getBoundingClientRect().bottom-innerHeight)<1))
  assert.deepEqual(await page.locator('#passage-header,#passage-content,#passage-footer')
    .evaluateAll(zones=>zones.map(z=>getComputedStyle(z).fontSize)),['16px','19.2px','16px'])
  await shot('walkway')
  await tools.click()
  await enabled.uncheck()
  await save.click()
  await settingClosed()
  assert.equal(await grip.count(),0)
  assert.equal(await focus(),'ui-bar-toggle','A hidden settings button must not swallow focus')
  await bar.press('Enter')
  await settings.click()
  await tools.click()
  await enabled.check()
  await save.click()
  await settingClosed()
  await page.keyboard.press('Escape')
  await railClosed()
  await grip.click()
  await menu.getByText('隐藏工具柄').click()
  assert.equal(await focus(),'ui-bar-toggle','Direct hide requires the same return path')
  await bar.click()
  await settings.click()
  await tools.click()
  await enabled.check()
  await save.click()
  await settingClosed()
  await bar.click()
  await railClosed()
  console.log('PASS desk: focus recovery through the collapsed sidebar')
  await page.reload()
  await settle()
  await shot('phone')
  const tide=page.locator('a[href="#tide"]')
  await tide.evaluate(el=>el.scrollIntoView({block:'start'}))
  const covered=await tide.boundingBox()
  assert.ok(covered)
  const x=covered.x+covered.width/2,y=covered.y+covered.height/2
  await bar.tap()
  assert.equal(await page.locator('#story').evaluate(el=>el instanceof HTMLElement && el.inert),true)
  assert.ok(await page.evaluate(([x,y])=>document.elementFromPoint(x!,y!)?.id==='ui-overlay',[x,y]))
  await page.touchscreen.tap(x,y)
  await railClosed()
  assert.equal(await page.locator('dialog[open]').count(),0,'first tap should only dismiss')
  assert.equal((await tide.boundingBox())!.y,covered.y)
  await page.touchscreen.tap(x,y)
  await page.locator('#customOverlayContainer[open]').waitFor()
  await page.keyboard.press('Escape')
  await page.locator('#customOverlayContainer[open]').waitFor({state:'detached'})
  await page.evaluate(()=>scrollTo(0,0))
  await bar.tap()
  await art.waitFor()
  await shot('phone-open')
  const start=await bar.boundingBox()
  assert.ok(start)
  await page.mouse.move(150,start.y+16)
  await page.mouse.down()
  await page.mouse.move(150,start.y+112,{steps:4})
  await page.mouse.up()
  await railClosed()
  await bar.click()
  await page.locator('#overlayButtons').getByText('日志').click()
  await page.keyboard.press('Escape')
  await page.locator('#customOverlayContainer[open]').waitFor({state:'detached'})
  assert.equal(await bar.getAttribute('aria-expanded'),'true')
  await page.keyboard.press('Escape')
  await railClosed()
  console.log('PASS desk: simulated tap shield, reading position, header drag, two-step Escape')

  const layers=()=>art.evaluate(el=>Array.from(el.querySelectorAll('canvas'),canvas=>{
    const r=canvas.getBoundingClientRect()
    const pixels=canvas.getContext('2d')!.getImageData(0,0,canvas.width,canvas.height).data
    let ink=0
    for(let i=0;i<pixels.length;i+=4)if(pixels[i+3])ink+=pixels[i]!+1
    return {w:canvas.width,h:canvas.height,ink,fit:getComputedStyle(canvas).objectFit,
      rect:[r.x,r.y,r.width,r.height],inFrame:r.y>=0 && r.bottom<=innerHeight && r.x>=0 && r.right<=innerWidth}
  }))
  for(const [w,h] of [[320,505],[390,700],[700,340],[844,390],[1024,768],[1363,876]] as const) {
    await width(w,h)
    await settle()
    const narrow=w<=760
    assert.ok(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth))
    await page.evaluate(()=>scrollTo(0,0))
    if(narrow)await bar.click()
    await art.waitFor()
    const a=await layers()
    assert.equal(a.length,3)
    for(const layer of a) {
      assert.equal(layer.fit,'contain')
      assert.ok(layer.ink && layer.inFrame,'portrait cropped at '+w)
      assert.deepEqual(layer.rect,a[0]!.rect)
    }
    await art.click()
    const b=await layers()
    assert.equal(a[0]!.ink,b[0]!.ink)
    assert.notEqual(a[1]!.ink,b[1]!.ink)
    assert.equal(a[2]!.ink,b[2]!.ink)
    if(narrow)await bar.click()
    const choice=page.locator('a[href="#long"]')
    await choice.scrollIntoViewIfNeeded()
    await choice.click({trial:true})
    assert.ok((await choice.boundingBox())!.height>=44)
    await page.click('#portrait-format')
    await page.waitForFunction(()=>document.querySelector('#portrait')?.hasAttribute('data-drawn'))
    const dims=await page.locator('#portrait canvas').first().evaluate(c=>c instanceof HTMLCanvasElement && [c.width,c.height])
    if(w===320)assert.deepEqual(dims,[360,336])
    if(w===390)assert.deepEqual(dims,[600,972])
  }
  console.log('PASS desk: six viewports, three portrait formats, matching layer bounds, coat pixels and long actions')

  // Registration owns the button for its whole lifetime. A region replacement
  // must renew its mounted layer without adding another preference owner.
  const previous=await settings.elementHandle()
  const retired=await grip.elementHandle()
  assert.ok(previous && retired)
  await page.evaluate(()=>{
    const fresh=document.createElement('div')
    fresh.id='story-caption'
    fresh.append(document.querySelector<HTMLTemplateElement>('#caption')!.content.cloneNode(true))
    document.querySelector('#story-caption')!.replaceWith(fresh)
    document.dispatchEvent(new Event(':passageend'))
  })
  assert.ok(await previous.evaluate(el=>el===document.getElementById('sw-next-settings')))
  assert.equal(await retired.evaluate(el=>el.isConnected),false)
  assert.equal(await settings.count(),1)
  assert.equal(await grip.count(),1)
  assert.equal((await counts()).read,1)
  await settings.click()
  assert.equal(await slider.inputValue(),'120')
  await page.keyboard.press('Escape')
  await settingClosed()
  await page.evaluate(()=>{
    document.querySelector('#story-caption')!.remove()
    document.dispatchEvent(new Event(':passageend'))
  })
  assert.equal(await page.locator('#sw-next-settings,.grip,[data-sw-next],dialog[open]').count(),0)
  assert.equal(await previous.evaluate(el=>el.isConnected),false)
  assert.equal(await page.locator('.passage').evaluate(e=>getComputedStyle(e).fontSize),'16px')
  console.log('PASS desk: one preference owner through root replacement and a clean unmount')
  await checkReading(page,out)
  await width(1280,800)
  await page.locator('#rail-example').click()
  assert.equal(page.url(),railUrl)
  // The reading stress test saved 50%. Restore normal reading size from
  // the product control before capturing the separate character example.
  await settings.click()
  await slider.fill('100')
  await save.click()
  await settingClosed()
  await page.reload()
  await page.locator('#img[data-drawn]').waitFor()
  assert.equal(await page.locator('.passage').evaluate(e=>getComputedStyle(e).fontSize),'16px')
  await shot('rail-wide')
  await width(390,700)
  await settle()
  await shot('rail-open')
  await bar.tap()
  await page.locator('[data-swn-shade]').waitFor({state:'detached'})
  await settle()
  await shot('rail-read')
  await bar.click()
  await checkRail(page)
  console.log('PASS desk: production overview, original live layers, touch, dismissal, scroll and journal')
  await checkSample(page)
  await page.reload()
  await page.locator('#ui-bar.stowed[data-swn-overview=sheet]').waitFor()
  await bar.tap()
  await page.locator('[data-swn-shade]').waitFor()
  await page.locator('#img[data-drawn]').waitFor()
  await withinFrame(page)
  assert.equal(await bar.getAttribute('data-swn-time'),'17:40')
  await page.keyboard.press('Escape')
  await page.locator('[data-swn-shade]').waitFor({state:'detached'})
  console.log('PASS desk: coat layers, outside tap, nested settings, new chapter, late layers, ambiguity, teardown')
  await checkShop(page,shot)
  console.log('PASS desk: live selection, reflow, modal edges, anchor return, one try, release and native fallback')
  await checkWardrobeSource(page,shot)
  console.log('PASS desk: wardrobe with and without passage zones, original controls and layers, focus, sheet, delayed paint, withdrawal and fallback')
  await page.goto(url)
  await checkRound(page,shot)
  await checkPlanEdges(page,url)
  await checkJumpEdges(page,url)
  console.log('PASS long window: direct headings, original scroller, replacement and cloned bar fallback')
  console.log('PASS planner: live groups, foreign controls, stale selection, cover and no replay')
  console.log('PASS desk: live round controls, focus, withdrawal, one submission and a new selection')
  await page.goto(railUrl)
  await checkOverlays(page,shot)
  console.log('PASS desk: profile, social, journal and feats, single action, internal scroll, keyboard return and release')
  await page.goto(railUrl)
  await checkHiddenStart(page)
  console.log('PASS desk: initially hidden character area recovers at wide and narrow widths without remounting')
  assert.deepEqual(errors,[])
} finally {await browser.close()}
