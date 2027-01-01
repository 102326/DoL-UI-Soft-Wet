import assert from 'node:assert/strict'
import type {Page} from 'playwright'
import {settle} from './desk-settings.mts'
import {once} from './save-cycle.mts'

export async function checkShopCompare(p:Page,report:(s:string)=>void,fixed=false){
  const trigger=p.locator('[data-swn-store-title] [data-swn-compare]')
  const modal=p.locator('dialog.shop-comparison[open]')
  const items=modal.locator('.choice')
  const pin=modal.locator('.pin')
  const locate=modal.locator('.locate')
  const live=p.locator('#shop-list-pages > .clothing-shop-page:not(.hidden,[hidden])')
  const ledger=await live.evaluateHandle(page=>{
    const vars=Reflect.get(window,'SugarCube').State.variables
    const stamp=()=>JSON.stringify([vars.worn,vars.clothes_choice,vars.tryOn,vars.money,vars.shopPage])
    let clicks=0
    const click=()=>{clicks++}
    page.addEventListener('click',click,true)
    const first=stamp()
    return {ok:()=>page.isConnected && stamp()===first && !clicks,stop:()=>page.removeEventListener('click',click,true)}
  })
  const check=async()=>{
    assert.ok(await ledger.evaluate(l=>l.ok()),'Item dispatch or state changed in preview')
    assert.equal(await p.locator('#clothes-list [data-swn-chosen],#clothes-list .try-buttons').count(),0)
  }
  try{
    const begin=await p.evaluate(()=>scrollY)
    await once(trigger)
    await modal.waitFor()
    await settle(p)
    assert.ok(await items.count()>3)
    assert.equal(await modal.locator('a,form,select,[onclick]').count(),0)
    assert.match(await modal.locator('.base').innerText(),/发卡/)
    assert.equal(await modal.locator('[data-metric=integrity] small').count(),0)
    assert.ok(await modal.locator('.current .art img').first().isVisible())
    const pick=async(i:number)=>{
      const choice=items.nth(i)
      // Read the title text without price, pin label or template comments.
      const name=await choice.locator('.caption').evaluate(n=>[...n.childNodes]
        .filter(child=>child.nodeType===Node.TEXT_NODE).map(child=>child.textContent).join('').trim())
      assert.ok(name)
      await once(choice)
      assert.equal(await modal.locator('.current strong').textContent(),name)
      assert.equal(await choice.getAttribute('aria-pressed'),'true')
      await check()
    }
    await pick(1)
    if(!fixed){
      await p.keyboard.press('3')
      await settle(p)
      await check()
    }
    const previous=await modal.locator('.current strong').textContent()
    await once(pin)
    await pick(3)
    assert.equal(await modal.locator('.base strong').textContent(),previous)
    assert.equal(await modal.locator('.base dt').last().textContent(),'耐久上限')
    if(!fixed){
      const stamp=live.locator('.clothing-warmth[tooltip]').first()
      const restamp=()=>stamp.evaluate(el=>el.setAttribute('tooltip',el.getAttribute('tooltip')!))
      await restamp()
      await settle(p)
      assert.ok(await modal.isVisible(),'Reapplying the same tooltip should preserve the comparison')
      assert.equal(await p.locator('#ui-bar:not(.stowed)[data-swn-overview=desk]').count(),1)
      for(const [width,height] of [[390,780],[844,350],[320,460],[320,270],[1363,876]] as const){
        await p.setViewportSize({width,height})
        await settle(p)
        // The game can refresh a tooltip or link just after the sidebar
        // switches modes. Exercise that timing even when the list is idle.
        await restamp()
        await settle(p)
        assert.ok(await modal.isVisible(),'Comparison closed at '+width+'×'+height)
        assert.ok(await live.evaluate(n=>!n.closest('[inert]')),'Comparison source covered by the sidebar')
        assert.equal(await p.locator('[data-swn-shade]').count(),0)
        if(width===390)assert.equal(await p.locator('#ui-bar.stowed').count(),1)
        await check()
        await modal.evaluate(el=>{
          const root=el.getRootNode() as ShadowRoot
          for(const n of el.querySelectorAll('header button,footer button')){
            const r=n.getBoundingClientRect()
            if(r.left<0 || r.right>innerWidth || r.top<0 || r.bottom>innerHeight || r.height<44 ||
               !n.contains(root.elementFromPoint(r.x+r.width/2,r.y+r.height/2)))throw Error('Unreachable comparison action '+innerWidth+' '+n.className)
          }
          for(const n of el.querySelectorAll('.comparison-sheet,.details,article,dl,header,footer')){
            if(n.scrollWidth>n.clientWidth+1)throw Error('Comparison overflow '+innerWidth+' '+n.className)
          }
          if(innerHeight>=440 || innerWidth>=800){
            const last=el.querySelector('.current dl')!.getBoundingClientRect()
            const limit=el.querySelector('footer')!.getBoundingClientRect().top
            if(last.bottom>limit+1)throw Error('Metrics cut off '+JSON.stringify({width:innerWidth,last,limit}))
          }
        })
        assert.equal(await modal.locator('.base strong').textContent(),previous)
      }
    }
    await once(modal.locator('.dismiss'))
    await modal.waitFor({state:'detached'})
    assert.ok(await trigger.evaluate(n=>document.activeElement===n))
    assert.ok(Math.abs(begin-await p.evaluate(()=>scrollY))<2)
    await check()
    await once(trigger)
    assert.equal(await pin.getAttribute('aria-pressed'),'false')
    await pick(2)
    const name=await modal.locator('.current strong').textContent()
    await once(locate)
    await modal.waitFor({state:'detached'})
    await settle(p)
    const focused=await live.evaluate(page=>{
      const a=document.activeElement
      const r=a?.getBoundingClientRect()
      return !!r && r.bottom>0 && r.top<innerHeight && a?.matches('.clothing-name > a') && page.contains(a)?a.textContent:''
    })
    assert.ok(name && focused.endsWith(name),JSON.stringify({name,focused}))
    await check()
    if(!fixed){
      await once(trigger)
      const first=live.locator(':scope > .clothing-item.div-link').first()
      await first.evaluate(n=>n.setAttribute('data-sw-owner','test'))
      try{
        await modal.waitFor({state:'detached',timeout:2500})
        await check()
      }finally{await first.evaluate(n=>n.removeAttribute('data-sw-owner'))}
      await once(trigger)
      await live.evaluate(n=>{
        const copy=document.createElement('div')
        copy.className='clothing-shop-page page-0 hidden'
        copy.dataset.testDuplicate=''
        n.after(copy)
      })
      try{
        await modal.waitFor({state:'detached',timeout:2500})
        assert.equal(await trigger.count(),0)
        await check()
      }finally{await live.evaluate(n=>n.parentElement?.querySelector('[data-test-duplicate]')?.remove())}
      await once(trigger)
      await modal.waitFor()
      const price=live.locator('.clothing-price').first()
      const edit=await price.evaluateHandle(el=>{
        const walker=document.createTreeWalker(el,NodeFilter.SHOW_TEXT)
        for(let n=walker.nextNode();n;n=walker.nextNode()){
          const text=n as Text
          const before=text.data
          if(!/\d/.test(before))continue
          text.data=before.replace(/\d/,'12')
          return ()=>{text.data=before}
        }
        throw Error('Expected a numeric price')
      })
      try{
        await modal.waitFor({state:'detached',timeout:2500})
        await check()
      }finally{await edit.evaluate(restore=>restore());await edit.dispose()}
    }
    report('Clothing Shop · touch comparison, worn and pin, dismissal and explicit location. No row clicks or game changes')
  }finally{
    await ledger.evaluate(l=>l.stop())
    await ledger.dispose()
  }
}
