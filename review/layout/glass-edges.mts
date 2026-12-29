import assert from 'node:assert/strict'
import type {Locator,Page} from 'playwright'
import {settle} from './desk-settings.mts'
import {exerciseOverlay} from './overlay-path.mts'

export const edges='style[data-sww-rules]'
export async function material(p:Page,effect:string){
  await p.locator(edges+'[data-sww-rules="'+effect+'"]').waitFor({state:'attached'})
  await settle(p)
  // In particular, no art on the body, paper, passage or shortcut handle.
  assert.equal(await p.locator('#sw-weather-ribbons,[data-sf-owner="SoftWetWeather"]').count(),0)
  const bare=p.locator('html,body,#ui-bar,#canvasSkybox,#story,#passages,#passages > .passage,#passage-content,.grip,.dock,.anchor')
  await unpainted(bare)
}

export async function unpainted(nodes:Locator){
  const hits=await nodes.evaluateAll(list=>list.filter(el=>['::before','::after'].some(
    pseudo=>getComputedStyle(el,pseudo).backgroundImage.includes('data:image/webp;base64,')))
    .map(n=>n.id||n.className||n.nodeName))
  assert.deepEqual(hits,[],'Unexpected edge decoration on '+nodes)
}

export async function checkGlass(box:Locator,strength:number,moving:boolean){
  await box.waitFor()
  const data=await box.evaluate(n=>{
    const area=n.getBoundingClientRect()
    const own=getComputedStyle(n)
    const sides=['::before','::after'].map((pseudo,i)=>{
      const s=getComputedStyle(n,pseudo)
      return {
        shown:s.content==='""' && s.position==='absolute' && s.backgroundImage.startsWith('url("data:image/webp;base64,') &&
          s.maskImage.includes('linear-gradient') && s.maskComposite.includes('intersect'),
        planes:s.backgroundImage.match(/data:image\/webp;base64,/g)?.length,tile:s.backgroundSize.split(',')[0],
        clip:s.backgroundClip,pad:parseFloat(s.paddingRight),
        width:parseFloat(s.width),height:parseFloat(s.height),inset:parseFloat(i?s.right:s.left),
        top:parseFloat(s.top),bottom:parseFloat(s.bottom),pointer:s.pointerEvents,z:s.zIndex,
        alpha:parseFloat(s.opacity),animation:s.animationName
      }
    })
    const kind=document.querySelector<HTMLElement>('style[data-sww-rules]')?.dataset.swwRules
    return {id:n.id||n.className,kind,area:[area.width,area.height],width:n.clientWidth,height:n.clientHeight,
      opacity:own.getPropertyValue('--swn-panel-opacity'),glass:own.backdropFilter,position:own.position,sides}
  })
  const why=JSON.stringify(data)
  assert.ok(data.glass!=='none' && data.position!=='static',why)
  const rain=data.kind==='rain'
  const band=rain?Math.min(48,data.width*.11):Math.min(160,data.width*.2)
  for(const s of data.sides){
    assert.ok(s.shown && s.pointer==='none' && s.z==='-1',why)
    assert.ok(s.width>0 && Math.abs(s.width-band)<1,why)
    assert.ok(s.inset>=0 && s.width+s.inset<=data.width*.22,why)
    assert.match(data.glass,/blur\(24px\) saturate\(1\.28\)/,why)
    // Only the textures should move. Check the edges stay inside the window.
    assert.equal(s.planes,3,why)
    assert.equal(s.tile,rain?'3824px 832px':'1152px 896px',why)
    if(rain){
      assert.equal(s.clip,'border-box, content-box, border-box',why)
      assert.ok(Math.abs(s.width-s.pad-Math.min(s.width,24))<.05,why)
    }
    assert.ok(s.height>0 && s.top>=8 && s.bottom>=8 && s.top+s.height+s.bottom<=data.height+1,why)
    assert.equal(s.animation,moving?'swn-glass-'+data.kind:'none',why)
    assert.ok(Math.abs(s.alpha-strength)<.002,why)
  }
  return {frame:data.id,width:data.width,height:data.height,band:data.sides[0]!.width}
}

