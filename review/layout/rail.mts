// Run against the actual Loader and the offline character sample. Inspect
// positions relative to the native sky, never export a game image or text.
import assert from 'node:assert/strict'
import type {Page} from 'playwright'
import {watchResizeErrors} from './resize-check.mts'

const settle=(p:Page)=>p.evaluate(()=>new Promise<void>(ok=>requestAnimationFrame(()=>requestAnimationFrame(()=>ok()))))
const canvases='#story-caption :is(#canvasSkybox,#sidebar-img-container) canvas'

// The loading screen can hide a live rail without replacing the passage.
// Exercise the actual 0 × 0 transition without resetting a game session.
async function hideAndReveal(p:Page){
  const checkErrors=await watchResizeErrors(p)
  const gate=await p.addStyleTag({content:'#ui-bar {display:none!important}'})
  try{
    await settle(p)
    assert.equal(await p.locator('#ui-bar').evaluate(n=>n.clientWidth),0)
    assert.equal(await p.locator('[data-swn-shade]').count(),0)
  }finally{
    await gate.evaluate(n=>{n.parentNode?.removeChild(n)})
    await gate.dispose()
    await settle(p)
    await checkErrors()
  }
}

// A launcher can deliver the caption and all three layers while the native bar is
// still hidden. Revealing it need not send a passage or window resize event.
export async function checkHiddenStart(p:Page){
  await p.addInitScript(()=>{
    const gate=new CSSStyleSheet()
    gate.replaceSync('#ui-bar {display:none!important}')
    document.adoptedStyleSheets=[...document.adoptedStyleSheets,gate]
    Reflect.set(window,'showNativeRail',()=>{gate.replaceSync('')})
  })
  for(const width of [1280,390]){
    await p.setViewportSize({width,height:700})
    await p.reload()
    const rail=p.locator('#ui-bar')
    await p.locator('#ui-bar-toggle[data-swn-time]').waitFor({state:'attached'})
    assert.equal(await rail.evaluate(el=>el.clientWidth),0)
    assert.equal(await rail.getAttribute('data-swn-overview'),null)
    const layer=await p.locator('#img canvas.mainCanvas').elementHandle()
    assert.ok(layer)
    await p.evaluate(()=>Reflect.get(window,'showNativeRail')())
    await settle(p)
    const mode=width===390?'sheet':'desk'
    assert.equal(await rail.getAttribute('data-swn-overview'),mode,'a hidden mount must recover when the rail becomes measurable')
    assert.ok(await layer.evaluate(el=>el===document.querySelector('#img canvas.mainCanvas')))
    await layer.dispose()
    if(mode==='sheet'){
      assert.equal(await p.locator('[data-swn-shade]').count(),0)
      await p.locator('#ui-bar-toggle').tap()
      await p.locator('[data-swn-shade]').waitFor()
    }
    await withinFrame(p)
    assert.equal(await rail.evaluate(el=>(el as HTMLElement).style.getPropertyValue('--swn-frame')),'280px')
    assert.equal(await p.locator('#sw-next-settings').count(),1)
  }
}

export async function withinFrame(p:Page){
  const clipped=await p.locator('#ui-bar-body').evaluate(frame=>{
    const bounds=frame.getBoundingClientRect()
    return ['canvasSkybox','img','stats'].filter(id=>{
      const current=document.getElementById(id)!.getBoundingClientRect()
      return current.x<bounds.x-.25 || current.right>bounds.right+.25 ||
        current.y<bounds.y-.25 || current.bottom>bounds.bottom+.25
    })
  })
  assert.deepEqual(clipped,[],'character, sky and status must fit inside the live frame')
}

export async function aperture(p:Page){
  return p.evaluate(()=>{
    const nodes=['#canvasSkybox','#canvasSkybox canvas','#img','#img > canvas','#imgInv','#characterTooltip',
      '#characterTemperatureTooltip','#stats']
    const root=document.getElementById('canvasSkybox')!.getBoundingClientRect()
    return nodes.flatMap(selector=>Array.from(document.querySelectorAll('#story-caption '+selector),node=>{
      const r=node.getBoundingClientRect()
      const pixels=node instanceof HTMLCanvasElement?[node.width,node.height]:[]
      return {selector,box:[r.x-root.x,r.y-root.y,r.width,r.height].map(Math.round),pixels}
    }))
  })
}

