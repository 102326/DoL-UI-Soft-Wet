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
  const bare=p.locator('html,body,#story,#passages,#passages > .passage,#passage-content,.grip,.dock,.anchor')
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
        width:parseFloat(s.width),height:parseFloat(s.height),inset:parseFloat(i?s.right:s.left),
        top:parseFloat(s.top),bottom:parseFloat(s.bottom),pointer:s.pointerEvents,z:s.zIndex,
        alpha:parseFloat(s.opacity),animation:s.animationName
      }
    })
    const rain=document.querySelector('style[data-sww-rules="rain"]')!==null
    return {id:n.id||n.className,rain,area:[area.width,area.height],width:n.clientWidth,height:n.clientHeight,
      opacity:own.getPropertyValue('--swn-panel-opacity'),glass:own.backdropFilter,position:own.position,sides}
  })
  const why=JSON.stringify(data)
  assert.ok(data.glass!=='none' && data.position!=='static',why)
  for(const s of data.sides){
    assert.ok(s.shown && s.pointer==='none' && s.z==='-1',why)
    assert.ok(s.width>0 && Math.abs(s.width-Math.min(160,data.width*.2))<1,why)
    assert.ok(s.inset>=0 && s.width+s.inset<=data.width*.22,why)
    assert.match(data.glass,/blur\(24px\) saturate\(1\.28\)/,why)
    // Both ends of the 16px travel must remain inside the window.
    assert.ok(s.height>0 && s.top>=8 && s.bottom>=8 && s.top+s.height+s.bottom<=data.height+1,why)
    assert.equal(s.animation,moving?(data.rain?'swn-glass-rain':'swn-glass-drift'):'none',why)
    if(!moving || data.rain)assert.ok(Math.abs(s.alpha-strength)<.002,why)
  }
  return {frame:data.id,width:data.width,height:data.height,band:data.sides[0]!.width}
}

// Sample the compositor at exact fractions, including the wrap. No opacity
// pulses, repaint of the frame, or abrupt teleport smaller than one tile.
export async function rainCycle(box:Locator){
  const result=await box.evaluate(n=>{
    const rain=n.getAnimations({subtree:true}).filter(a=>a instanceof CSSAnimation && a.animationName==='swn-glass-rain')
    const durations=rain.map(a=>Number(a.effect!.getTiming().duration))
    const delays=rain.map(a=>a.effect!.getTiming().delay)
    const times=rain.map(a=>a.currentTime)
    try{
      const frames=[0,.25,.5,.75,1].map(progress=>{
        rain.forEach((a,i)=>{a.pause();a.currentTime=progress*durations[i]!})
        return ['::before','::after'].map(side=>{
          const s=getComputedStyle(n,side)
          return {alpha:Number(s.opacity),y:parseFloat(s.backgroundPositionY),tile:parseFloat(s.backgroundSize.split(' ')[1]!)}
        })
      })
      return {durations,delays,frames}
    }finally{
      rain.forEach((a,i)=>{a.currentTime=times[i]!;a.play()})
    }
  })
  assert.equal(result.durations.length,2)
  assert.ok(result.durations.every(d=>d>=4000 && d<=8000))
  assert.notEqual(...result.delays as [number,number])
  for(const i of [0,1]){
    const start=result.frames[0]![i]!
    assert.ok(start.tile===384 && start.alpha>0)
    for(const [k,f] of result.frames.entries()){
      const {y,alpha}=f[i]!
      assert.equal(alpha,start.alpha)
      assert.ok(Math.abs((y-start.y+start.tile)%start.tile-(k%4)*start.tile/4)<.1,JSON.stringify(result))
    }
  }
  return result
}

export async function opaquePreview(p:Page,strength:number){
  const entry=p.locator('#sw-next-settings')
  const settings=p.locator('dialog.settings[open]')
  const sheet=settings.locator('.sheet')
  await entry.tap()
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

// Each save affects the live rail, native windows and the shadow-root
// shortcuts, while the independent weather preference stays unchanged.
export async function savedGlass(p:Page,strength:number){
  const original=p.locator(edges)
  const handle=await original.elementHandle()
  assert.ok(handle)
  const dialog=p.locator('dialog.settings[open]')
  try{
    for(const glass of [false,true]){
      await p.locator('#sw-next-settings').tap()
      await dialog.getByRole('button',{name:'界面外观',exact:true}).tap()
      const control=dialog.getByRole('switch',{name:'Acrylic 玻璃'})
      assert.equal(await control.isChecked(),!glass)
      await control.tap()
      await dialog.getByRole('button',{name:'保存',exact:true}).tap()
      await dialog.waitFor({state:'hidden'})
      await settle(p)
      await original.waitFor({state:glass?'attached':'detached'})
      assert.equal(await original.count(),Number(glass))
      const check=async(box:Locator,scale=1)=>{
        await box.waitFor()
        if(glass)await checkGlass(box,strength*scale,false)
        else{
          assert.equal(await box.evaluate(n=>getComputedStyle(n).backdropFilter),'none')
          await unpainted(box)
        }
      }
      await check(p.locator('#ui-bar'),.32)
      await p.locator('.grip').tap()
      const tray=p.locator('.tool-frame')
      await check(tray)
      await p.keyboard.press('Escape')
      await tray.waitFor({state:'hidden'})
      await exerciseOverlay(p,'journal','rail',async()=>{
        await check(p.locator('dialog#customOverlayContainer:modal, div#customOverlayContainer:not(.hidden) > #customOverlay'))
      },close=>close.tap())
      assert.ok(await handle.evaluate(n=>!n.isConnected))
    }
  }finally{await handle.dispose()}
}
