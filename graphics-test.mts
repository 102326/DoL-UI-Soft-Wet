import type { Browser } from 'playwright'
import { pathToFileURL } from 'node:url'
import { resolve } from 'node:path'
import assert from 'node:assert/strict'

export async function checkGraphics(browser:Browser, dist:string) {
  const url=pathToFileURL(resolve(dist,'material-lab.html')).href+'?reversible'
  const errors:string[]=[]
  const page=await browser.newPage({offline:true,viewport:{width:1360,height:828}})
  page.on('pageerror',e=>errors.push(e.message))
  page.setDefaultTimeout(4000)
  // Count actual paint calls from outside both libraries. No test counters in the engine.
  await page.addInitScript(()=>{
    const stats={sea:0,light:0,bakes:0}
    Object.assign(window,{stats})
    const raster=CanvasRenderingContext2D.prototype
    const image=raster.drawImage, upload=raster.putImageData
    raster.drawImage=function(...args:unknown[]){
      if(this.canvas.isConnected)stats.sea++
      return Reflect.apply(image,this,args)
    }
    raster.putImageData=function(...args:unknown[]){
      stats.bakes++
      return Reflect.apply(upload,this,args)
    }
    const gl=WebGL2RenderingContext.prototype
    const draw=gl.drawArrays
    gl.drawArrays=function(...args:unknown[]){stats.light++;return Reflect.apply(draw,this,args)}
  })
  const counts=()=>page.evaluate(()=>Reflect.get(window,'stats') as {sea:number;light:number;bakes:number})
  const settle=()=>page.evaluate(async()=>{
    for(let i=0;i<10;i++)await new Promise(requestAnimationFrame)
  })
  const same=async()=>{
    await settle()
    const before=await counts()
    await settle()
    assert.deepEqual(await counts(),before)
  }
  // The reading preview must not even request a GL context, including inside settings.
  await page.addInitScript(()=>{
    const get=HTMLCanvasElement.prototype.getContext
    Object.defineProperty(HTMLCanvasElement.prototype,'getContext',{value:function(kind:string,...rest:unknown[]){
      if(kind.startsWith('webgl'))Reflect.set(window,'glRequested',true)
      return Reflect.apply(get,this,[kind,...rest])
    }})
  })
  await page.goto(pathToFileURL(resolve(dist,'studio.html')).href)
  assert.deepEqual([...errors],[],'studio must initialise both the reader and the weather controls')
  const shot=async(file:string)=>page.screenshot({path:resolve(dist,file+'.png')})
  await page.waitForFunction('stats.sea>=3')
  assert.equal(await page.locator('#weather .light').count(),0)
  await shot('rain')
  await page.click('[data-scene=moon]')
  await page.waitForFunction('stats.bakes===2')
  await shot('moon')
  await page.click('#settings')
  await page.locator('dialog[open] .sheet').waitFor()
  await settle()
  await same()
  await shot('settings-coast')
  await page.keyboard.press('Escape')
  await page.waitForFunction("document.activeElement?.id==='settings'")
  const before=await counts()
  await page.waitForFunction('stats.sea>'+before.sea)
  await page.setViewportSize({width:390,height:790})
  await settle()
  await shot('narrow')
  assert.equal(await page.locator('canvas').count(),1)
  assert.equal(await page.evaluate('Boolean(window.glRequested)'),false)
  await page.setViewportSize({width:1360,height:828})
  await page.goto(url)
  assert.deepEqual([...errors],[],'material comparison must initialise with its own controls')
  await page.waitForFunction('stats.sea>=3 && stats.light>=3')
  assert.equal((await counts()).bakes,1)
  const rail=page.locator('#sidebar canvas')
  const identity=await rail.elementHandle()
  assert.ok(identity)
  const matches=async(selector:string)=>{
    assert.ok(await page.locator(selector).evaluate((el,prior)=>el===prior,identity))
  }
  await page.click('#again')
  await page.click('[data-scene=moon]')
  await page.waitForFunction('stats.bakes===2')
  assert.equal(await page.locator('#clock').innerText(),'20:20')
  await page.click('#again')
  await page.click('#settings')
  const dialog=page.getByRole('dialog')
  await matches('dialog canvas')
  await settle()
  const covered=await counts()
  await settle()
  assert.equal((await counts()).sea,covered.sea)
  assert.ok((await counts()).light>covered.light)
  await page.screenshot({path:resolve(dist,'lumen.png')})
  await dialog.evaluate(d=>{
    d.querySelector<HTMLButtonElement>('.close')!.click()
    document.dispatchEvent(new KeyboardEvent('keydown',{key:'F2'}))
  })
  await settle()
  await matches('dialog canvas')
  await page.keyboard.press('Escape')
  await page.waitForFunction("document.activeElement?.id==='settings'")
  await matches('#sidebar canvas')
  await page.waitForFunction('stats.sea>'+covered.sea)
  await page.click('.pause')
  await same()
  await page.click('[data-scene=rain]')
  await page.waitForFunction('stats.bakes===3')
  await same()
  await page.click('.pause')
  await page.emulateMedia({reducedMotion:'reduce'})
  await same()
  await page.setViewportSize({width:390,height:790})
  await matches('.sw-toolbar canvas')
  await page.click('[data-scene=moon]')
  await same()
  assert.ok(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth))
  await page.click('#settings')
  await page.getByText('界面外观',{exact:true}).click()
  await page.getByRole('switch',{name:'Acrylic 玻璃'}).click()
  assert.equal(await page.locator('dialog canvas').count(),0)
  await page.keyboard.press('Escape')
  await page.locator('.sw-toolbar canvas').waitFor()
  await page.emulateMedia({reducedMotion:'no-preference'})
  await page.click('.light')
  const off=await counts()
  await settle()
  assert.equal((await counts()).light,off.light)
  assert.ok((await counts()).sea>off.sea)
  await page.click('[data-scene=dusk]')
  assert.equal(await page.locator('canvas').count(),0)
  await page.click('.light')
  await page.waitForFunction('stats.light>'+off.light)
  await page.locator('.sw-toolbar canvas').evaluate(c=>{
    (c as HTMLCanvasElement).getContext('webgl2')!.getExtension('WEBGL_lose_context')!.loseContext()
  })
  await page.waitForFunction('!document.querySelector("canvas")')
  await page.click('[data-scene=moon]')
  await page.click('.light')
  await page.click('.light')
  await page.waitForFunction('document.querySelectorAll("canvas").length===2')
  await page.evaluate('studio.release();studio.release()')
  assert.equal(await page.locator('canvas').count(),0)
  await same()
  await page.close()

  const fallback=await browser.newPage({offline:true})
  fallback.on('pageerror',e=>errors.push(e.message))
  await fallback.addInitScript(()=>{
    const api=HTMLCanvasElement.prototype
    const get=api.getContext
    Object.defineProperty(api,'getContext',{value:function(kind:string,...rest:unknown[]){
      return kind==='webgl2'?null:Reflect.apply(get,this,[kind,...rest])
    }})
  })
  await fallback.goto(url)
  assert.equal(await fallback.locator('#sidebar canvas').count(),0)
  assert.equal(await fallback.locator('.sw-illustration canvas').count(),1)
  assert.match(await fallback.locator('#sidebar > [aria-hidden=true]').evaluate(el=>getComputedStyle(el).backgroundImage),/gradient/)
  await fallback.click('#settings')
  await fallback.getByRole('button',{name:'关闭',exact:true}).click()
  await fallback.waitForFunction("document.activeElement?.id==='settings'")
  await fallback.close()
  assert.deepEqual(errors,[])
  console.log('PASS coast: 2D cache, WebGL2, settings transfer and reversal, focus, occlusion, pause, reduced motion, resize, loss, fallback and disposal')
}