export async function checkRail(p:Page){
  const bar=p.locator('#ui-bar'),toggle=p.locator('#ui-bar-toggle')
  const shade=p.locator('[data-swn-shade]')
  const content=p.locator('#storyCaptionContent')
  const page=p.locator('#passages > .passage')
  const layers=await p.locator(canvases).elementHandles()
  assert.ok(layers.length>=3)
  const shape=await aperture(p)
  const events=await toggle.evaluateHandle(el=>{
    let clicks=0
    const count=()=>{clicks++}
    el.addEventListener('click',count)
    return (stop=false)=>{if(stop)el.removeEventListener('click',count);return clicks}
  })
  async function state(open:boolean,count:number) {
    await p.locator('#ui-bar-toggle[aria-expanded="'+open+'"]').waitFor()
    await settle(p)
    assert.equal(await bar.getAttribute('data-swn-overview'),'sheet')
    assert.equal(await toggle.getAttribute('aria-expanded'),String(open))
    assert.equal(await toggle.evaluate(e=>e.closest('#ui-bar')!.classList.contains('stowed')),!open)
    assert.equal(await shade.count(),Number(open))
    assert.equal(await events.evaluate(read=>read()),count)
    assert.equal(await page.evaluate(e=>e.hasAttribute('inert')),open)
    const rect=await toggle.boundingBox()
    assert.ok(rect && rect.height>=44 && rect.y>0)
    if(open){
      await withinFrame(p)
      assert.deepEqual(await aperture(p),shape)
      assert.ok(await content.evaluate(e=>e.clientHeight>=88 && e.getBoundingClientRect().bottom<=innerHeight+1))
    }
  }
  await state(true,0)
  await p.keyboard.press('Escape')
  await state(false,1)
  assert.ok(await toggle.evaluate(el=>el.matches(':focus')))
  await hideAndReveal(p)
  await state(false,1)
  const text=await page.boundingBox()
  await toggle.tap()
  await state(true,2)
  await hideAndReveal(p)
  await state(true,2)
  assert.equal(await content.evaluate(el=>el.scrollTop),0)
  await p.touchscreen.tap(110,90)
  await state(false,3)
  assert.deepEqual(await page.boundingBox(),text)
  await toggle.press('Enter')
  await state(true,4)
  // Injected touch in desktop Chrome. Do not infer tablet feel or system Back.
  const cdp=await p.context().newCDPSession(p)
  async function pull(dy:number,cancel=false){
    const b=(await toggle.boundingBox())!
    const point=(delta:number)=>({x:b.x+b.width/2,y:b.y+b.height/2+delta})
    await cdp.send('Input.dispatchTouchEvent',{type:'touchStart',touchPoints:[point(0)]})
    // Exercise multiple moves under one capture, including a small final move.
    for(const step of [.15,.5,.8,.96,1]){
      await cdp.send('Input.dispatchTouchEvent',{type:'touchMove',touchPoints:[point(dy*step)]})
    }
    await cdp.send('Input.dispatchTouchEvent',{type:cancel?'touchCancel':'touchEnd',touchPoints:[]})
  }
  try{
    await pull(68,true)
    await state(true,4)
    await pull(25)
    await state(true,4)
    await pull(72)
    await state(false,5)
    await toggle.tap({position:{x:48,y:20}})
    await state(true,6)
  }finally{await cdp.detach()}
  const head=await toggle.boundingBox()
  assert.ok(head)
  await p.mouse.move(head.x+70,head.y+15)
  await p.mouse.down()
  await p.mouse.move(head.x+70,head.y+86)
  await p.mouse.up()
  await state(false,7)
  await toggle.click()
  await state(true,8)
  const journal=p.locator('#overlayButtons button').filter({hasText:/^(JOURNAL|日志)$/i})
  const opened=await journal.evaluateHandle(el=>{
    let calls=0
    const count=()=>calls++
    el.addEventListener('click',count)
    return ()=>{el.removeEventListener('click',count);return calls}
  })
  await journal.click()
  await p.locator('#customOverlay[data-overlay=journal]').waitFor()
  await shade.waitFor({state:'detached'})
  assert.ok(await content.evaluate(el=>el.scrollTop>0))
  assert.equal(await opened.evaluate(read=>read()),1)
  await opened.dispose()
  await p.locator('#customOverlayContainer .customOverlayClose').click()
  await shade.waitFor()
  await state(true,8)
  await p.keyboard.press('Escape')
  await state(false,9)
  await toggle.click()
  await state(true,10)
  assert.equal(await content.evaluate(el=>el.scrollTop),0)
  for(const [width,height,mode] of [[320,620,'sheet'],[844,390,'desk'],[1280,800,'desk']] as const) {
    await p.setViewportSize({width,height})
    await settle(p)
    assert.equal(await bar.getAttribute('data-swn-overview'),mode)
    assert.equal(await shade.count(),Number(mode==='sheet'))
    await withinFrame(p)
    assert.deepEqual(await aperture(p),shape)
    const hit=await p.locator('#img').evaluate(e=>{
      const r=e.getBoundingClientRect()
      return r.y>=44 && r.bottom<=innerHeight && r.x>=0 && r.right<=innerWidth &&
        e.contains(document.elementFromPoint(r.x+r.width/2,r.y+r.height/2))
    })
    assert.ok(hit,'original image reachable at '+width)
  }
  assert.equal(await page.evaluate(e=>e.hasAttribute('inert')),false)
  const live=await p.locator(canvases).evaluateAll((after,before)=>after.length===before.length &&
    after.every((node,i)=>node===before[i]),layers)
  assert.ok(live)
  for(const layer of layers)await layer.dispose()
  assert.equal(await events.evaluate(read=>read(true)),10)
  await events.dispose()
  await checkFocusedResize(p)
  return shape
}

