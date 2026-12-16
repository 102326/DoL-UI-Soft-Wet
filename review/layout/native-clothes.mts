// Only called by the isolated home Loader test after the two ZIP digests,
// script cache and execution order have been checked. Never read a real save.
import type {Page} from 'playwright'
import assert from 'node:assert/strict'

type Game=Window & {SugarCube:{
  Engine:{play:(name:string)=>unknown}
  State:{passage:string;variables:{
    money:number;worn:Record<string,{name:string}>
    tryOn:{tryingOn:Record<string,{name:string}>}
  }}
}}

async function step(page:Page,name:string){
  await page.locator('#passages > .passage:not(.passage-out) [data-passage="'+name+'"]:visible').click()
  await page.waitForFunction(dest=>(window as unknown as Game).SugarCube.State.passage===dest,name)
}
export async function bedroom(page:Page){
  await page.locator('#passages button').filter({hasText:/Start Game!/i}).click()
  await page.locator('#passage-start2').waitFor()
  await step(page,'Orphanage Intro')
  await step(page,'Bedroom')
  await page.locator('#passage-bedroom').waitFor()
}

export async function checkWardrobe(page:Page){
  await bedroom(page)
  await step(page,'Wardrobe')
  await page.locator('#wardrobeLinks a').filter({hasText:/^\s*Upper\s*$/i}).click()
  const shirt=page.locator('#wardrobeList .wardrobeItem a').filter({hasText:/^school shirt$/i})
  const canvas=await page.locator('#img > canvas.mainCanvas').elementHandle()
  const chosen=await shirt.elementHandle()
  const wearing=()=>page.evaluate(()=>(window as unknown as Game).SugarCube.State.variables.worn.upper?.name)
  assert.notEqual(await wearing(),'school shirt')
  await shirt.click()
  assert.equal(await wearing(),'school shirt')
  assert.ok(await chosen!.evaluate(n=>!n.isConnected))
  assert.ok(await canvas!.evaluate(n=>n===document.querySelector('#img > canvas.mainCanvas')))
  assert.equal(await page.locator('[data-swn-shop],.canvas-mannequin,.error').count(),0)
}

// Desktop protocol input to the real widget, not a physical keyboard. Hold
// both compositions longer than its 300 ms timer, including a pending word.
async function composing(page:Page){
  const input=page.locator('#clothes-list .searchBar input')
  const client=await page.context().newCDPSession(page)
  const type=(text:string)=>client.send('Input.imeSetComposition',{text,selectionStart:text.length,selectionEnd:text.length})
  const commit=(text:string)=>client.send('Input.insertText',{text})
  const original=await input.elementHandle()
  const observer=await page.evaluateHandle(()=>{
    const box=document.querySelector('#clothingShop-div')!
    let refreshes=0,inputs=0
    const watch=new MutationObserver(()=>refreshes++)
    watch.observe(box,{childList:true})
    const heard=()=>inputs++
    const peer=Reflect.get(window,'jQuery')(box)
    peer.on('input.probe',heard)
    return (stop=false)=>{
      if(stop){watch.disconnect();peer.off('input.probe',heard)}
      return {refreshes,inputs}
    }
  })
  async function stillTyping(){
    await page.waitForTimeout(420)
    assert.ok(await input.evaluate((n,old)=>n===old && document.activeElement===n,original),
      'the native search node must survive pre-edit')
  }
  try{
    await input.click()
    await type('ji')
    await stillTyping()
    await type('')
    await stillTyping()
    assert.equal(await input.inputValue(),'')
    await type('ji')
    await commit('夹')
    await type('ke')
    await stillTyping()
    assert.equal((await observer.evaluate(read=>read())).refreshes,0)
    // Retain the two registration slots, not the widget or its source, to
    // check that a turnover returns them to this build's original function.
    const released=await input.evaluateHandle(n=>{
      type Slot={handler:unknown}
      const slots:{input:Slot[],change:Slot[]}=Reflect.get(window,'jQuery')._data(n,'events')
      const first=slots.input.find(s=>slots.change.some(c=>s.handler===c.handler))!
      const second=slots.change.find(s=>s.handler===first.handler)!
      const mounted=first.handler
      return async()=>{
        if(mounted===first.handler || first.handler!==second.handler)return 'held or divergent'
        const code=Function.prototype.toString.call(first.handler).replaceAll('\r\n','\n')
        const bytes=await crypto.subtle.digest('SHA-256',new TextEncoder().encode(code))
        return Array.from(new Uint8Array(bytes),n=>n.toString(16).padStart(2,'0')).join('')
      }
    })
    await commit('克')
    await page.waitForFunction(prev=>!prev.isConnected,original)
    await page.waitForTimeout(360)
    assert.equal(await input.inputValue(),'夹克')
    assert.ok(await input.evaluate(n=>document.activeElement===n && (n as HTMLInputElement).selectionStart===2))
    assert.deepEqual(await observer.evaluate(read=>read()),{refreshes:1,inputs:6})
    assert.equal(await released.evaluate(read=>read()),'b813553cb076ea208770de405060a4b335fc0342b306717e1fa9cfc2c4724375')
    await released.dispose()
  }finally{
    await observer.evaluate(read=>read(true))
    await observer.dispose()
    await client.detach()
  }
}