// Scrub both sides to identical local times, allowing for their different
// start delays. Inspect actual CSS positions immediately before the seam.
export async function weatherCycle(box:Locator,kind:'rain'|'snow'|'fog'){
  const result=await box.evaluate((n,kind)=>{
    const animations=n.getAnimations({subtree:true}).filter(a=>a instanceof CSSAnimation && a.animationName==='swn-glass-'+kind)
    const durations=animations.map(a=>Number(a.effect!.getTiming().duration))
    const delays=animations.map(a=>a.effect!.getTiming().delay)
    const times=animations.map(a=>a.currentTime)
    try{
      // Include peaks as well as intermediate samples. Fast changes of
      // direction can otherwise escape both travel and crop checks.
      const phases={
        rain:Array.from({length:150},(_,k)=>(k+.5)/150),
        snow:[.09,.22,.32,.45,.53,.62,.7,.81,.93],
        fog:[.14,.32,.54,.81]
      }
      const samples=kind==='rain'?[0,...phases.rain,.99998,1]:
        [...new Set([0,.1,.16,.25,.4,.5,.75,.88,.99998,1,...phases[kind]])]
      const frames=samples.sort((a,b)=>a-b).map(phase=>{
        animations.forEach((a,i)=>{a.pause();a.currentTime=delays[i]!+(1+phase)*durations[i]!})
        const sides=['::before','::after'].map((pseudo,i)=>{
          const s=getComputedStyle(n,pseudo)
          // Rain mirrors a fixed crop. The other effects measure their
          // right-hand strips from the opposite edge of the atlas.
          const x=s.backgroundPositionX.split(',').map(v=>{
            if(kind==='rain')return parseFloat(v)
            const px=Number(v.match(/(-?[\d.]+)px/)?.[1])
            return i?parseFloat(s.width)-1152+px:px
          })
          return {alpha:Number(s.opacity),x,y:s.backgroundPositionY.split(',').map(parseFloat),width:parseFloat(s.width)}
        })
        return {phase,sides}
      })
      return {durations,delays,frames}
    }finally{
      animations.forEach((a,i)=>{a.currentTime=times[i]!;a.play()})
    }
  },kind)
  const duration={rain:5000,snow:41600,fog:27000}[kind]
  assert.equal(result.durations.length,2)
  assert.ok(result.durations.every(d=>Math.abs(d-duration)<1))
  assert.notEqual(result.delays[0],result.delays[1])
  const spread=(values:number[])=>Math.max(...values)-Math.min(...values)
  for(const i of [0,1]){
    const rows=result.frames.map(f=>f.sides[i]!)
    const start=rows[0]!
    assert.ok(start.alpha>0)
    for(const {phase,sides} of result.frames){
      const {x,y,width,alpha}=sides[i]!
      const why=JSON.stringify({kind,phase,i,x,y,width})
      assert.equal(alpha,start.alpha)
      assert.equal(x.length,3,why)
      assert.equal(y.length,3,why)
      assert.equal(x[0],start.x[0],why)
      assert.equal(y[0],0,why)
      if(kind==='rain'){
        // The wet pane is fixed. Clip one complete frame and advance
        // one distant rain strip by the same fraction of its height.
        const index=Math.floor((phase%1)*150)
        assert.ok(Math.abs(x[0]!+i*56)<.01 && width<=48,why)
        assert.ok(Math.abs(x[1]!+224+24*index)<.01,why)
        assert.ok(Math.abs(x[2]!+112+i*56)<.01,why)
        assert.equal(y[1],i?309:0,why)
        assert.ok(Math.abs(y[2]!-index*832/150)<.01,why)
        continue
      }
      x.forEach((offset,k)=>{
        const crop=-offset-(384*k+192*i)
        assert.ok(crop>=0 && crop+width<=192,why)
      })
      if(kind==='snow'){
        const travel=(phase%1)*896
        assert.ok(Math.abs(y[2]!-travel)<.06,why)
        assert.ok(Math.abs(y[1]!-travel*2)<.06,why)
      }
      if(phase>=.99998){
        assert.ok(y.every(v=>Math.abs(v-896*Math.round(v/896))<.2),why)
        assert.ok(x.every((v,j)=>Math.abs(v-start.x[j]!)<.1),why)
      }
    }
    const wind=spread(rows.map(r=>r.x[1]!))
    if(kind==='rain'){
      assert.equal(new Set(rows.map(r=>r.x[1])).size,150)
    }else if(kind==='snow')assert.ok(wind>15)
    else assert.ok(wind>18 && spread(rows.map(r=>r.y[2]!))>30)
  }
  return {duration,delays:result.delays,phases:result.frames.length}
}

