import assert from 'node:assert/strict'
import type {Page} from 'playwright'
import {settle} from './desk-settings.mts'

export async function checkSheetOwnership(page:Page,url:string){
  await page.setViewportSize({width:390,height:700})
  const back=page.locator('[data-swn-return]')
  const pane=page.locator('[data-swn-sheet]:popover-open')
  const native=()=>page.locator('body').getAttribute('data-returns')
  async function shop(){
    await page.goto(url+'?shop')
    await page.locator('.clothing-item').filter({hasText:'航标夹克'}).tap()
    await back.waitFor()
    await page.evaluate(()=>{
      document.body.dataset.returns='0'
      document.addEventListener('click',e=>{
        if(e.target instanceof Element && e.target.matches('.button-back-to-shop a'))
          document.body.dataset.returns=String(Number(document.body.dataset.returns)+1)
      },true)
    })
  }
  async function released(){
    await settle(page)
    assert.equal(await page.locator('[data-swn-return],[data-swn-sheet],:popover-open,#passages [inert],#ui-bar[inert]').count(),0)
    assert.equal(await page.locator('#log').textContent(),'选看 1　试穿 0')
  }

  // A click can already be in flight when a listener retires the old UI.
  // The new visit may even reuse the exact same native anchor and detail.
  for(const change of ['leave','reopen','outgoing','ambiguous','destination']){
    await shop()
    const first=await back.elementHandle()
    await back.evaluate((el,change)=>el.addEventListener('click',()=>{
      const live=document.querySelector('#passage-clothing-shop')!
      if(change==='outgoing')live.classList.add('passage-out')
      else if(change==='ambiguous'){
        const extra=document.createElement('section')
        extra.className='passage'
        live.after(extra)
      }else if(change==='destination'){
        Reflect.get(window,'SugarCube').State.variables.shopDefaults.alwaysBackToShopButton=true
      }else{
        document.dispatchEvent(new Event(':passageinit'))
        if(change==='reopen')document.dispatchEvent(new Event(':passageend'))
      }
    },{capture:true,once:true}),change)
    await back.tap()
    assert.equal(await native(),'0',change+' must not deliver a stale native action')
    assert.ok(first && await first.evaluate(n=>!n.isConnected))
    await first.dispose()
    if(change==='reopen'){
      assert.ok(await back.evaluate(n=>document.activeElement===n))
      await page.keyboard.press('Escape')
      assert.equal(await native(),'1')
    }
    await released()
  }

  // Missing or late lifecycle notifications must not strand a modal lock.
  for(const change of ['outgoing','ambiguous','root']){
    await shop()
    await page.evaluate(change=>{
      const live=document.querySelector('#passage-clothing-shop')!
      if(change==='outgoing')live.classList.add('passage-out')
      else if(change==='root')document.querySelector('#clothingShop-div')!.id='former-store'
      else{
        const extra=document.createElement('section')
        extra.className='passage'
        extra.innerHTML='<button id="fresh">下一站</button>'
        extra.onclick=()=>extra.remove()
        live.after(extra)
      }
    },change)
    await released()
    assert.equal(await page.locator('[data-swn-shop]').count(),0)
    if(change==='ambiguous')await page.locator('#fresh').tap()
    await page.evaluate(()=>{
      document.querySelector('#passage-clothing-shop')!.classList.remove('passage-out')
      const root=document.querySelector('#former-store')
      if(root)root.id='clothingShop-div'
      window.dispatchEvent(new Event('resize'))
    })
    await released()
    assert.equal(await native(),'0')
    await page.evaluate(()=>document.dispatchEvent(new Event(':passageend')))
    await back.tap()
    assert.equal(await native(),'1')
    await released()
  }

  await shop()
  await page.evaluate(()=>{
    const live=document.querySelector('#passage-clothing-shop')!
    for(const name of ['notice','passage passage-out']){
      const peer=document.createElement('section')
      peer.className=name
      live.before(peer)
    }
  })
  await settle(page)
  assert.equal(await pane.count(),1)
  await back.tap()
  assert.equal(await native(),'1')
  await released()

  // presentSheet focuses the return button before the caller receives its
  // handle. Leaving from that focus event must retire the late handle too.
  for(const route of ['shop','wardrobe']){
    await page.goto(url+'?'+route)
    await page.evaluate(()=>document.addEventListener('focus',e=>{
      if(e.target instanceof Element && e.target.matches('[data-swn-return]')){
        document.body.dataset.left='yes'
        document.dispatchEvent(new Event(':passageinit'))
      }
    },true))
    if(route==='shop')await page.locator('.clothing-item').filter({hasText:'航标夹克'}).tap()
    else await page.getByRole('button',{name:'套装详情'}).tap()
    await settle(page)
    assert.equal(await page.locator('body').getAttribute('data-left'),'yes')
    assert.equal(await page.locator('[data-swn-shop],[data-swn-wardrobe],[data-swn-sheet],:popover-open,#ui-bar[inert]').count(),0,route)
  }

  // A retired wardrobe control must not create a new sheet or revive a layout.
  for(const label of ['套装详情','原始布局','分栏布局']){
    await page.goto(url+'?wardrobe')
    if(label==='分栏布局')await page.getByRole('button',{name:'原始布局',exact:true}).tap()
    const button=page.getByRole('button',{name:label,exact:true})
    await button.evaluate(n=>n.addEventListener('click',()=>{
      document.dispatchEvent(new Event(':passageinit'))
    },{capture:true,once:true}))
    await button.tap()
    await settle(page)
    assert.equal(await page.locator('[data-swn-wardrobe],[data-swn-wardrobe-tools],[data-swn-sheet],:popover-open,#ui-bar[inert]').count(),0,label)
    assert.equal(await page.locator('#log').textContent(),'换装 0 次')
  }
}
