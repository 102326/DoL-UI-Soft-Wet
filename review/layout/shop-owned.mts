import assert from 'node:assert/strict'
import {randomBytes} from 'node:crypto'
import {bedroom} from './native-clothes.mts'
import {rail} from './visual-title.mts'
import {saveCycle,once} from './save-cycle.mts'
import type {Page} from 'playwright'
import {settle} from './desk-settings.mts'

export async function checkOwned(p:Page,report:(s:string)=>void){
  const name='Q'+randomBytes(4).toString('hex')
  const input=p.locator('#passage-start #textbox-savename')
  await input.fill(name)
  await input.blur()
  await bedroom(p)
  const id=await p.evaluate(()=>Reflect.get(window,'SugarCube').State.variables.saveId)
  const cycle=await saveCycle(p,{name,id})
  try{
    await cycle.save()
    await visit(p,report,cycle)
  }finally{await cycle.close()}
}

async function visit(p:Page,report:(s:string)=>void,cycle:Awaited<ReturnType<typeof saveCycle>>){
  async function open(){
    await p.evaluate(()=>{Reflect.get(window,'SugarCube').Engine.play('Shopping Centre Top')})
    await p.locator('#passage-shopping-centre-top a[data-passage="Clothing Shop"]').click()
  }
  await open()
  const root=p.locator('#clothingShop-div')
  const entry=root.locator(':scope > a').filter({hasText:/查看头饰$/})
  const rows=root.locator('.clothing-shop-page:not(.hidden) > .clothing-item.div-link:visible')
  const pin=rows.filter({hasText:/发卡/}).first()
  const detail=root.locator('.clothing-details')
  const hint=detail.locator('[data-swn-owned]')
  const read=()=>p.evaluate(()=>{
    const v=Reflect.get(window,'SugarCube').State.variables
    return [v.money,v.wardrobe.head.filter((x:{name:string})=>x.name==='hairpin').length,
      v.worn.head.name,v.tryOn.tryingOn.head?.name??'',v.colouraction]
  })
  const offset=()=>pin.evaluate(n=>n.getBoundingClientRect().top)
  await entry.click()
  await pin.waitFor()
  await settle(p)
  const top=await offset()
  const start=await p.evaluate(()=>performance.now())
  await pin.click()
  await detail.locator('.try-buttons').waitFor()
  report('First detail action ready (Playwright click + visible): '+Math.round(await p.evaluate(t=>performance.now()-t,start))+' ms')
  const before=await read()
  assert.deepEqual(before.slice(0,2),[500,0])
  assert.equal(before[2],'hairpin')
  const initial=await hint.innerText()
  assert.match(initial,/身上 · /)
  assert.ok(!initial.includes('衣柜'))
  report('Start: '+initial)
  await detail.locator('.try-button').filter({hasText:/试穿/}).click()
  await settle(p)
  assert.deepEqual((await read()).slice(0,4),[500,0,'hairpin','hairpin'])
  assert.equal(await hint.count(),0)
  await detail.locator('.try-button').last().click()
  await settle(p)
  assert.deepEqual((await read()).slice(0,4),before.slice(0,4))
  await pin.click()
  const buy=detail.locator('.buy-button-inner').filter({hasText:/购买并送到家/})
  const ledger=await buy.evaluateHandle(n=>{
    let taps=0,actions=0
    n.addEventListener('click',e=>{if(e.isTrusted)taps++},true)
    const anchor=Reflect.get(window,'jQuery')(n.querySelector('a'))
    anchor.on('click.swnOwnedProbe',()=>actions++)
    return ()=>{anchor.off('click.swnOwnedProbe');return [taps,actions]}
  })
  await buy.click()
  assert.deepEqual(await ledger.evaluate(read=>read()),[1,1])
  await ledger.dispose()
  await settle(p)
  assert.deepEqual((await read()).slice(0,4),[0,1,before[2],''])
  await pin.click()
  await settle(p)
  report('One purchase, money 500 → 0, wardrobe 0 → 1; row movement '+(await offset()-top)+'px')
  assert.match(await hint.innerText(),/^当前配色已有.*衣柜 · 黑色$/)
  const color=(name:string)=>detail.locator('.colour-options-div.primary .colour-button').filter({has: p.locator('.bg-'+name)})
  await color('blue').click()
  await settle(p)
  assert.equal((await read())[4],'blue')
  assert.match(await hint.innerText(),/^身上.*衣柜 · 黑色$/)
  await color('black').click()
  await settle(p)
  assert.match(await hint.innerText(),/^当前配色已有.*衣柜 · 黑色$/)
  await rows.nth(1).click()
  await settle(p)
  assert.equal(await hint.count(),0)
  await p.setViewportSize({width:390,height:700})
  await settle(p)
  const back=detail.locator('[data-swn-return]')
  if(await back.isVisible())await back.tap()
  await settle(p)
  await pin.scrollIntoViewIfNeeded()
  const anchor=await offset()
  await pin.tap()
  await hint.waitFor()
  assert.equal(await hint.count(),1)
  assert.ok(await detail.evaluate(n=>n.scrollWidth<=n.clientWidth+1))
  await back.tap()
  await settle(p)
  assert.ok(Math.abs(await offset()-anchor)<2,'return shift '+(await offset()-anchor))
  assert.equal(await hint.count(),0)
  assert.deepEqual((await read()).slice(0,4),[0,1,before[2],''])
  await p.setViewportSize({width:1280,height:800})
  await p.evaluate(()=>{Reflect.get(window,'SugarCube').Engine.play('Bedroom')})
  await p.locator('#passage-bedroom').waitFor()
  await rail(p,true,once)
  await cycle.load('direct')
  await settle(p)
  await open()
  await entry.click()
  await pin.click()
  await settle(p)
  assert.deepEqual(await read(),before)
  assert.equal(await hint.innerText(),initial)
  report('Colour, switching, phone return, unchanged balance, original save restored without the purchase')
}
