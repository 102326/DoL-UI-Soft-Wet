import assert from 'node:assert/strict'
import type {Locator,Page} from 'playwright'
import {settle} from './desk-settings.mts'

const override='Emulation.setVirtualKeyboardGeometryOverride'

export async function checkDialogTyping(field:Locator){
  const listener=await field.page().evaluateHandle(()=>{
    const seen:string[]=[]
    const record=(e:Event)=>{if(e instanceof KeyboardEvent && e.key==='3')seen.push(e.type)}
    const types=['keydown','keypress','keyup']
    for(const key of types)document.addEventListener(key,record)
    return {seen,stop:()=>{for(const key of types)document.removeEventListener(key,record)}}
  })
  try{
    await field.press('3')
    assert.equal(await field.inputValue(),'3')
    assert.deepEqual(await listener.evaluate(l=>l.seen),[])
    await field.fill('')
  }finally{
    await listener.evaluate(l=>l.stop())
    await listener.dispose()
  }
}

// Exercise both a keyboard covering the layout viewport and a panned
// visual viewport. Check before any locator can scroll itself into view.
export async function checkSearchKeyboard(field:Locator,other:string){
  const p=field.page()
  const size=p.viewportSize()!
  const cdp=await p.context().newCDPSession(p)
  async function verify(top:number,bottom:number){
    await settle(p)
    await field.evaluate((n,{top,bottom,other})=>{
      const root=n.getRootNode() as Document|ShadowRoot
      if(n!==root.activeElement)throw Error('Search lost focus '+JSON.stringify({active:root.activeElement?.tagName,
        id:root.activeElement?.id,rail:document.querySelector('#ui-bar')?.className,inert:n.closest('[inert]')?.id}))
      for(const el of [n,root.querySelector(other)!]){
        const r=el.getBoundingClientRect()
        const x=r.x+r.width/2,y=r.y+r.height/2
        if(!r.height || r.top<top-1 || r.bottom>bottom+1 || !el.contains(root.elementFromPoint(x,y))){
          throw Error('Search hidden '+JSON.stringify({tag:el.tagName,y:r.top,height:r.height,top,bottom}))
        }
      }
    },{top,bottom,other})
  }
  try{
    await p.setViewportSize({width:320,height:580})
    await settle(p)
    await field.focus()
    await settle(p)
    await cdp.send(override,{keyboardRect:{x:0,y:264,width:320,height:316}})
    await verify(0,264)
    await cdp.send(override)
    await p.evaluate(()=>{
      const v=visualViewport!
      Object.defineProperty(v,'height',{configurable:true,value:290})
      Object.defineProperty(v,'offsetTop',{configurable:true,value:50})
      v.dispatchEvent(new Event('resize'))
    })
    await verify(50,340)
  }finally{
    await cdp.send(override)
    await cdp.detach()
    await p.evaluate(()=>{
      const v=visualViewport!
      for(const k of ['height','offsetTop'])Reflect.deleteProperty(v,k)
      v.dispatchEvent(new Event('resize'))
    })
    await field.blur()
    await p.setViewportSize(size)
    await settle(p)
  }
}

// The OS keyboard is outside the DOM. elementFromPoint alone succeeds even
// for controls fully behind it. Never let a locator scroll the target first.
export async function checkFilterBand(search:Locator,top:number,bottom:number,includeResult=true){
  await settle(search.page())
  await search.evaluate((input,[top,bottom,includeResult])=>{
    if(input!==document.activeElement)throw Error('Filter lost focus')
    const list=input.closest('#clothes-list')!
    const clear=list.querySelector('.searchGroup > button')!
    const targets=[input,clear]
    if(includeResult)targets.push(list.querySelector('.clothing-shop-page:not(.hidden) > .clothing-item')!)
    for(const n of targets){
      const r=n.getBoundingClientRect()
      const hit=document.elementFromPoint(r.x+r.width/2,r.y+r.height/2)
      if(r.top<top-1 || r.bottom>bottom+1 || !n.contains(hit)){
        throw Error('Obstructed shop control '+JSON.stringify({
          tag:n.tagName,y:r.top,height:r.height,top,bottom,hit:hit?.id||hit?.tagName
        }))
      }
    }
  },[top,bottom,includeResult] as const)
}

