// Offline. The workbench supplies Stone Free and Next. The fixture supplies
// only the game signals and a read-only package reader. No game or saves.
import assert from 'node:assert/strict'
import {createHash} from 'node:crypto'
import {resolve} from 'node:path'
import {pathToFileURL} from 'node:url'
import {readFileSync} from 'node:fs'
import {chromium} from 'playwright'
import {condition,labels} from './conditions.ts'
import {appearance,weatherSettings,weatherAnimations} from '../review/layout/weather.mts'
import {settle} from '../review/layout/desk-settings.mts'

import {edges,unpainted,checkGlass,weatherCycle,material,opaquePreview,savedGlass} from '../review/layout/glass-edges.mts'
import {exerciseOverlay} from '../review/layout/overlay-path.mts'

// Compare the WebP with transparent paint on the same composited surfaces.
// Checking full withdrawal is separate, as tearing layers down can also
// change the browser's text antialiasing.
async function comparePixels(p:import('playwright').Page,surfaces:import('playwright').Locator[]){
  const rects=await Promise.all(surfaces.map(s=>s.evaluate(async n=>{
    await Promise.allSettled(n.getAnimations({subtree:true}).filter(a=>Number.isFinite(a.effect?.getComputedTiming().endTime)).map(a=>a.finished))
    const b=n.getBoundingClientRect()
    return {left:b.left,right:b.right,top:b.top,bottom:b.bottom,band:parseFloat(getComputedStyle(n,'::before').width)}
  })))
  const style=p.locator(edges)
  // A top-layer opening also dims controls *behind* it. The last frames
  // composited by the browser can lag the end of the CSS transition.
  const capture=async()=>{
    let prior:Buffer|undefined
    for(let i=0;i<10;i++){
      await p.evaluate(async()=>{
        const transient=document.getAnimations().filter(a=>Number.isFinite(a.effect?.getComputedTiming().endTime))
        await Promise.allSettled(transient.map(a=>a.finished))
      })
      // No text is being edited here. Temporarily hiding carets repaints
      // the translucent gradients in Chrome, even on a motionless sheet.
      // Keep the surface unchanged and still require two identical PNGs.
      const next=await p.screenshot({caret:'initial'})
      if(prior?.equals(next))return next.toString('base64')
      prior=next
    }
    throw Error('Glass pixel comparison needs two identical frames')
  }
  await settle(p)
  const on=await capture()
  const swap=await style.evaluateHandle(n=>{
    const r=((n as HTMLStyleElement).sheet!.cssRules[0] as CSSStyleRule).style
    const old=r.getPropertyValue('--swn-panel-edge')
    r.setProperty('--swn-panel-edge','linear-gradient(transparent,transparent)')
    return ()=>{r.setProperty('--swn-panel-edge',old)}
  })
  let off:string
  try{await settle(p);off=await capture()}
  finally{await swap.evaluate(restore=>restore());await swap.dispose()}
  await settle(p)
  const result=await p.evaluate(async({on,off,rects})=>{
    async function pixels(png:string){
      const bitmap=await createImageBitmap(new Blob([Uint8Array.from(atob(png),c=>c.charCodeAt(0))],{type:'image/png'}))
      const ctx=document.createElement('canvas').getContext('2d')!
      ctx.canvas.width=bitmap.width;ctx.canvas.height=bitmap.height
      ctx.drawImage(bitmap,0,0)
      bitmap.close()
      return ctx.getImageData(0,0,ctx.canvas.width,ctx.canvas.height)
    }
    const a=await pixels(on),b=await pixels(off)
    const changed=rects.map(()=>[0,0])
    const highlights=rects.map(()=>[0,0])
    let outside=0
    const extent=[a.width,a.height,0,0]
    for(let i=0;i<a.data.length;i+=4){
      if(Math.abs(a.data[i]!-b.data[i]!)+Math.abs(a.data[i+1]!-b.data[i+1]!)+Math.abs(a.data[i+2]!-b.data[i+2]!)<6)continue
      const y=Math.floor(i/4/a.width),x=(i/4)%a.width
      const hit=rects.findIndex(r=>y>=r.top-1&&y<=r.bottom+1&&x>=r.left-1&&x<=r.right+1&&
        Math.min(x-r.left,r.right-x)<=r.band+6)
      if(hit<0){
        extent[0]=Math.min(extent[0]!,x)
        extent[1]=Math.min(extent[1]!,y)
        extent[2]=Math.max(extent[2]!,x)
        extent[3]=Math.max(extent[3]!,y)
        outside++;continue
      }
      const c=changed[hit]!,r=rects[hit]!,side=x<(r.left+r.right)/2?0:1
      c[side]=c[side]!+1
      // Restrict the visibility check to the actual window rim. Count
      // brighter highlights separately from very faint background haze.
      const lit=highlights[hit]!
      if(Math.min(x-r.left,r.right-x)<=18 && a.data[i+1]!-b.data[i+1]!>=18)
        lit[side]=lit[side]!+1
    }
    return {outside,changed,highlights,extent:outside?extent:undefined}
  },{on,off,rects})
  assert.equal(result.outside,0,JSON.stringify({rects,result}))
  assert.ok(result.changed.at(-1)!.every(n=>n>8),JSON.stringify({rects,result}))
  // Check the frontmost surface only, since
  // opening a dialog dims everything behind it.
  assert.ok(result.highlights.at(-1)!.every(n=>n>=30),'Weather nearly invisible '+JSON.stringify(result))
  console.log('Glass edge pixels',JSON.stringify(result))
}

