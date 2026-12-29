import assert from 'node:assert/strict'
import type {Locator,Page} from 'playwright'
import {appearance} from '../review/layout/weather.mts'
import {exerciseOverlay} from '../review/layout/overlay-path.mts'
import {edges,material,checkRainEdges} from '../review/layout/glass-edges.mts'
import {settle} from '../review/layout/desk-settings.mts'

const flow='[data-swn-flow]'

// Two rendered frames on an otherwise idle, offline fixture. A live GL
// context, a scheduled callback or a stylesheet alone proves no pixels.
async function painted(p:Page,layer:Locator){
  const r=await layer.boundingBox()
  assert.ok(r)
  const a=await p.screenshot({caret:'initial'})
  await p.waitForTimeout(230)
  const b=await p.screenshot({caret:'initial'})
  const diff=await p.evaluate(async({r,frames})=>{
    const pixels=await Promise.all(frames.map(async data=>{
      const png=new Blob([Uint8Array.from(atob(data),s=>s.charCodeAt(0))],{type:'image/png'})
      const im=await createImageBitmap(png)
      const c=new OffscreenCanvas(im.width,im.height).getContext('2d')!
      c.drawImage(im,0,0)
      im.close()
      return c.getImageData(0,0,c.canvas.width,c.canvas.height)
    }))
    const [a,b]=pixels as [ImageData,ImageData]
    let left=0,right=0,other=0
    for(let y=0;y<a.height;y++)for(let x=0;x<a.width;x++){
      const k=4*(y*a.width+x)
      if(Math.abs(a.data[k]!-b.data[k]!)<3 && Math.abs(a.data[k+1]!-b.data[k+1]!)<3 &&
         Math.abs(a.data[k+2]!-b.data[k+2]!)<3)continue
      if(y<Math.floor(r.y)||y>=Math.ceil(r.y+r.height)||x<Math.floor(r.x)||x>=Math.ceil(r.x+r.width))other++
      else if(x<r.x+57)left++
      else if(x>=r.x+r.width-57)right++
      else other++
    }
    return {left,right,other}
  },{r,frames:[a.toString('base64'),b.toString('base64')]})
  console.log('Flowing rain pixel changes',diff)
  assert.ok(diff.left>30 && diff.right>30 && diff.other===0)
}

async function observe(p:Page){
  return p.evaluateHandle(()=>{
    const root=document.querySelector('[data-sw-next-tools] > div')!.shadowRoot!
    const owners=[root,document]
    const initial=owners.map(n=>[...n.adoptedStyleSheets])
    const all:WebGL2RenderingContext[]=[]
    let attempts=0,draws=0,waits=0,links=0,fail=''
    HTMLCanvasElement.prototype.getContext=new Proxy(HTMLCanvasElement.prototype.getContext,{
      apply(fn,target,args){
        if(args[0]!=='webgl2')return Reflect.apply(fn,target,args)
        attempts++
        if(fail==='missing')return null
        const gl=Reflect.apply(fn,target,args) as WebGL2RenderingContext|null
        if(gl)all.push(gl)
        return gl
      }
    })
    const io=IntersectionObserver.prototype
    io.observe=new Proxy(io.observe,{
      apply(fn,target,args){
        if(fail==='mount' && args[0].closest('[data-swn-flow]'))throw Error('Injected partial mount')
        return Reflect.apply(fn,target,args)
      }
    })
    const proto=WebGL2RenderingContext.prototype
    proto.getExtension=new Proxy(proto.getExtension,{
      apply(fn,target,args){
        if(args[0]==='KHR_parallel_shader_compile'){
          if(fail==='sync')return null
          if(fail==='pending')return {COMPLETION_STATUS_KHR:0x91b1}
        }
        return Reflect.apply(fn,target,args)
      }
    })
    proto.getProgramParameter=new Proxy(proto.getProgramParameter,{
      apply(fn,target,args){
        if(fail==='pending' && args[1]===0x91b1){waits++;return false}
        if(args[1]===target.LINK_STATUS)links++
        return Reflect.apply(fn,target,args)
      }
    })
    proto.drawArrays=new Proxy(proto.drawArrays,{
      apply(fn,target,args){
        if(fail==='draw')throw Error('Injected draw failure')
        draws++
        return Reflect.apply(fn,target,args)
      }
    })
    proto.compileShader=new Proxy(proto.compileShader,{
      apply(fn,target,args){
        if(fail==='compile')target.shaderSource(args[0],'int broken')
        return Reflect.apply(fn,target,args)
      }
    })
    return {
      fault(value:string){fail=value},
      counters(){
        const f=Reflect.get(window,'fixture')
        return {attempts,draws,waits,links,reads:f.read.length as number,
          contexts:all.filter(gl=>!gl.isContextLost()).length,
          clean:owners.every((n,i)=>n.adoptedStyleSheets.length===initial[i]!.length &&
            initial[i]!.every((s,j)=>n.adoptedStyleSheets[j]===s)) && !f.hooks}
      }
    }
  })
}