export async function checkShortResults(page:Page,search:Locator){
  const cdp=await page.context().newCDPSession(page)
  const rows=page.locator('.clothing-item')
  const height=()=>page.evaluate(()=>document.documentElement.scrollHeight)
  await search.fill('岸线')
  await settle(page)
  const short=await height()
  try{
    await cdp.send(override,{keyboardRect:{x:0,y:96,width:320,height:384}})
    await checkFilterBand(search,0,96,false)
    await search.fill('无结果')
    assert.equal(await rows.count(),0)
    await checkFilterBand(search,0,96,false)
    await cdp.send(override,{keyboardRect:{x:0,y:144,width:320,height:336}})
    await search.fill('岸线')
    assert.equal(await rows.count(),1)
    await checkFilterBand(search,0,144)
    const r=await rows.boundingBox()
    assert.ok(r)
    await page.touchscreen.tap(r.x+r.width/2,r.y+r.height/2)
    assert.equal(await page.locator('#log').textContent(),'选看 1　试穿 0')
  }finally{
    await cdp.send(override)
    await cdp.detach()
  }
  await page.locator('[data-swn-return]').tap()
  await settle(page)
  assert.equal(await height(),short,'no leftover scroll space after keyboard dismissal')
  assert.ok(await rows.locator('a').evaluate(n=>n===document.activeElement))
}

// Start on the actual focused 320 × 480 filter, with a selected suffix.
export async function checkFilterViewport(page:Page,search:Locator){
  const cdp=await page.context().newCDPSession(page)
  const field=await search.elementHandle()
  const before=await search.inputValue()
  const scroll=()=>page.evaluate(()=>window.scrollY)
  const model=async (offsetTop:number,height:number,scale=1)=>{
    await page.evaluate(values=>{
      const v=window.visualViewport!
      for(const [key,value] of Object.entries(values))Object.defineProperty(v,key,{configurable:true,value})
      v.dispatchEvent(new Event('resize'))
    },{offsetTop,height,scale})
    await settle(page)
  }
  try{
    await page.evaluate(()=>window.scrollTo({top:0,behavior:'instant'}))
    await settle(page)
    assert.equal(await scroll(),0)
    // Leave space beside a narrow keyboard alone.
    await cdp.send(override,{keyboardRect:{x:0,y:195,width:12,height:285}})
    await settle(page)
    assert.equal(await scroll(),0)
    // Chrome exposes the rectangle without resizing either viewport.
    await cdp.send(override,{keyboardRect:{x:0,y:195,width:320,height:285}})
    await checkFilterBand(search,0,195)
    await cdp.send(override)
    // Model a panned visual viewport independently of the layout viewport.
    await model(112,200)
    await checkFilterBand(search,112,312)
    const position=await scroll()
    await model(0,96,2)
    assert.equal(await scroll(),position,'leave pinch zoom alone')
    assert.ok(await search.evaluate((n,old)=>n===old && n===document.activeElement &&
      n instanceof HTMLInputElement && n.selectionStart===1 && n.selectionEnd===n.value.length,field))
    assert.equal(await search.inputValue(),before)
    await search.evaluate(n=>(n as HTMLInputElement).blur())
    await model(0,96)
    assert.equal(await scroll(),position,'leave a blurred filter alone')
  }finally{
    await page.evaluate(()=>{
      const v=window.visualViewport!
      for(const k of ['height','offsetTop','scale'])Reflect.deleteProperty(v,k)
      v.dispatchEvent(new Event('resize'))
    })
    await cdp.send(override)
    await cdp.detach()
    await field?.dispose()
  }
}
