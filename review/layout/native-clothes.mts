// Only called by the isolated home Loader test after the installed ZIPs,
// script cache and execution order have been checked. Never read a real save.
import type {Locator,Page} from 'playwright'
import assert from 'node:assert/strict'
import {checkFittingRow,checkWardrobeResize} from './wardrobe-edges.mts'
import {checkFilterResize,filterWidth,swipeUp} from './input-check.mts'
import {checkFilterBand,checkFilterViewport} from './filter-viewport.mts'
import {checkDepartmentNavigation} from './shop-navigation.mts'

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
export async function bedroom(page:Page,from:'title'|'start2'='title'){
  if(from==='title')await page.locator('#passages button').filter({hasText:/开始游戏[！!]$/}).click()
  await page.locator('#passage-start2').waitFor()
  await step(page,'Orphanage Intro')
  await step(page,'Bedroom')
  await page.locator('#passage-bedroom').waitFor()
}

// The wider panel now exposes the shirt at 876px. At 640px the same
// control must be revealed by a real swipe, without moving the portrait.
async function scrollToShirt(page:Page,shirt:Locator){
  await page.setViewportSize({width:1363,height:876})
  await page.locator('#wardrobeLinks').evaluate(n=>n.scrollIntoView({block:'center',behavior:'instant'}))
  const toggle=page.locator('#ui-bar-toggle')
  await toggle.tap()
  await page.locator('#ui-bar.stowed[data-swn-overview=folded]').waitFor()
  // The middle of the link can work even while the moving rail intercepts
  // the text. Check both points through the native margin transition.
  await page.waitForFunction(()=>{
    const tab=document.querySelector('#wardrobeLinks a.selected')!
    const r=tab.getBoundingClientRect()
    for(const x of [r.left+18,r.left+r.width/2]){
      const hit=document.elementFromPoint(x,r.top+r.height/2)
      if(!tab.contains(hit))throw Error('Part link covered by '+(hit?.id||hit?.localName))
    }
    return [...document.querySelectorAll('#ui-bar,#story')].every(el=>
      !el.getAnimations().some(a=>a instanceof CSSTransition))
  })
  const list=page.locator('#wardrobeList')
  const stable=()=>page.evaluate(()=>[scrollY,...['#img','#wardrobeLinks a.selected','[data-swn-magnify]'].map(s=>{
    const n=document.querySelector(s)!,r=n.getBoundingClientRect()
    if(!n.contains(document.elementFromPoint(r.x+r.width/2,r.y+r.height/2)))throw Error('Unreachable '+s)
    return [r.x,r.y,r.width,r.height]
  })])
  const hit=()=>shirt.evaluate(n=>{
    const r=n.getBoundingClientRect()
    return n.contains(document.elementFromPoint(r.x+r.width/2,r.y+r.height/2))
  })
  assert.equal(await hit(),true,'first shirt should fit at full height')
  await page.setViewportSize({width:1363,height:640})
  await page.waitForFunction(()=>document.querySelector('#wardrobeList')!.clientHeight<=418)
  await page.evaluate(()=>new Promise<void>(ok=>requestAnimationFrame(()=>requestAnimationFrame(()=>ok()))))
  const before=await stable()
  assert.equal(await hit(),false)
  await swipeUp(list,[12,48,100,160,208,232,240])
  assert.equal(await hit(),true)
  assert.deepEqual(await stable(),before)
  await toggle.tap()
  await page.locator('#ui-bar:not(.stowed)[data-swn-overview=desk]').waitFor()
  await page.setViewportSize({width:1280,height:800})
}