const dir=resolve(import.meta.dirname,'../dist/mods')
const product='SoftWetNext'
const root=resolve(dir,product)
const boot=JSON.parse(readFileSync(resolve(root,'boot.json'),'utf8'))
const archive=product+'-'+boot.version+'.mod.zip'
const digest=createHash('sha256').update(readFileSync(resolve(dir,archive))).digest('hex')
assert.ok(readFileSync(resolve(dir,'SHA256SUMS.txt'),'utf8').split('\n').includes(digest+'  '+archive))
assert.deepEqual(boot.scriptFileList,['soft-wet-next.host.js','soft-wet-next.js'])
assert.deepEqual(boot.imgFileList,[])
assert.deepEqual(boot.additionFile,['README.md','Vue-LICENSE.txt',...Object.keys(labels).map(name=>'ribbons/'+name+'.webp')])
const assets=Object.fromEntries(boot.additionFile.slice(2).map((name:string)=>{
  const bytes=readFileSync(resolve(root,name))
  assert.deepEqual(bytes,readFileSync(resolve(import.meta.dirname,name)))
  return [name,bytes.toString('base64')]
}))
const modules=JSON.parse(readFileSync(resolve(dir,product+'.modules.json'),'utf8')) as string[]
assert.deepEqual(modules.filter(m=>m.startsWith('weather/')),['weather/conditions.ts','weather/effect.ts','weather/preferences.ts','weather/ribbons.css'])
for(const module of modules.filter(m=>m.startsWith('weather/'))){
  const source=readFileSync(resolve(import.meta.dirname,'..',module),'utf8')
  assert.doesNotMatch(source,/from ['"]\.\.|setInterval|setTimeout|requestAnimationFrame|getContext\(|\.setTemperature|\.Engine\.|\.variables\s*=|new MutationObserver|\.sww\b/)
}
const valid={combat:0,outside:1,precipitation:'rain',fog:.8,temperature:10,insideTemperature:18}
assert.equal(condition(valid),'rain')
assert.equal(condition({...valid,precipitation:'snow'}),'snow')
assert.equal(condition({...valid,precipitation:'none'}),'fog')
assert.equal(condition({...valid,outside:0}),'condensation')
// Warm rooms still have glass windows. The temperature gap selects
// condensation, not whether a confirmed weather signal may be shown.
const room={...valid,outside:0,temperature:16.64,insideTemperature:21.91,fog:0}
assert.equal(condition(room),'rain')
assert.equal(condition({...room,precipitation:'snow'}),'snow')
assert.equal(condition({...room,precipitation:'none',fog:.3}),'fog')
assert.equal(condition({...room,precipitation:'none',fog:.299}),undefined)
assert.equal(condition({...valid,outside:0,insideTemperature:17.99}),'rain')
assert.equal(condition({...valid,outside:0,precipitation:'none'}),'condensation')
assert.equal(condition({...room,combat:1}),undefined)
for(const change of [{combat:1},{combat:null},{outside:'1'},{outside:undefined},{precipitation:null},
  {precipitation:'none',fog:.299},{precipitation:'none',fog:2},{outside:0,insideTemperature:undefined},
  {outside:0,temperature:NaN},{outside:0,precipitation:'none',fog:0}])
  assert.equal(condition({...valid,...change}),undefined)
const browser=await chromium.launch({channel:'chrome'})
const errors:string[]=[]
try{
  const p=await browser.newPage({offline:true,hasTouch:true,viewport:{width:1280,height:800}})
  p.setDefaultTimeout(4500)
  p.on('pageerror',e=>errors.push(e.message))
  const url=pathToFileURL(resolve(dir,'../desk.html')).href+'?rail'
  const inject=async()=>{
    await p.goto(url)
    await p.locator('#sw-next-settings').waitFor()
    await p.evaluate(assets=>{
      const mod=Reflect.get(window,'modUtils')
      const page=document.querySelector<HTMLElement>('.passage')!
      page.dataset.passage='Harbour'
      const state={passage:'Harbour',variables:{outside:1,weatherObj:{},combat:0}}
      const sky={precipitation:'rain',fog:0,temperature:10,insideTemperature:20}
      Reflect.set(window,'SugarCube',{State:state})
      Reflect.set(window,'Weather',sky)
      const record={read:[] as string[],hooks:0,decodes:0,late:false,unblock:()=>{},corrupt:'',state,sky}
      Reflect.set(window,'fixture',record)
      document.addEventListener=new Proxy(document.addEventListener,{
        apply(fn,target,args){
          if(args[0]==='visibilitychange' && args[2]?.signal){
            record.hooks++
            args[2].signal.addEventListener('abort',()=>{record.hooks--},{once:true})
          }
          return Reflect.apply(fn,target,args)
        }
      })
      window.createImageBitmap=new Proxy(window.createImageBitmap,{
        apply(fn,target,args){
          if(args[0]?.type==='image/webp')record.decodes++
          return Reflect.apply(fn,target,args)
        }
      })
      mod.getModZip=(id:string)=>id==='SoftWetNext'?{getZipFile:async()=>({
        file(path:string){
          if(record.corrupt==='missing')return null
          return {async:async(format:string)=>{
            if(format!=='base64')throw Error('Unexpected format')
            record.read.push(path)
            if(record.late)await new Promise<void>(ok=>{record.unblock=ok})
            const data=assets[path]!
            return record.corrupt==='decode'?data.slice(0,48):data
          }}
        }
      })}:undefined
      document.dispatchEvent(new Event(':passageend'))
    },assets)
    await settle(p)
    assert.equal(await p.locator('#sw-weather-settings').count(),0)
  }
  const layer=p.locator(edges)
  const bar=p.locator('#ui-bar'),grip=p.locator('.grip')
  const status=async()=>({
    ...await p.evaluate(()=>{
      const r=Reflect.get(window,'fixture')
      const sheets=document.querySelectorAll('style[data-sww-rules]')
      return {hooks:r.hooks,loads:r.read.length,decodes:r.decodes,css:sheets.length}
    }),
    animations:await weatherAnimations(p)
  })
  const off=async(loads:number,decodes=loads)=>{
    await settle(p)
    assert.deepEqual(await status(),{hooks:0,loads,decodes,css:0,animations:0})
    assert.equal(await p.locator('#sw-weather-ribbons').count(),0)
    await unpainted(p.locator('#ui-bar,#passages,.sheet,.tool-frame,#customOverlayContainer,#customOverlay'))
  }
  await inject()
  await off(0)
  await p.evaluate(()=>localStorage.setItem('soft-wet.weather.v1','{"mode":"light"'))
  await inject()
  await off(0)
  await weatherSettings(p,'轻动态',70)
  await material(p,'rain')
  await checkGlass(bar,.224,true)
  assert.deepEqual(await status(),{hooks:1,loads:1,decodes:1,css:1,animations:2})
  await weatherCycle(bar,'rain')
  await p.locator('#sw-next-settings').tap()
  const settings=p.locator('dialog.settings[open]')
  await checkGlass(settings.locator('.sheet'),.70,true)
  assert.equal(await weatherAnimations(p),4)
  await settings.locator('button.close').tap()
  await settings.waitFor({state:'hidden'})
  await settle(p)
  assert.equal(await weatherAnimations(p),2)
  await p.evaluate(()=>{for(let i=0;i<100;i++)document.querySelector('#canvasSkybox')!.setAttribute('tooltip','rain'+i)})
  await settle(p)
  assert.equal((await status()).loads,1)
  await weatherSettings(p,'静态',60)
  await checkGlass(bar,.192,false)
  await comparePixels(p,[bar])
  await weatherSettings(p,'静态',90)
  assert.equal((await status()).animations,0)
  assert.equal((await status()).loads,1)
  await inject()
  await material(p,'rain')
  assert.equal(await layer.getAttribute('data-mode'),'static')
  await checkGlass(bar,.288,false)
  await comparePixels(p,[bar])
  await grip.tap()
  const tray=p.locator('.tool-frame')
  await checkGlass(tray,.90,false)
  await comparePixels(p,[bar,tray])
  await p.keyboard.press('Escape')
  await tray.waitFor({state:'hidden'})
  await opaquePreview(p,.90)
  await p.locator('#sw-next-settings').tap()
  const pane=p.locator('dialog.settings[open] > .sheet')
  await checkGlass(pane,.90,false)
  await comparePixels(p,[bar,pane])
  await p.keyboard.press('Escape')
  await pane.waitFor({state:'hidden'})
  await exerciseOverlay(p,'journal','rail',async()=>{
    const journal=p.locator('#customOverlayContainer:modal')
    await checkGlass(journal,.9,false)
    await unpainted(p.locator('#customOverlay'))
    await comparePixels(p,[bar,journal])
  })
  assert.equal((await status()).loads,2)
  await savedGlass(p,.90)
  assert.equal((await status()).loads,3)
  const signal=async(outside:number,precipitation:string,fog:number,combat=0)=>{
    await p.evaluate(data=>{
      const f=Reflect.get(window,'fixture')
      f.state.variables.outside=data.outside
      f.state.variables.combat=data.combat
      f.sky.precipitation=data.precipitation
      f.sky.fog=data.fog
      document.querySelector('#canvasSkybox')!.setAttribute('tooltip',JSON.stringify(data))
    },{outside,precipitation,fog,combat})
  }
  for(const [width,height] of [[1280,800],[320,480],[844,390],[568,300]] as const){
    await p.setViewportSize({width,height})
    await settle(p)
    const toggle=p.locator('#ui-bar-toggle')
    if(await p.locator('#ui-bar.stowed').count())await toggle.tap()
    await settle(p)
    await checkGlass(bar,.288,false)
    await toggle.tap()
    await p.locator('#ui-bar.stowed').waitFor({state:'attached'})
    await unpainted(bar)
    await grip.tap()
    await checkGlass(tray,.9,false)
    await p.locator('#shortcuts .hide').scrollIntoViewIfNeeded()
    await p.locator('#shortcuts .hide').tap({trial:true})
    await checkGlass(tray,.9,false)
    if(height===300)assert.ok(await p.locator('#shortcuts').evaluate(n=>n.scrollTop>0))
    await p.keyboard.press('Escape')
    await tray.waitFor({state:'hidden'})
    await material(p,'rain')
    assert.ok(await p.evaluate(()=>document.documentElement.scrollWidth<=innerWidth))
  }
  assert.equal((await status()).loads,3)
  // A recognised signal never authorises a full-viewport layer.
  for(const name of ['Start','Start2','Orphanage Intro','Clothing Shop','School Library Shop','Farm Wardrobe','Possessed Fight']){
    await p.evaluate(name=>{
      const f=Reflect.get(window,'fixture')
      f.state.passage=name
      document.querySelector<HTMLElement>('.passage')!.dataset.passage=name
      document.dispatchEvent(new Event(':passageend'))
    },name)
    await layer.waitFor({state:'detached'})
    await unpainted(bar)
  }
  await p.evaluate(()=>{
    Reflect.get(window,'fixture').state.passage='Harbour'
    document.querySelector<HTMLElement>('.passage')!.dataset.passage='Harbour'
    document.dispatchEvent(new Event(':passageend'))
  })
  await material(p,'rain')
  await p.evaluate(()=>document.getElementById('passages')!.setAttribute('data-swn-immersive',''))
  await layer.waitFor({state:'detached'})
  await p.evaluate(()=>document.getElementById('passages')!.removeAttribute('data-swn-immersive'))
  await material(p,'rain')
  await p.setViewportSize({width:1280,height:800})
  await weatherSettings(p,'轻动态',100)
  async function checkMotion(kind:keyof typeof labels){
    await material(p,kind)
    await checkGlass(bar,.32,true)
    const {loads,decodes}=await status()
    await grip.tap()
    await checkGlass(tray,1,true)
    assert.equal(await weatherAnimations(p),4)
    const cycle=await weatherCycle(tray,kind)
    await p.emulateMedia({reducedMotion:'reduce'})
    await settle(p)
    await checkGlass(tray,1,false)
    await checkGlass(bar,.32,false)
    assert.equal(await weatherAnimations(p),0)
    await comparePixels(p,[bar,tray])
    await p.emulateMedia({reducedMotion:'no-preference'})
    await settle(p)
    await checkGlass(tray,1,true)
    await p.keyboard.press('Escape')
    await tray.waitFor({state:'hidden'})
    await settle(p)
    assert.deepEqual(await status(),{loads,decodes,css:1,hooks:1,animations:2})
    console.log('PASS',kind,cycle)
  }
  await checkMotion('rain')
  await signal(1,'none',.6)
  await checkMotion('fog')
  await signal(1,'snow',0)
  await checkMotion('snow')
  await signal(0,'rain',0)
  await checkMotion('condensation')
  await weatherSettings(p,'静态',90)
  await p.evaluate(({temperature,insideTemperature})=>{
    Object.assign(Reflect.get(window,'fixture').sky,{temperature,insideTemperature})
  },room)
  await signal(0,'rain',0)
  await material(p,'rain')
  const wetRoom=await status()
  await signal(1,'rain',0)
  await signal(0,'rain',0)
  await material(p,'rain')
  assert.deepEqual(await status(),wetRoom)
  await signal(0,'snow',0)
  await material(p,'snow')
  await signal(0,'none',.3)
  await material(p,'fog')
  await signal(0,'none',0)
  await layer.waitFor({state:'detached'})
  const dry=(await status()).loads
  for(let i=0;i<12;i++)await signal(i%2,'none',0)
  await off(dry)
  await signal(0,'rain',0)
  await material(p,'rain')
  await signal(0,'rain',0,1)
  await layer.waitFor({state:'detached'})
  await signal(1,'rain',0)
  await layer.waitFor({state:'attached'})
  await p.evaluate(()=>document.getElementById('passages')!.removeAttribute('data-sw-next'))
  await layer.waitFor({state:'detached'})
  await p.evaluate(()=>document.getElementById('passages')!.setAttribute('data-sw-next',''))
  await layer.waitFor({state:'attached'})
  const retired=await layer.elementHandle()
  assert.ok(retired)
  const rule=await retired.evaluateHandle(n=>((n as HTMLStyleElement).sheet!.cssRules[0] as CSSStyleRule).style)
  assert.ok((await rule.evaluate(s=>s.getPropertyValue('--swn-panel-edge').length))>100)
  const loads=(await status()).loads
  await weatherSettings(p,'关闭')
  await off(loads)
  assert.ok(await retired.evaluate(n=>!n.isConnected && !n.textContent?.includes('base64')))
  assert.equal(await rule.evaluate(s=>s.getPropertyValue('--swn-panel-edge')),'')
  await rule.dispose()
  await retired.dispose()
  await signal(1,'snow',0)
  await off(loads)
  console.log('PASS weather: one main ZIP, no old entry, corrupt preference, four sizes, four signals, no replay on 100 events or intensity, glass edges only, navigation and off')

  await p.setViewportSize({width:1280,height:800})
  await inject()
  await off(0)
  // The panel's shadow root is shared between openings. A named radio group
  // can retain a closed form even when the weather service never started.
  for(let i=0;i<3;i++){
    const pane=await appearance(p)
    const group=pane.getByRole('radiogroup',{name:'天气氛围'})
    await group.getByRole('radio',{name:'轻动态'}).check()
    assert.equal(await group.getByRole('radio',{checked:true}).count(),1)
    await material(p,'rain')
    await p.keyboard.press('Escape')
    await pane.waitFor({state:'hidden'})
    await off(2*i+1)
    await weatherSettings(p,'静态')
    await material(p,'rain')
    await weatherSettings(p,'关闭')
    await off(2*i+2)
  }
  // Allow the last finite entry animation to retire, as in ink-check.
  await p.waitForTimeout(260)
  const cdp=await p.context().newCDPSession(p)
  try{
    await cdp.send('HeapProfiler.collectGarbage')
    const {detachedNodes}=await cdp.send('DOM.getDetachedDomNodes')
    const stale=detachedNodes.filter(({treeNode})=>JSON.stringify(treeNode).includes('weather-hint'))
    assert.equal(stale.length,0,'Detached weather panels after cancel and save')
    // All image elements in this fixture have an explicit source. An
    // abandoned image decoder remains as an empty, detached IMG.
    const probes=detachedNodes.filter(({treeNode:n})=>n.nodeName==='IMG' && !n.attributes?.length)
    assert.equal(probes.length,0,'Detached image decoders after shutdown')
  }finally{await cdp.detach()}
  console.log('PASS weather: no retired panels or image probes after repeated cancel, enable and disable')
  await inject()
  await off(0)
  await p.evaluate(()=>{Reflect.get(window,'fixture').late=true})
  await weatherSettings(p,'静态')
  await p.waitForFunction(()=>Reflect.get(window,'fixture').read.length===1)
  await weatherSettings(p,'关闭')
  await p.evaluate(()=>Reflect.get(window,'fixture').unblock())
  await off(1,0)
  await p.evaluate(()=>{Reflect.get(window,'fixture').late=false})
  // A decode that resolves after "off" must close its own bitmap, not
  // repaint the retired page or cancel a newer preference.
  const delayed=await p.evaluateHandle(()=>{
    const gate={release:()=>{},bitmap:undefined as ImageBitmap|undefined}
    window.createImageBitmap=new Proxy(window.createImageBitmap,{
      apply(decode,receiver,args){
        const job=Reflect.apply(decode,receiver,args) as Promise<ImageBitmap>
        if(!(args[0] instanceof Blob && args[0].type==='image/webp'))return job
        window.createImageBitmap=decode
        return job.then(bitmap=>new Promise<ImageBitmap>(resolve=>{
          gate.bitmap=bitmap
          gate.release=()=>resolve(bitmap)
        }))
      }
    })
    return gate
  })
  await weatherSettings(p,'轻动态')
  await p.waitForFunction(gate=>gate.bitmap?.width===3824,delayed)
  await weatherSettings(p,'关闭')
  await delayed.evaluate(gate=>gate.release())
  await p.waitForFunction(gate=>gate.bitmap?.width===0,delayed)
  await delayed.dispose()
  await off(2,1)
  let count=2
  for(const fault of ['missing','decode']){
    await p.evaluate(mode=>{Reflect.get(window,'fixture').corrupt=mode},fault)
    await weatherSettings(p,'轻动态')
    if(fault==='decode')count++
    await off(count,count-1)
    const panel=await appearance(p)
    await panel.getByText(/资源读取失败/).waitFor()
    await p.keyboard.press('Escape')
    await panel.waitFor({state:'hidden'})
    await weatherSettings(p,'关闭')
  }
  await p.evaluate(()=>{Reflect.get(window,'fixture').corrupt=''})
  await weatherSettings(p,'静态')
  await layer.waitFor({state:'attached'})
  await p.evaluate(()=>{Storage.prototype.setItem=()=>{throw new DOMException('Unavailable','QuotaExceededError')}})
  const form=await appearance(p)
  await form.getByRole('radiogroup',{name:'天气氛围'}).getByRole('radio',{name:'关闭'}).check()
  await form.getByRole('button',{name:'保存',exact:true}).tap()
  await form.getByText(/保存失败/).waitFor()
  await off(count+1,count)
  assert.deepEqual(errors,[])
  console.log('PASS weather: off during decompression and bitmap decode, missing and corrupt WebP, retry, full storage still releases effect')
}finally{await browser.close()}
