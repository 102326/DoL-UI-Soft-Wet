import assert from 'node:assert/strict'
import type {Page} from 'playwright'
import {settings,settle} from './desk-settings.mts'

export async function enterReader(p:Page){
  await p.locator('.grip').tap()
  await p.locator('#shortcuts').getByText('沉浸阅读',{exact:true}).tap()
  await p.locator('#passages[data-swn-immersive]').waitFor()
  await settle(p)
  assert.ok(await p.locator('#ui-bar').isHidden())
  assert.ok(await p.locator('.grip').isHidden())
}
async function available(p:Page){
  await settle(p)
  const bar=p.locator('.reader-tools')
  const result=await bar.evaluate(el=>[...el.querySelectorAll('button')].map(n=>{
    const r=n.getBoundingClientRect(),root=n.getRootNode() as ShadowRoot
    return !n.hidden && r.width>=44 && r.height>=44 && r.x>=0 && r.right<=innerWidth &&
      r.top>=0 && r.bottom<=innerHeight && n.contains(root.elementFromPoint(r.x+r.width/2,r.y+r.height/2))
  }))
  assert.deepEqual(result,[true,true,true])
  assert.equal(await p.locator('#passages > .passage:not(.passage-out)[inert]').count(),0)
  assert.ok(await p.evaluate(()=>document.documentElement.scrollWidth<=innerWidth))
}
async function peek(p:Page,method:'key'|'tap'|'outside'){
  const bar=p.locator('.reader-tools')
  const summary=bar.getByText('状态',{exact:true})
  await summary.tap()
  const sheet=p.getByRole('dialog',{name:'角色状态'})
  await sheet.waitFor()
  await settle(p)
  assert.ok(await sheet.evaluate(n=>{
    const r=n.getBoundingClientRect(),first=n.querySelector<HTMLElement>(':scope > div,:scope > meter')
    return r.x>=0 && r.right<=innerWidth && r.top>=0 && r.bottom<=innerHeight &&
      !!first?.getClientRects().length && getComputedStyle(first).visibility==='visible' &&
      n.scrollWidth<=n.clientWidth+1 && n.querySelector('button')===document.activeElement
  }))
  assert.ok(await p.locator('#story').evaluate(n=>n instanceof HTMLElement && n.inert))
  if(method==='key')await p.keyboard.press('Escape')
  else if(method==='tap')await sheet.getByText('返回正文').tap()
  else await p.touchscreen.tap(2,2)
  await sheet.waitFor({state:'hidden'})
  await settle(p)
  assert.ok(await summary.evaluate(n=>n.matches(':focus')))
  assert.equal(await p.locator('#story[inert],[data-swn-peek],[data-swn-end-peek]').count(),0)
  await available(p)
}
async function inspect(p:Page){
  const button=p.locator('.reader-tools').getByText('回看',{exact:true})
  await button.tap()
  const panel=p.getByRole('dialog',{name:'阅读回看'})
  await panel.waitFor()
  await p.keyboard.press('Escape')
  await panel.waitFor({state:'hidden'})
  assert.ok(await button.evaluate(n=>n.matches(':focus')))
  await available(p)
}
async function exitReader(p:Page,keyboard=false){
  if(keyboard)await p.keyboard.press('Escape')
  else await p.locator('.reader-tools').getByText('退出沉浸').tap()
  await p.locator('.grip').waitFor()
  await settle(p)
  assert.ok(await p.locator('.grip').evaluate(n=>n.matches(':focus')))
  assert.equal(await p.locator('[data-swn-immersive],[data-swn-quiet],[data-swn-peek],.reader-tools').count(),0)
}

