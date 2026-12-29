import assert from 'node:assert/strict'
import type {Page} from 'playwright'
import {settle} from './desk-settings.mts'
import {appearance} from './weather.mts'

export async function checkPrism(p:Page,url:string){
  await p.goto(url+'?rail')
  const grip=p.locator('button.grip')
  const open=p.locator('#shortcuts').getByRole('button',{name:'界面设置',exact:true})
  const panel=await appearance(p)
  const button=(name:string)=>panel.getByRole('button',{name,exact:true})
  const flag=(name:string)=>panel.getByRole('switch',{name,exact:true})
  const glass=flag('Acrylic 玻璃'),prism=flag('表冠动效')
  const close=async(name:string)=>{
    await button(name).tap()
    await panel.waitFor({state:'hidden'})
  }
  assert.equal(await prism.isChecked(),false)
  await prism.tap()
  await glass.tap()
  assert.ok(await prism.isDisabled() && await prism.isChecked())
  await glass.tap()
  await flag('返回正文时提示原处').tap()
  await panel.getByRole('radio',{name:'轻动态',exact:true}).tap()
  await flag('雨滴汇流').tap()
  await close('保存')
  await p.reload()
  await grip.waitFor()
  assert.equal(await grip.getAttribute('data-prism'),'right')
  const size=await grip.boundingBox()
  assert.ok(size && size.width===44 && size.height===84)
  const line=panel.locator('.prism-light')
  // Press twice more in the opening frame. The original track reverses
  // in place and its stale close must not hide the live menu.
  const turns=await grip.evaluate(async el=>{
    const control=el as HTMLButtonElement
    const track=()=>control.parentElement!.querySelector('.tool-frame')!.getAnimations()[0]
    control.click()
    await Promise.resolve()
    const motion=track()!
    motion.currentTime=50
    control.click()
    const backward=motion===track() && motion.playbackRate<0
    control.click()
    const forward=motion===track() && motion.playbackRate>0
    await motion.finished
    return {backward,forward,open:control.ariaExpanded}
  })
  assert.deepEqual(turns,{backward:true,forward:true,open:'true'})
  await grip.press('Escape')
  await open.waitFor({state:'hidden'})
  for(const side of ['right','left']){
    if(side==='left')await grip.press('ArrowLeft')
    await grip.tap()
    await open.waitFor()
    assert.equal(await grip.getAttribute('aria-expanded'),'true')
    const before=await grip.boundingBox()
    await grip.evaluate(async el=>{await Promise.all(el.getAnimations({subtree:true}).map(a=>a.finished))})
    assert.deepEqual(await grip.boundingBox(),before)
    // Sample the actual entrance at a known point without relying on
    // scheduling, animation duration, or the machine's refresh rate.
    await open.evaluate(el=>{
      ;(el as HTMLButtonElement).click()
      const modal=(el.getRootNode() as ShadowRoot).querySelector('dialog.settings:modal')!
      const animation=modal.querySelector('.prism-light')!.getAnimations()[0]!
      animation.pause()
      animation.currentTime=70
    })
    assert.equal(await line.getAttribute('data-from'),side)
    assert.ok(await line.evaluate(el=>{
      const s=getComputedStyle(el)
      const sheet=el.closest('.sheet')!
      const x=sheet.querySelector('.close')!,r=x.getBoundingClientRect()
      const hit=(el.getRootNode() as ShadowRoot).elementFromPoint(r.x+r.width/2,r.y+r.height/2)
      return s.pointerEvents==='none' && Number(s.opacity)>.1 && x.contains(hit) &&
        !sheet.getAnimations().length && sheet.matches(':focus-within')
    }))
    if(side==='right')await p.setViewportSize({width:1170,height:740})
    else await p.emulateMedia({reducedMotion:'reduce'})
    await settle(p)
    assert.equal(await line.evaluate(n=>n.getAnimations().length),0)
    await panel.locator('button.close').tap()
    await panel.waitFor({state:'hidden'})
    assert.ok(await grip.evaluate(n=>n.matches(':focus')))
  }
  await grip.tap()
  await open.tap()
  assert.equal(await line.getAttribute('data-from'),null)
  await button('界面外观').tap()
  await button('一键关闭特效').tap()
  assert.equal(await line.count(),0)
  for(const option of [glass,prism,flag('返回正文时提示原处'),flag('雨滴汇流')])assert.equal(await option.isChecked(),false)
  assert.ok(await panel.getByRole('radio',{name:'关闭',exact:true}).isChecked())
  await close('放弃更改')
  await appearance(p)
  for(const option of [glass,prism,flag('返回正文时提示原处'),flag('雨滴汇流')])assert.ok(await option.isChecked())
  await button('一键关闭特效').tap()
  await close('保存')
  await p.emulateMedia({reducedMotion:'no-preference'})
  await p.reload()
  await grip.tap()
  assert.equal(await grip.getAttribute('data-prism'),null)
  await open.tap()
  assert.equal(await line.count(),0)
  await button('界面外观').tap()
  assert.ok(await prism.isDisabled() && !await prism.isChecked())
  await close('取消')
}