// Keep the actual return target usable across a layout change. A focused
// element below the scrollport passes a focus-only check on Android.
export async function checkFocusedResize(p:Page){
  const entry=p.locator('#sw-next-settings')
  const modal=p.getByRole('dialog',{name:'界面设置'})
  await entry.click()
  await modal.waitFor()
  await p.keyboard.press('Escape')
  await modal.waitFor({state:'hidden'})
  const original=await entry.elementHandle()
  assert.ok(original)
  for(const [width,height] of [[1280,800],[390,700],[700,450],[1280,800]] as const){
    await p.setViewportSize({width,height})
    await settle(p)
    const at=await original.evaluate(el=>{
      const list=el.closest('#storyCaptionContent')!.getBoundingClientRect()
      const r=el.getBoundingClientRect()
      return {same:document.activeElement===el,top:r.top-list.top,bottom:list.bottom-r.bottom,
        reached:el.contains(document.elementFromPoint(r.x+r.width/2,r.y+r.height/2))}
    })
    assert.ok(at.same && at.top>=-.5 && at.bottom>=-.5 && at.reached,
      'focused settings must remain in the visible list at '+width+'x'+height+' '+JSON.stringify(at))
  }
  await original.dispose()
}

// Neutral artwork only. The actual game check above never reads canvas pixels.
export async function checkSample(p:Page) {
  const toggle=p.locator('#ui-bar-toggle')
  const grip=p.locator('.grip')
  const shade=p.locator('[data-swn-shade]')
  const art=p.locator('#img')
  const clock=()=>toggle.getAttribute('data-swn-time')
  const shape=await aperture(p)
  for(const format of [200,360,600]){
    await p.locator('#img[data-drawn]').waitFor()
    const ink=()=>art.evaluate(el=>Array.from(el.querySelectorAll('canvas'),c=>{
      const pixels=c.getContext('2d')!.getImageData(0,0,c.width,c.height).data
      return pixels.reduce((hash,n)=>Math.imul(hash^n,16777619),0)
    }))
    const initial=await ink()
    const signature=(await aperture(p)).filter(item=>item.selector==='#img > canvas')
    assert.ok(signature.length===3 && signature.every(item=>item.pixels[0]===format))
    await art.click()
    await p.locator('#img[data-drawn]').waitFor()
    const after=await ink()
    assert.equal(initial[0],after[0])
    assert.notEqual(initial[1],after[1])
    assert.equal(initial[2],after[2])
    await p.locator('#portrait-format').click()
  }
  await p.locator('#img[data-drawn]').waitFor()
  assert.deepEqual(await aperture(p),shape)
  const next=p.locator('a[href="#next"]')
  const y=(await next.boundingBox())!.y
  await p.locator('.pack button').click()
  await p.locator('#contents').waitFor()
  await p.locator('.pack button').click()
  assert.equal((await next.boundingBox())!.y,y)
  await p.setViewportSize({width:390,height:700})
  await shade.waitFor()
  await toggle.tap()
  const link=p.locator('a[href="#tide"]')
  await link.evaluate(e=>e.scrollIntoView({block:'start'}))
  const box=await link.boundingBox()
  assert.ok(box)
  const tap=()=>p.touchscreen.tap(box.x+box.width/2,box.y+box.height/2)
  await toggle.tap()
  await shade.waitFor()
  await tap()
  await shade.waitFor({state:'detached'})
  assert.equal(await p.locator('dialog[open]').count(),0)
  assert.deepEqual(await link.boundingBox(),box)
  await tap()
  const overlay=p.locator('#customOverlayContainer[open]')
  await overlay.waitFor()
  await p.keyboard.press('Escape')
  await overlay.waitFor({state:'detached'})
  const retired=await art.elementHandle()
  const anchor=await toggle.elementHandle()
  assert.ok(retired && anchor)
  assert.equal(await clock(),'17:40')
  await next.click()
  await p.locator('#img[data-drawn]').waitFor({state:'attached'})
  assert.equal(await retired.evaluate(el=>el.isConnected),false)
  assert.ok(await toggle.evaluate((el,old)=>el===old,anchor))
  assert.equal(await clock(),'17:50')
  assert.equal(await grip.count(),1)
  await toggle.click()
  await shade.waitFor()
  const modal=p.getByRole('dialog',{name:'界面设置'})
  await p.locator('#sw-next-settings').click()
  await modal.waitFor()
  assert.equal(await shade.evaluate(el=>getComputedStyle(el).opacity),'0')
  await p.keyboard.press('Escape')
  await modal.waitFor({state:'hidden'})
  assert.equal(await toggle.getAttribute('aria-expanded'),'true')
  await p.keyboard.press('Escape')
  await shade.waitFor({state:'detached'})

  const canvas=await p.locator('#img > canvas.mainCanvas').elementHandle()
  assert.ok(canvas)
  await canvas.evaluate(el=>el.remove())
  await p.locator('[data-swn-overview]').waitFor({state:'detached'})
  assert.equal(await toggle.getAttribute('aria-label'),'切换侧栏')
  assert.equal(await clock(),null)
  await art.evaluate((box,c)=>box.insertBefore(c,box.lastElementChild),canvas)
  await p.locator('[data-swn-overview=sheet]').waitFor()
  await toggle.click()
  await shade.waitFor()
  await p.evaluate(()=>{
    const c=document.querySelector('#img canvas.mainCanvas')!
    c.after(c.cloneNode())
  })
  await shade.waitFor({state:'detached'})
  assert.equal(await p.locator('.passage[inert], [data-swn-overview]').count(),0)
  await p.locator('#img canvas.mainCanvas').last().evaluate(e=>e.remove())
  await shade.waitFor()
  // A skin whose aperture exceeds the frame by even one pixel keeps its
  // own native positioning. Restoring the original size re-enables the view.
  await art.evaluate(el=>el.style.width='217px')
  await shade.waitFor({state:'detached'})
  assert.equal(await p.locator('[data-swn-overview]').count(),0)
  await art.evaluate(el=>el.style.removeProperty('width'))
  await shade.waitFor()
  await p.setViewportSize({width:390,height:350})
  await shade.waitFor({state:'detached'})
  assert.equal(await toggle.getAttribute('aria-label'),'切换侧栏')
  await p.setViewportSize({width:390,height:700})
  await shade.waitFor()
  await p.evaluate(()=>{
    document.dispatchEvent(new Event(':passageinit'))
    document.querySelector('#story-caption')!.remove()
    document.dispatchEvent(new Event(':passageend'))
  })
  assert.equal(await p.locator('.passage[inert], [data-swn-shade], [data-swn-overview], #sw-next-settings, .grip').count(),0)
  assert.equal(await toggle.getAttribute('aria-label'),'切换侧栏')
  assert.equal(await toggle.getAttribute('aria-expanded'),null)
  await Promise.all([retired.dispose(),anchor.dispose(),canvas.dispose()])
}