export async function checkImmersion(p:Page,url:string){
  await p.goto(url+'?rail')
  await settings(p,150,140)
  const original=await p.locator('.intro').evaluateHandle(n=>{
    n.textContent='沿海公路从山间转入港口，远处有白色的航标。'.repeat(280)
    const range=document.createRange()
    range.setStart(n.firstChild!,1120)
    range.setEnd(n.firstChild!,1121)
    window.scrollBy({top:range.getBoundingClientRect().top-46,behavior:'instant'})
    return {range,y:scrollY}
  })
  const top=()=>original.evaluate(r=>r.range.getBoundingClientRect().top)
  const before=await top()
  await enterReader(p)
  await available(p)
  const shift=Math.abs(before-await top())
  assert.ok(shift<52,'anchor moved entering '+shift)
  await peek(p,'key')
  await inspect(p)
  await exitReader(p,true)
  assert.ok(await original.evaluate(r=>Math.abs(r.y-scrollY)<2),'original position')
  await enterReader(p)
  await p.evaluate(()=>window.scrollBy({top:580,behavior:'instant'}))
  const mark=await p.locator('.intro').evaluateHandle(n=>{
    const range=document.createRange()
    for(let i=0;i<n.textContent.length;i+=5){
      range.setStart(n.firstChild!,i)
      range.setEnd(n.firstChild!,i+1)
      if(range.getBoundingClientRect().top>8)break
    }
    return {range,top:range.getBoundingClientRect().top}
  })
  await exitReader(p)
  const offset=await mark.evaluate(r=>Math.abs(r.range.getBoundingClientRect().top-r.top))
  assert.ok(offset<52,'moved reading position '+offset)
  await mark.dispose()
  await original.dispose()
  await p.locator('#ui-bar-toggle').click()
  await p.locator('#ui-bar.stowed').waitFor()
  await p.setViewportSize({width:320,height:480})
  await enterReader(p)
  await available(p)
  await peek(p,'tap')
  await inspect(p)
  await p.setViewportSize({width:740,height:320})
  await available(p)
  await peek(p,'outside')
  await p.locator('.passage a[href="#next"]').tap()
  await p.locator('.message').waitFor()
  await available(p)
  await exitReader(p)
  assert.equal(await p.locator('#ui-bar.stowed').count(),1)
  console.log('PASS immersion: 150/140, active and moved reading position, status, rotation, return, retained native state. Offsets '+shift+' / '+offset+' px')
}

export async function checkLiveImmersion(p:Page,report:(s:string)=>void){
  const bar=p.locator('#ui-bar')
  const state=await bar.evaluateHandle(n=>{
    const stats=n.querySelector('#statmeters')!
    const parent=stats.parentElement
    const toggle=n.querySelector('#ui-bar-toggle')!
    const hits={toggle:0}
    const events=new AbortController()
    toggle.addEventListener('click',()=>hits.toggle++,{signal:events.signal})
    return {stats,parent,hits,events}
  })
  try{
    await enterReader(p)
    await available(p)
    const width=await p.locator('#passages').evaluate(n=>n.clientWidth)
    assert.equal(width,672)
    await peek(p,'key')
    await inspect(p)
    await exitReader(p)
    assert.equal(await state.evaluate(r=>r.hits.toggle),0)
    await p.locator('#ui-bar-toggle').tap()
    await p.locator('#ui-bar.stowed').waitFor()
    await p.setViewportSize({width:320,height:480})
    await p.locator('#ui-bar.stowed[data-swn-overview=sheet]').waitFor()
    await enterReader(p)
    await available(p)
    await peek(p,'tap')
    await p.setViewportSize({width:844,height:390})
    await available(p)
    await peek(p,'outside')
    await inspect(p)
    await exitReader(p,true)
    assert.ok(await state.evaluate(r=>r.stats.isConnected && r.stats.parentElement===r.parent && r.hits.toggle===1))
    assert.equal(await p.locator('#ui-bar.stowed').count(),1)
    report('Original meters, rail toggle counter and return focus preserved, 672px reading width, 320 / 844 px')
    await enterReader(p)
    await p.locator('#passage-bedroom a[data-passage="Wardrobe"]').tap()
    await p.locator('#passage-wardrobe').waitFor()
    await p.locator('.grip').waitFor()
    assert.equal(await p.locator('[data-swn-immersive],[data-swn-quiet],[data-swn-peek],.reader-tools,#story[inert]').count(),0)
    report('Original wardrobe link exits reading mode without a remaining input lock')
  }finally{
    await state.evaluate(r=>r.events.abort())
    await state.dispose()
  }
}