export async function flowTest(p:Page,inject:()=>Promise<void>,signal:(outside:number,kind:string,fog:number,combat?:number)=>Promise<void>){
  await p.evaluate(()=>localStorage.removeItem('soft-wet.next.game.v1'))
  await inject()
  let tracker=await observe(p)
  const count=()=>tracker.evaluate(t=>t.counters())
  const gone=async()=>{
    await p.locator(flow).first().waitFor({state:'detached'})
    await p.locator(edges).waitFor({state:'detached'})
    const c=await count()
    assert.equal(c.contexts,0)
    assert.ok(c.clean)
  }
  const panel=await appearance(p)
  const toggle=panel.getByRole('switch',{name:'雨滴汇流'})
  const glass=panel.getByRole('switch',{name:'Acrylic 玻璃'})
  const mode=(name:string)=>panel.getByRole('radiogroup',{name:'天气氛围'}).getByRole('radio',{name,exact:true}).check()
  const save=async()=>{
    await panel.getByRole('button',{name:'保存',exact:true}).tap()
    await panel.waitFor({state:'hidden'})
    await gone()
  }
  assert.ok(!await toggle.isChecked())
  await mode('轻动态')
  await material(p,'rain')
  assert.equal((await count()).attempts,0)
  await toggle.check()
  await checkRainEdges(panel)
  await settle(p)
  await painted(p,panel.locator(flow))
  assert.equal((await count()).contexts,2)
  await p.emulateMedia({reducedMotion:'reduce'})
  await material(p,'rain')
  assert.equal(await p.locator(edges).getAttribute('data-mode'),'static')
  assert.equal((await count()).contexts,0)
  await p.emulateMedia({reducedMotion:'no-preference'})
  await checkRainEdges(panel)
  await glass.uncheck()
  await gone()
  assert.ok(await toggle.isChecked() && await toggle.isDisabled())
  await glass.check()
  await checkRainEdges(panel)
  // Native replacement of the character area must neither remount the
  // window nor lose later weather updates from the new sky node.
  const rainLayer=await panel.locator(flow).elementHandle()
  await p.evaluate(()=>{
    const sky=document.getElementById('canvasSkybox')!
    sky.replaceWith(sky.cloneNode(true))
  })
  await settle(p)
  assert.ok(await rainLayer!.evaluate(n=>n.isConnected))
  await rainLayer!.dispose()
  await signal(1,'none',0)
  await gone()
  await signal(1,'rain',0,1)
  await settle(p)
  await gone()
  await signal(1,'rain',0)
  await checkRainEdges(panel)
  await signal(1,'snow',0)
  await material(p,'snow')
  assert.equal((await count()).contexts,0)
  await signal(1,'rain',0)
  await checkRainEdges(panel)
  await save()
  await tracker.dispose()
  await inject()
  tracker=await observe(p)
  const grip=p.locator('.grip')
  await p.locator('#ui-bar-toggle').tap()
  await p.locator('#ui-bar.stowed').waitFor({state:'attached'})
  await grip.tap()
  await checkRainEdges(p.locator('.tool-frame'))
  await grip.tap()
  await gone()
  await p.locator('#ui-bar-toggle').tap()
  await settle(p)
  assert.equal((await count()).reads,0)
  await exerciseOverlay(p,'journal','rail',async()=>{
    const journal=p.locator('#customOverlayContainer:modal')
    await checkRainEdges(journal)
    const first=await journal.locator(flow).elementHandle()
    await p.locator('#sw-next-settings').evaluate(n=>(n as HTMLButtonElement).click())
    await checkRainEdges(panel)
    assert.equal((await count()).contexts,4)
    assert.equal((await count()).reads,0)
    await panel.locator('button.close').tap()
    await panel.waitFor({state:'hidden'})
    await checkRainEdges(journal)
    assert.equal((await count()).contexts,2)
    await p.locator('#sw-next-settings').evaluate(n=>(n as HTMLButtonElement).click())
    await checkRainEdges(panel)
    await panel.locator(flow+' canvas').first().evaluate(c=>{
      (c as HTMLCanvasElement).getContext('webgl2')!.getExtension('WEBGL_lose_context')!.loseContext()
    })
    await material(p,'rain')
    assert.equal(await panel.locator(flow).count(),0)
    assert.equal((await count()).contexts,2)
    assert.ok(await first!.evaluate(n=>n.isConnected))
    assert.equal(await journal.evaluate(n=>getComputedStyle(n,'::after').content),'none')
    await panel.locator('button.close').tap()
    await panel.waitFor({state:'hidden'})
    await p.locator(edges).waitFor({state:'detached'})
    assert.ok(await first!.evaluate(n=>n.isConnected))
    await first!.dispose()
  })
  await gone()
  await appearance(p)
  await material(p,'rain')
  assert.ok(await toggle.isChecked())
  for(const fault of ['missing','compile','draw','mount']){
    await toggle.uncheck()
    await panel.getByText(/汇流已停用/).waitFor({state:'hidden'})
    await tracker.evaluate((t,f)=>t.fault(f),fault)
    const prior=(await count()).attempts
    await toggle.check()
    await panel.getByText(/汇流已停用/).waitFor()
    const n=await count()
    assert.equal(n.contexts,0)
    if(fault==='mount')assert.equal(n.attempts,prior)
    else assert.ok(n.attempts>prior)
    await tracker.evaluate(t=>t.fault(''))
    for(let i=0;i<4;i++)await signal(i%2,'rain',0)
    await settle(p)
    assert.equal((await count()).attempts,n.attempts)
    await toggle.uncheck()
    await toggle.check()
    await checkRainEdges(panel)
  }
  await mode('关闭')
  await gone()
  await tracker.evaluate(t=>t.fault('pending'))
  const start=await count()
  await mode('轻动态')
  await p.waitForFunction(t=>t.counters().waits>1,tracker)
  assert.equal((await count()).links,start.links)
  assert.equal((await count()).draws,start.draws)
  await mode('关闭')
  await gone()
  const cancelled=await count()
  await settle(p)
  assert.equal((await count()).waits,cancelled.waits)
  await tracker.evaluate(t=>t.fault('sync'))
  await mode('轻动态')
  await checkRainEdges(panel)
  assert.equal((await count()).links,start.links+2)
  await p.waitForFunction(({t,old})=>t.counters().draws>old,{t:tracker,old:start.draws})
  await tracker.evaluate(t=>t.fault(''))

  // A late failure from the static fallback may not take down the new
  // active shader, even for the same rain in the same window.
  const baseline=(await count()).reads
  await p.evaluate(()=>{Reflect.get(window,'fixture').late=true})
  await mode('静态')
  await p.waitForFunction(n=>Reflect.get(window,'fixture').read.length>n,baseline)
  await mode('轻动态')
  await checkRainEdges(panel)
  await p.evaluate(()=>{
    const f=Reflect.get(window,'fixture')
    f.late=false
    f.unblock(true)
  })
  await settle(p)
  await checkRainEdges(panel)
  assert.equal((await count()).contexts,2)
  await mode('关闭')
  await gone()
  const end=await count()
  await save()
  await settle(p)
  assert.equal((await count()).draws,end.draws)
  await appearance(p)
  await mode('轻动态')
  await checkRainEdges(panel)
  await p.evaluate(()=>{
    document.querySelector('body > #ui-bar')!.remove()
    document.dispatchEvent(new Event(':passageend'))
  })
  await panel.waitFor({state:'hidden'})
  await gone()
  await tracker.dispose()
  console.log('PASS flow: both rims, two panes, stowed rail, glass, rain, motion, loss, compile, draw, retry, cleanup')
}
