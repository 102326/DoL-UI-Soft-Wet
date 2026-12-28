import assert from 'node:assert/strict'
import {createRequire} from 'node:module'
import type {Page} from 'playwright'
import {settle} from './desk-settings.mts'
import {watchResizeErrors} from './resize-check.mts'

// Shared layout helpers are also imported by live checks. Load this optional
// module only in tests which explicitly exercise the probe.
const require=createRequire(import.meta.url)
const probe=()=>require('../skills/soft-wet-next-diagnostics/scripts/next-layout.cjs')
const context=(page:Page)=>({client:{evaluate:(code:string)=>page.evaluate(code)}})

export async function checkLayoutProbe(p:Page,expected:Record<string,string>){
  const bridge=probe(),ctx=context(p)
  assert.equal(await bridge.detect(ctx),'available')
  const result=await bridge.collect(ctx)
  assert.equal(result.status,'available')
  assert.deepEqual(bridge.redact(result),result)
  for(const [key,value] of Object.entries(expected))assert.equal(result[key],value,JSON.stringify(result))
}

export async function checkDiagnostics(p:Page,url:string){
  const bridge=probe()
  assert.equal(bridge.contractVersion,1)
  assert.equal(bridge.describe().name,'soft-wet-next-layout')
  const ctx=context(p)
  await p.goto(url+'?wardrobe')
  await p.locator('[data-swn-wardrobe]').waitFor()
  await p.getByRole('link',{name:'外套',exact:true}).click()
  await settle(p)
  const before=await p.evaluateHandle(()=>({
    focus:document.activeElement,html:document.documentElement.outerHTML,x:scrollX,y:scrollY
  }))
  await checkLayoutProbe(p,{passage:'single',rail:'desk',fold:'expanded',wardrobe:'wide',
    shelf:'unmarked',shop:'outside',round:'outside',overlay:'closed',focus:'tabs'})
  assert.ok(await before.evaluate(b=>document.activeElement===b.focus && b.html===document.documentElement.outerHTML &&
    scrollX===b.x && scrollY===b.y),'probe must preserve DOM, focus and scroll')
  await before.dispose()
  await p.getByRole('button',{name:'切换原版'}).click()
  await checkLayoutProbe(p,{wardrobe:'manual'})
  await p.getByRole('button',{name:'分栏布局'}).click()
  await p.setViewportSize({width:390,height:700})
  await p.locator('[data-swn-wardrobe=compact]').waitFor()
  await checkLayoutProbe(p,{wardrobe:'compact'})
  await p.setViewportSize({width:1280,height:800})
  await p.goto(url+'?shop')
  await p.locator('[data-swn-shop=browse]').waitFor()
  await checkLayoutProbe(p,{shop:'browse'})
  await p.locator('.clothing-item').filter({hasText:'巡夜夹克'}).click()
  await p.locator('[data-swn-shop=split]').waitFor()
  await checkLayoutProbe(p,{shop:'split'})
  await p.setViewportSize({width:390,height:700})
  await p.locator('[data-swn-shop=sheet]').waitFor()
  await checkLayoutProbe(p,{shop:'sheet'})
  await p.setViewportSize({width:1280,height:800})
  await p.locator('[data-swn-shop=split]').waitFor()
  await p.getByRole('button',{name:'原始布局',exact:true}).click()
  await checkLayoutProbe(p,{shop:'manual'})
  await p.setViewportSize({width:764,height:429})
  await p.goto(url+'?rail')
  const stop=await watchResizeErrors(p)
  await p.locator('#ui-bar-toggle').click()
  await p.locator('#ui-bar.stowed').waitFor()
  await checkLayoutProbe(p,{fold:'stowed'})
  await p.locator('#ui-bar-toggle').click()
  await p.locator('#ui-bar:not(.stowed)').waitFor()
  await settle(p)
  await checkLayoutProbe(p,{fold:'expanded',focus:'rail'})
  await p.setViewportSize({width:1280,height:800})
  await settle(p)
  await stop()
  await p.locator('#overlayButtons button').filter({hasText:/^属性$/}).click()
  await p.locator('[data-swn-window=characteristics]').waitFor()
  await checkLayoutProbe(p,{overlay:'marked',fold:'expanded'})

  // Separate, inert fixtures. No product scripts on these pages.
  await p.goto('about:blank')
  await p.setContent('<main id="story"><div id="passages"></div></main>')
  assert.equal(await bridge.detect(ctx),'unavailable')
  await p.locator('#passages').evaluate(el=>{
    el.setAttribute('data-sw-next','')
    Object.defineProperty(el,Symbol.for('soft-wet.next.bindTheme'),{
      configurable:true,get(){throw Error('diagnostics must never call an accessor')}
    })
  })
  assert.equal(await bridge.detect(ctx),'unsupported')
  await p.locator('#passages').evaluate(el=>{
    Object.defineProperty(el,Symbol.for('soft-wet.next.bindTheme'),{value(){throw Error('must not bind')}})
    el.innerHTML='<div class="passage passage-out" id="passage-wardrobe"><div data-swn-round-summary></div></div>'
  })
  await checkLayoutProbe(p,{passage:'missing',wardrobe:'unknown',round:'unknown'})
  await p.locator('#passages').evaluate(el=>{
    el.insertAdjacentHTML('beforeend','<div class="passage" id="passage-wardrobe"><input value="private"></div>')
    document.head.innerHTML='<style data-swn-module="wardrobeEnabled"></style>'
    document.body.insertAdjacentHTML('beforeend','<aside id="ui-bar" data-sw-next data-swn-overview="private"></aside>')
  })
  await checkLayoutProbe(p,{passage:'single',wardrobe:'unmarked',round:'outside',rail:'unknown'})
  await p.locator('#passages').evaluate(el=>{
    const markup='<div class="customOverlayContainer" id="customOverlayContainer"><button>private</button></div>'
    el.firstElementChild!.insertAdjacentHTML('beforeend',markup)
    el.lastElementChild!.insertAdjacentHTML('beforeend',markup)
    el.setAttribute('data-swn-window','private')
    el.lastElementChild!.querySelector('button')!.focus()
  })
  await checkLayoutProbe(p,{overlay:'marked',focus:'overlay'})
  await p.locator('#passages').evaluate(el=>{
    el.removeAttribute('data-swn-window')
    el.lastElementChild!.querySelector<HTMLElement>('#customOverlayContainer')!.hidden=true
  })
  await checkLayoutProbe(p,{overlay:'closed'})
  const sample=await bridge.collect(ctx)
  assert.ok(!JSON.stringify(sample).includes('private'))
  assert.deepEqual(bridge.redact({...sample,rail:'private',focus:{secret:'private'},payload:'private'}),
    {...sample,rail:'unknown',focus:'unknown'})
  assert.deepEqual(bridge.redact({status:'unsupported',payload:'private'}),{status:'unsupported'})
  await p.locator('#passages').evaluate(el=>el.append(el.lastElementChild!.cloneNode(true)))
  await checkLayoutProbe(p,{passage:'ambiguous',wardrobe:'unknown',round:'unknown'})
  await p.locator('#passages').evaluate(el=>el.after(el.cloneNode(false)))
  assert.equal(await bridge.detect(ctx),'unsupported')
  await p.locator('#passages').last().evaluate(el=>el.remove())
  assert.equal(await bridge.detect(ctx),'available')
  await p.goto('about:blank')
  assert.deepEqual(await bridge.collect(ctx),{status:'unavailable'})
  console.log('PASS Next diagnostics: manual fallback, real focus, modes, stale document, privacy and passive reads')
}