export async function checkStore(page:Page,report:(s:string)=>void){
  await bedroom(page)
  // Controlled arrival, then navigate and interact through the actual links.
  // No money, shop inventory, selection, wardrobe or story flags injected.
  await page.evaluate(()=>{(window as unknown as Game).SugarCube.Engine.play('Shopping Centre Top')})
  await page.locator('#passage-shopping-centre-top').waitFor()
  await step(page,'Clothing Shop')
  const root=page.locator('#clothingShop-div')
  await root.locator('a').filter({hasText:/View Head Accessories/i}).click()
  const mode=async(name:string)=>{await page.locator('#clothes-list[data-swn-shop='+name+']').waitFor()}
  await mode('browse')
  const search=root.locator('.searchBar input')
  const detail=root.locator('.clothing-details')
  const canvas=detail.locator('#mannequin canvas.canvas-mannequin')
  const cap=root.locator('.clothing-item:visible').filter({hasText:/Baseball cap/i})
  const feather=root.locator('.clothing-item:visible').filter({hasText:/Feathered cap/i})
  const data=()=>page.evaluate(()=>{
    const v=(window as unknown as Game).SugarCube.State.variables
    return {wear:v.worn.head?.name,trial:v.tryOn.tryingOn.head?.name,money:v.money}
  })
  const visible=()=>page.evaluate(()=>{
    const el=document.activeElement!
    const r=el.getBoundingClientRect()
    const title=el.matches('.clothing-name > a') ? el.textContent.trim().slice(0,64) : el.tagName
    return {name:title.replace(/^\((Shift \+ )?\d+\)\s*/,''),y:r.y,h:r.height,
      hit:el.closest('.clothing-item')?.contains(document.elementFromPoint(r.x+r.width/2,r.y+r.height/2))}
  })
  const widthCheck=async()=>{
    const facts=await page.evaluate(()=>({
      width:innerWidth,doc:document.documentElement.scrollWidth,
      list:document.querySelector('#clothes-list')!.clientWidth,
      right:document.querySelector('.searchGroup')!.getBoundingClientRect().right
    }))
    assert.ok(facts.doc<=facts.width+1 && facts.right<=facts.width+1,JSON.stringify(facts))
    return facts
  }
  const usable=async()=>search.evaluate(n=>{
    const r=n.getBoundingClientRect()
    const css=getComputedStyle(n)
    const width=n.clientWidth-parseFloat(css.paddingLeft)-parseFloat(css.paddingRight)
    if(width<=48 || document.elementFromPoint(r.x+r.width/2,r.y+r.height/2)!==n){
      throw Error('Unusable search field '+JSON.stringify([width,r.x,r.y]))
    }
    return width
  })
  const values=await data()
  await composing(page)
  report('Desktop IME simulation: cancel, adjacent commits, original node retained until commit, one refresh, 6 peer inputs')
  const input=await search.elementHandle()
  await search.fill('cap')
  await page.waitForFunction(n=>!n.isConnected,input)
  await mode('browse')
  assert.equal(await search.inputValue(),'cap')
  assert.ok(await search.evaluate(n=>document.activeElement===n))
  const wide=await widthCheck()
  const size=await page.locator('#passage-clothing-shop').evaluate(n=>parseFloat(getComputedStyle(n).fontSize))
  assert.ok(Math.abs(size-19.2)<.1)
  report('Store: controlled mall entry, 120%, native cap search, replacement and focus; list '+wide.list)
  await cap.click()
  await mode('split')
  const writing=await usable()
  assert.match(await detail.innerText(),/baseball cap/i)
  const original=await canvas.elementHandle()
  const filter=await search.elementHandle()
  await search.focus()
  await search.evaluate(field=>(field as HTMLInputElement).setSelectionRange(1,3))
  for(const [width,height,layout] of [[390,444,'browse'],[390,700,'browse'],[1280,800,'split']] as const){
    await page.setViewportSize({width,height})
    await mode(layout)
    await usable()
    assert.ok(await search.evaluate((n,prior)=>n===prior && document.activeElement===n &&
      n instanceof HTMLInputElement && n.selectionStart===1 && n.selectionEnd===3,filter))
    assert.equal(await search.inputValue(),'cap')
    assert.ok(await canvas.evaluate((n,c)=>n===c,original))
  }
  report('Store: focused filter wins over detail at 390×444 and after expansion; selection and mannequin retained')
  await feather.click()
  await mode('split')
  assert.match(await detail.innerText(),/feathered cap/i)
  assert.ok(await original!.evaluate(n=>!n.isConnected))
  assert.ok(await feather.evaluate(n=>n.hasAttribute('data-swn-chosen')),'link numbering must not invalidate the item')
  const live=await canvas.elementHandle()
  const left=await feather.boundingBox(),right=await detail.boundingBox()
  assert.ok(left && right && left.x+left.width<=right.x+1 && right.x+right.width<=1281)
  assert.ok(await detail.evaluate(n=>n.scrollWidth<=n.clientWidth+1),'horizontal detail overflow')
  assert.deepEqual(await data(),values)
  report('Store: adjacent native choices, separate mannequin renewed, no auto-try or debit; search content '+writing)
  await page.setViewportSize({width:390,height:700})
  await mode('sheet')
  assert.ok(await live!.evaluate(n=>n===document.querySelector('.canvas-mannequin')))
  assert.equal(await search.inputValue(),'cap')
  assert.ok(await detail.evaluate(n=>n.scrollWidth<=n.clientWidth+1 && n.contains(document.activeElement)))
  await page.keyboard.press('Escape')
  await mode('browse')
  const narrow=await widthCheck()
  const writingNarrow=await usable()
  const active=await visible()
  assert.equal(active.name,'Feathered cap')
  assert.ok(active.hit,JSON.stringify(active))
  report('Store: 390×700, original canvas across resize; Escape, focus and hit; search right '+narrow.right+', content '+writingNarrow)
  await feather.tap()
  await mode('sheet')
  const trial=detail.locator('.try-button').filter({hasText:/Try On/i})
  await trial.tap()
  await mode('sheet')
  const tried=await data()
  assert.equal(tried.wear,'feathered cap')
  assert.equal(tried.trial,'feathered cap')
  assert.equal(tried.money,values.money)
  await page.locator('[data-swn-return]').tap()
  await mode('browse')
  assert.equal(await search.inputValue(),'cap')
  assert.ok((await visible()).hit)
  assert.deepEqual(await data(),tried)
  await cap.tap()
  await mode('sheet')
  await page.touchscreen.tap(180,20)
  await mode('browse')
  assert.equal((await visible()).name,'Baseball cap')
  assert.deepEqual(await data(),tried)
  report('Store: native try-on, explicit return and shade, trial retained without checkout')
  // A single new-game hat fits the initial balance. Use the real native buy
  // action without injecting money or clicking through a confirmation.
  assert.equal(values.money,500)
  await root.locator('.clothing-item:visible').filter({hasText:/Newsboy cap/i}).tap()
  await mode('sheet')
  const purchase=detail.locator('.buy-button-inner').filter({hasText:/Buy and wear/i})
  assert.match(await purchase.innerText(),/£5\b/)
  assert.ok(await purchase.evaluate(e=>e.clientHeight>=44 && e.clientWidth>=44))
  assert.ok(await detail.evaluate(n=>n.scrollWidth<=n.clientWidth+1))
  const ledger=await purchase.evaluateHandle(box=>{
    let taps=0, actions=0
    box.addEventListener('click',e=>{if(e.isTrusted)taps++},true)
    // linkifyDivs uses a jQuery-only event on the anchor and stops it
    // there. An ancestor's DOM listener sees only the original row tap.
    const anchor=Reflect.get(window,'jQuery')(box.querySelector('a'))
    anchor.on('click.probe',()=>actions++)
    return ()=>{anchor.off('click.probe');return {taps,actions}}
  })
  await purchase.tap()
  assert.deepEqual(await ledger.evaluate(read=>read()),{taps:1,actions:1})
  await ledger.dispose()
  const bought=await data()
  assert.equal(bought.money,0)
  assert.equal(bought.wear,'newsboy cap')
  await page.locator('[data-swn-return]').tap()
  await mode('browse')
  assert.deepEqual(await data(),bought)
  assert.equal((await visible()).name,'Newsboy cap')
  assert.ok((await visible()).hit)
  await root.locator('.button-back-to-shop').tap()
  await page.locator('#clothes-list').waitFor({state:'detached'})
  assert.equal(await page.locator('[data-swn-return],:popover-open,[data-swn-shop],.error').count(),0)
  assert.equal(await page.locator('#ui-bar').evaluate(el=>el.hasAttribute('inert')),false)
  report('Store: one new-game buy-and-wear, balance 500 to 0, original item hit after shortcut renumbering, department exit')
}