export async function opaquePreview(p:Page,strength:number){
  const entry=p.locator('#sw-next-settings')
  const settings=p.locator('dialog.settings[open]')
  const sheet=settings.locator('.sheet')
  await entry.tap()
  await p.locator(edges).waitFor({state:'attached'})
  await settle(p)
  await checkGlass(sheet,strength,false)
  await settings.getByRole('button',{name:'界面外观',exact:true}).tap()
  const control=settings.getByRole('switch',{name:'Acrylic 玻璃'})
  assert.ok(await control.isChecked())
  await control.tap()
  await settle(p)
  await unpainted(sheet)
  assert.equal(await sheet.evaluate(n=>getComputedStyle(n).backdropFilter),'none')
  assert.ok(await settings.getByRole('slider',{name:'边缘强度'}).isDisabled())
  assert.equal(await settings.locator('input[name=weather]:disabled').count(),3)
  await settings.getByText(/开启 Acrylic 玻璃后可见/).waitFor()
  await p.locator(edges).waitFor({state:'detached'})
  await control.tap()
  await p.locator(edges).waitFor({state:'attached'})
  await settle(p)
  await checkGlass(sheet,strength,false)
  await settings.getByRole('button',{name:'取消',exact:true}).tap()
  await settings.waitFor({state:'hidden'})
  await settle(p)
}

// Saving a glass preference must not activate weather on the bare rail.
// Re-open the actual eligible surfaces after each save.
export async function savedGlass(p:Page,strength:number){
  const original=p.locator(edges)
  const dialog=p.locator('dialog.settings[open]')
  for(const glass of [false,true]){
    await p.locator('#sw-next-settings').tap()
    await dialog.getByRole('button',{name:'界面外观',exact:true}).tap()
    const control=dialog.getByRole('switch',{name:'Acrylic 玻璃'})
    assert.equal(await control.isChecked(),!glass)
    await control.tap()
    await original.waitFor({state:glass?'attached':'detached'})
    await dialog.getByRole('button',{name:'保存',exact:true}).tap()
    await dialog.waitFor({state:'hidden'})
    await original.waitFor({state:'detached'})
    await unpainted(p.locator('#ui-bar'))
    const check=async(box:Locator)=>{
      await box.waitFor()
      if(glass){
        await original.waitFor({state:'attached'})
        await settle(p)
        await checkGlass(box,strength,false)
      }else{
        await settle(p)
        assert.equal(await original.count(),0)
        assert.equal(await box.evaluate(n=>getComputedStyle(n).backdropFilter),'none')
        await unpainted(box)
      }
    }
    await p.locator('.grip').tap()
    const tray=p.locator('.tool-frame')
    await check(tray)
    await p.keyboard.press('Escape')
    await tray.waitFor({state:'hidden'})
    await original.waitFor({state:'detached'})
    await exerciseOverlay(p,'journal','rail',async()=>{
      await check(p.locator('dialog#customOverlayContainer:modal, div#customOverlayContainer:not(.hidden) > #customOverlay'))
    },close=>close.tap())
    await original.waitFor({state:'detached'})
  }
}

export async function checkRainEdges(pane:Locator){
  const layer=pane.locator('[data-swn-flow]')
  await layer.waitFor()
  await settle(layer.page())
  await layer.page().waitForFunction(()=>{
    const root=document.querySelector('[data-sw-next-tools] > div')?.shadowRoot
    return [document,root].every(scope=>scope &&
      [...scope.querySelectorAll<HTMLCanvasElement>('[data-swn-flow] canvas')].every(c=>c.width>0&&c.width<=56))
  })
  const ok=await layer.evaluate(n=>{
    const box=n.getBoundingClientRect(),outer=(n as HTMLElement).offsetParent!.getBoundingClientRect()
    const sides=n.querySelectorAll('canvas')
    return box.height>40 && box.width>80 && Math.abs(outer.width-box.width)<=4 && Math.abs(outer.height-box.height)<=4 &&
      Math.abs(outer.x-box.x)<=2 && Math.abs(outer.y-box.y)<=2 && sides.length===2 &&
      [...sides].every((c,i)=>{
        const strip=c.parentElement!.parentElement!.getBoundingClientRect()
        return getComputedStyle(c).pointerEvents==='none' && getComputedStyle(n).pointerEvents==='none' &&
          strip.width<=56 && Math.abs(strip.height-box.height)<1 &&
          Math.abs(i?strip.right-box.right:strip.left-box.left)<1 && c.width>0 && c.width<=56 && c.height>0 &&
          !n.contains(document.elementFromPoint(strip.x+3,strip.y+strip.height/2))
      })
  })
  assert.ok(ok)
}