export async function checkWardrobe(page:Page,reload:()=>Promise<void>){
  await bedroom(page)
  const main=page.locator('#img > canvas.mainCanvas')
  const previous=await main.elementHandle()
  await step(page,'Wardrobe')
  // The old layer is briefly present and correctly bound at :passageend.
  // Exercise the subsequent CombatBody redraw, not this transient success.
  await page.waitForFunction(old=>!old!.isConnected,previous)
  await previous!.dispose()
  await main.waitFor()
  const art=page.locator('#sidebar-img-container > #img')
  const enlarge=page.getByRole('button',{name:'放大立绘',exact:true})
  const preview=page.getByRole('dialog',{name:'立绘预览',exact:true})
  const neighbors=page.locator('#characterTemperatureTooltip,#imgInv,#characterTooltip')
  const originals=await neighbors.elementHandles()
  assert.equal(originals.length,3)
  async function sidebar(changed=false){
    assert.ok(await neighbors.evaluateAll((nodes,refs)=>nodes.length===refs.length && nodes.every((node,i)=>{
      const r=node.getBoundingClientRect()
      const targets=document.elementsFromPoint(r.x+r.width/2,r.y+r.height/2)
      return node===refs[i] && (node.id==='characterTooltip'?targets.includes(node):node.contains(targets[0]!))
    }),originals),'temperature and inventory hit areas and the tooltip under the original canvas')
    // Start outside the portrait and use the live tooltip area, including
    // after zoom. An unrelated tooltip must not satisfy the popup check.
    const region=page.locator('#characterTooltip[tooltip]')
    await region.waitFor()
    const box=(await region.boundingBox())!
    const x=box.x+box.width/2,y=box.y+box.height/2
    await page.mouse.move(500,10)
    await page.mouse.move(x,y)
    await page.mouse.move(x+1,y)
    await page.locator('.tooltip-popup:visible').first().waitFor()
    const popup=page.locator('.tooltip-popup:visible')
    assert.equal(await popup.count(),1)
    assert.ok(await region.evaluate(n=>{
      const instance=Reflect.get(window,'jQuery')(n).data('tooltip-instance')?.[0]
      return instance?.matches('.tooltip-popup') && instance.isConnected &&
        !!instance.querySelector('.tooltip-body')?.textContent.trim()
    }),'the original character tooltip owns the displayed content')
    assert.equal((await popup.innerText()).includes('校服衬衫'),changed,'the caption follows the worn shirt')
    await page.mouse.move(500,10)
    await page.locator('.tooltip-popup:visible').first().waitFor({state:'hidden'})
    assert.equal(await page.locator('#img[data-swn-hint]').count(),0)
  }
  async function zoom(){
    // Compare the live layers for this open/close, including their native
    // crop and offset. Only game actions may replace them between checks.
    const layers=await art.locator('canvas').elementHandles()
    assert.ok(layers.length>=2)
    const framing=()=>art.evaluate((node,refs)=>{
      const box=node.getBoundingClientRect()
      return [...node.querySelectorAll('canvas')].map((layer,i)=>{
        const r=layer.getBoundingClientRect()
        return [layer===refs[i],...[(r.x-box.x)/box.width,(r.y-box.y)/box.height,
          r.width/box.width,r.height/box.height].map(x=>Math.round(x*1000))]
      })
    },layers)
    const crop=await framing()
    assert.ok(crop.length===layers.length && crop.every(([same])=>same))
    const before=(await art.boundingBox())!
    await enlarge.tap()
    await preview.waitFor()
    const after=(await art.boundingBox())!
    assert.ok(after.width>before.width && Math.abs(after.width/after.height-before.width/before.height)<.01)
    assert.deepEqual(await framing(),crop)
    assert.equal(await neighbors.evaluateAll(nodes=>nodes.some(n=>n.getClientRects().length)),false)
    await page.keyboard.press('Escape')
    await preview.waitFor({state:'detached'})
    assert.ok(await enlarge.evaluate(n=>n.matches(':focus')))
    assert.equal(await page.locator('#story[inert],:popover-open,[data-swn-zoomed]').count(),0)
    assert.deepEqual(await framing(),crop)
    for(const layer of layers)await layer.dispose()
  }
  await sidebar()
  await zoom()
  await sidebar()
  const upper=page.locator('#wardrobeLinks a').filter({hasText:/^\s*上装\s*$/})
  await upper.click()
  assert.ok(await upper.evaluate(n=>n.matches('.selected:focus')),'category focus after native redraw')
  // Keep the original 1.0 list scroller and native focus checks. The new
  // compact projection has its own per-frame and dispatch assertions.
  await page.locator('[data-swn-more] summary').click()
  await page.locator('[data-swn-inventory]').waitFor({state:'detached'})
  const shirt=page.locator('#wardrobeList .wardrobeItem a').filter({hasText:/^\s*校服衬衫\s*$/})
  await scrollToShirt(page,shirt)
  const canvas=await main.elementHandle()
  const chosen=await shirt.elementHandle()
  const wearing=()=>page.evaluate(()=>(window as unknown as Game).SugarCube.State.variables.worn.upper?.name)
  assert.notEqual(await wearing(),'school shirt')
  await shirt.click()
  assert.equal(await wearing(),'school shirt')
  assert.ok(await upper.evaluate(n=>n.matches('.selected:focus')),'return to selected category after wear')
  assert.ok(await chosen!.evaluate(n=>!n.isConnected))
  assert.ok(await canvas!.evaluate(n=>n===document.querySelector('#img > canvas.mainCanvas')))
  await page.waitForFunction(old=>!old!.isConnected,canvas)
  await main.waitFor()
  await sidebar(true)
  assert.ok(await upper.evaluate(n=>n.matches('.selected:focus')),'hover must not move category focus')
  await page.setViewportSize({width:1363,height:876})
  await page.locator('#ui-bar-toggle').tap()
  await page.locator('#ui-bar.stowed[data-swn-overview=folded]').waitFor()
  await checkFittingRow(page,'wide','organize')
  await zoom()
  await page.locator('#ui-bar-toggle').tap()
  await page.locator('#ui-bar:not(.stowed)[data-swn-overview=desk]').waitFor()
  await checkWardrobeResize(page)
  await page.setViewportSize({width:390,height:700})
  await page.locator('#passage-wardrobe > #passage-content[data-swn-wardrobe=compact]').waitFor()
  const rail=page.locator('#ui-bar')
  if(!await rail.evaluate(n=>n.classList.contains('stowed')))await page.locator('#ui-bar-toggle').tap()
  await page.locator('#ui-bar.stowed[data-swn-overview=sheet]').waitFor()
  await checkFittingRow(page,'compact','organize')
  await enlarge.scrollIntoViewIfNeeded()
  await zoom()
  assert.equal(await wearing(),'school shirt')
  for(const el of [...originals,canvas,chosen])await el?.dispose()
  assert.equal(await page.locator('[data-swn-shop],.canvas-mannequin,.error').count(),0)
  await page.setViewportSize({width:390,height:844})
  await reload()
  assert.equal(await wearing(),'school shirt')
  assert.ok(await upper.evaluate(n=>n.matches('.selected')))
  const sets=page.locator('#listoutfits')
  const entry=page.getByRole('button',{name:'套装详情',exact:true})
  const items=sets.locator('a,button:not([data-swn-return]),input,select,textarea,summary')
  const source=await sets.elementHandle()
  const refs=await items.elementHandles()
  assert.ok(source && refs.length>0)
  const retained=async()=>{
    assert.ok(await source.evaluate(n=>n===document.querySelector('#listoutfits')))
    assert.ok(await items.evaluateAll((nodes,old)=>nodes.length===old.length && nodes.every((n,i)=>n===old[i]),refs))
  }
  await entry.tap()
  await page.locator('#listoutfits:popover-open').waitFor()
  await retained()
  await page.getByRole('button',{name:'返回衣柜',exact:true}).tap()
  await retained()
  assert.ok(await entry.evaluate(n=>n.matches(':focus')))
  assert.equal(await page.locator(':popover-open,[data-swn-return],#ui-bar[inert],.error').count(),0)
  for(const el of [source,...refs])await el.dispose()
  return refs.length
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

// A tap on the sheet header delegates to the game's Back link. Escape
// goes straight to that same link. Count the two targets separately.
async function returnToList(page:Page,via:'tap'|'Escape'){
  const list=page.locator('#clothes-list')
  const trace=await list.evaluateHandle(root=>{
    const header=root.querySelector('[data-swn-return]')
    const back=root.querySelector(':scope > .button-back-to-shop > a')
    if(!header || !back)throw Error('Missing detail return controls')
    const calls:string[]=[]
    const record=(e:MouseEvent)=>{
      const path=e.composedPath()
      if(path.includes(header) && e.isTrusted && e instanceof PointerEvent && e.pointerType==='touch')calls.push('tap')
      else if(path.includes(back) && !e.isTrusted)calls.push('native')
      else calls.push('unexpected')
    }
    window.addEventListener('click',record,true)
    return ()=>{
      window.removeEventListener('click',record,true)
      return {calls,released:!header.isConnected && !back.isConnected,retained:root.isConnected}
    }
  })
  let result
  try{
    if(via==='tap')await list.locator('[data-swn-return]').tap()
    else await page.keyboard.press('Escape')
    await page.locator('#clothes-list[data-swn-shop=browse]').waitFor()
  }finally{
    result=await trace.evaluate(read=>read())
    await trace.dispose()
  }
  assert.deepEqual(result,{calls:via==='tap'?['tap','native']:['native'],released:true,retained:true})
}

export async function enterStore(page:Page,from:'title'|'start2'){
  await bedroom(page,from)
  // Controlled arrival, then navigate and interact through the actual links.
  // No money, shop inventory, selection, wardrobe or story flags injected.
  await page.evaluate(()=>{(window as unknown as Game).SugarCube.Engine.play('Shopping Centre Top')})
  await page.locator('#passage-shopping-centre-top').waitFor()
  await step(page,'Clothing Shop')
  await page.locator('#passage-clothing-shop').waitFor()
}

export async function checkStore(page:Page,report:(s:string)=>void){
  await enterStore(page,'title')
  const root=page.locator('#clothingShop-div')
  await root.locator('a').filter({hasText:/查看头饰$/}).click()
  const mode=async(name:string)=>{await page.locator('#clothes-list[data-swn-shop='+name+']').waitFor()}
  await mode('browse')
  const search=root.locator('.searchBar input')
  const detail=root.locator('.clothing-details')
  const canvas=detail.locator('#mannequin canvas.canvas-mannequin')
  const cap=root.locator('.clothing-item:visible').filter({hasText:/棒球帽/})
  const feather=root.locator('.clothing-item:visible').filter({hasText:/羽毛帽/})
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
  const size=await page.locator('#passage-clothing-shop > #passage-content').evaluate(n=>parseFloat(getComputedStyle(n).fontSize))
  assert.ok(Math.abs(size-19.2)<.1)
  report('Store: controlled mall entry, 120%, native cap search, replacement and focus; list '+wide.list)
  await cap.click()
  await mode('split')
  const writing=await filterWidth(search)
  assert.match(await detail.innerText(),/棒球帽/)
  const original=await canvas.elementHandle()
  const filter=await search.elementHandle()
  await search.focus()
  await search.evaluate(field=>(field as HTMLInputElement).setSelectionRange(1,3))
  for(const [width,height,layout] of [[390,444,'browse'],[390,700,'browse'],[1280,800,'split']] as const){
    await page.setViewportSize({width,height})
    await mode(layout)
    await filterWidth(search)
    assert.ok(await search.evaluate((n,prior)=>n===prior && document.activeElement===n &&
      n instanceof HTMLInputElement && n.selectionStart===1 && n.selectionEnd===3,filter))
    assert.equal(await search.inputValue(),'cap')
    assert.ok(await canvas.evaluate((n,c)=>n===c,original))
  }
  report('Store: focused filter wins over detail at 390×444 and after expansion; selection and mannequin retained')
  // A locator retry can scroll a visible card to the top before the
  // pointer goes down. Hit the existing row without moving the viewport.
  async function pickFeather(){
    const point=await feather.evaluate(row=>{
      const r=row.getBoundingClientRect()
      const x=r.x+r.width/2,y=r.y+r.height/2
      return row.contains(document.elementFromPoint(x,y))?{x,y}:null
    })
    assert.ok(point,'The feathered cap must already be in view')
    await page.mouse.click(point.x,point.y)
  }
  await pickFeather()
  await mode('split')
  assert.match(await detail.innerText(),/羽毛帽/)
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
  await returnToList(page,'Escape')
  const narrow=await widthCheck()
  const writingNarrow=await filterWidth(search)
  const active=await visible()
  assert.equal(active.name,'羽毛帽')
  assert.ok(active.hit,JSON.stringify(active))
  report('Store: 390×700, original canvas across resize; Escape, focus and hit; search right '+narrow.right+', content '+writingNarrow)
  // Return immediately while the rail is folding. If the margin shifts
  // after focus returns, the anchor can end up above the top edge.
  await page.setViewportSize({width:1280,height:800})
  await cap.click()
  await mode('split')
  await feather.evaluate(row=>row.scrollIntoView({block:'start',behavior:'instant'}))
  await pickFeather()
  await page.setViewportSize({width:390,height:700})
  await mode('sheet')
  await page.keyboard.press('Escape')
  await mode('browse')
  await page.locator('#story').evaluate(async story=>{
    await Promise.allSettled(story.getAnimations()
      .filter(a=>a instanceof CSSTransition && a.transitionProperty==='margin-left')
      .map(a=>a.finished))
  })
  const returned=await visible()
  assert.equal(returned.name,'羽毛帽')
  assert.ok(returned.hit,JSON.stringify(returned))
  assert.deepEqual(await data(),values)
  report('Store: top-edge result still focused and hittable after rotation, Escape and rail reflow')
  await checkFilterResize(page,search)
  const writingSmall=await filterWidth(search)
  await widthCheck()
  await checkFilterViewport(page,search)
  // Reproduce the tablet's window resize and one-result redraw separately.
  // Start at the top. The old row centre then hit the folded rail, not the item.
  await search.focus()
  await page.evaluate(()=>window.scrollTo({top:0,behavior:'instant'}))
  await page.setViewportSize({width:320,height:419})
  await search.fill('羽毛')
  await cap.waitFor({state:'detached'})
  await mode('browse')
  const bar=await page.locator('#ui-bar.stowed[data-swn-overview=sheet]').boundingBox()
  assert.ok(bar)
  await checkFilterBand(search,0,bar.y)
  assert.ok(await search.evaluate(n=>n instanceof HTMLInputElement && n.selectionStart===2 && n.selectionEnd===2))
  const result=await feather.boundingBox()
  assert.ok(result)
  await page.touchscreen.tap(result.x+result.width/2,result.y+result.height/2)
  await mode('sheet')
  // At 320px the colours move below the model. The native gender
  // control must stay with the model when the columns wrap.
  const gender=detail.locator('#mannequin > .mannequin-gender-textbutton')
  await gender.waitFor()
  const alignment=await gender.evaluate(button=>{
    const b=button.getBoundingClientRect(),m=button.parentElement!.getBoundingClientRect()
    return {offset:Math.abs(b.left+b.width/2-m.left-m.width/2),height:b.height,top:b.top-m.bottom}
  })
  assert.ok(alignment.offset<=1 && alignment.height>=44 && alignment.top>=-1,
    'Displaced mannequin action '+JSON.stringify(alignment))
  await returnToList(page,'tap')
  assert.equal(await search.inputValue(),'羽毛')
  assert.ok((await visible()).hit)
  assert.deepEqual(await data(),values)
  await search.fill('cap')
  await cap.waitFor()
  await page.setViewportSize({width:320,height:480})
  report('Store: docked IME geometry, modeled visual resize, and direct 320×419 result tap with preserved search and return')
  await feather.tap()
  await mode('sheet')
  await page.setViewportSize({width:320,height:250})
  await returnToList(page,'tap')
  for(const height of [250,480]){
    await page.setViewportSize({width:320,height})
    const focus=await visible()
    assert.equal(focus.name,'羽毛帽')
    assert.ok(focus.hit,JSON.stringify(focus))
    assert.equal(await search.inputValue(),'cap')
  }
  assert.deepEqual(await data(),values)
  report('Store: filter and clear button reachable at 390×348 and 320×250, 320 px input content '+writingSmall+'; Escape and tap each delegated once, selection retained after expansion')
  await page.setViewportSize({width:390,height:700})
  await feather.tap()
  await mode('sheet')
  const trial=detail.locator('.try-button').filter({hasText:/试穿\s*$/})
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
  assert.equal((await visible()).name,'棒球帽')
  assert.deepEqual(await data(),tried)
  report('Store: native try-on, explicit return and shade, trial retained without checkout')
  // A single new-game hat fits the initial balance. Use the real native buy
  // action without injecting money or clicking through a confirmation.
  assert.equal(values.money,500)
  await root.locator('.clothing-item:visible').filter({hasText:/报童帽/}).tap()
  await mode('sheet')
  const purchase=detail.locator('.buy-button-inner').filter({hasText:/购买并穿戴/})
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
  assert.equal((await visible()).name,'报童帽')
  assert.ok((await visible()).hit)
  await root.locator('.button-back-to-shop').tap()
  await page.locator('#clothes-list').waitFor({state:'detached'})
  assert.equal(await page.locator('[data-swn-return],:popover-open,[data-swn-shop],.error').count(),0)
  assert.equal(await page.locator('#ui-bar').evaluate(el=>el.hasAttribute('inert')),false)
  report('Store: one new-game buy-and-wear, balance 500 to 0, original item hit after shortcut renumbering, department exit')
  await checkDepartmentNavigation(page,root)
  assert.deepEqual(await data(),bought)
  report('Store: department entry at 390 and 320 px, first result visible, tap, Enter and numbered shortcuts return to the original link, including the last department after numbering')
}
