import assert from 'node:assert/strict'
import type {Page} from 'playwright'
import {settings,settle} from './desk-settings.mts'
import {visibleCoat} from './wardrobe-edges.mts'

// A neutral delegate records only entry and release. Thalia itself is
// needed to check the visible popup, its content and the real redraw.
async function checkCaptionRelay(page:Page,version:string|null){
  const original=page.getByRole('button',{name:'原始布局',exact:true})
  const split=page.getByRole('button',{name:'分栏布局',exact:true})
  const fixture=await page.evaluateHandle(version=>{
    const canvas=document.querySelector<HTMLCanvasElement>('#img > canvas.mainCanvas')!
    const anchor=document.querySelector<HTMLElement>('#characterTooltip')!
    canvas.style.pointerEvents='auto'
    anchor.setAttribute('tooltip','')
    const loader=Reflect.get(window,'modUtils'),get=loader.getMod,jq=Reflect.get(window,'jQuery')
    const list=loader.getModListName
    const calls:string[]=[]
    const peer={binding:'',settings:true,disabled:false,moves:0}
    const stub={
      data:(key:string)=>key==='tooltip-settings'?peer.settings:key==='tooltip-disabled' && peer.disabled,
      trigger:({type}:{type:string})=>{if(type==='mousemove.tooltip')peer.moves++;else calls.push(type)},
      tooltip:(action:string)=>calls.push(action)
    }
    loader.getModListName=()=>version?[...list(),'CombatBody']:list()
    loader.getMod=(id:string)=>{
      if(id!=='CombatBody')return get(id)
      if(!version)calls.push('lookup of absent Mod')
      return version?{version}:undefined
    }
    Reflect.set(window,'jQuery',Object.assign((n:Element)=>n===anchor?stub:jq(n),{
      fn:stub,_data:()=>peer.binding?{[peer.binding]:[{}]}:undefined
    }))
    return {calls,peer,restore(){
      loader.getMod=get
      loader.getModListName=list
      Reflect.set(window,'jQuery',jq)
      canvas.style.removeProperty('pointer-events')
      anchor.removeAttribute('tooltip')
    }}
  },version)
  const calls=()=>fixture.evaluate(f=>f.calls)
  try{
    await split.click()
    const anchor=page.locator('#characterTooltip')
    const r=(await anchor.boundingBox())!
    const x=r.x+r.width/2,y=r.y+r.height/2
    for(const kind of ['mouseover','mouseout','mousemove']){
      await fixture.evaluate((f,key)=>{f.peer.binding=key},kind)
      await page.mouse.move(x,y)
      assert.deepEqual(await calls(),[],'keep existing '+kind)
    }
    assert.ok(await page.locator('#img > canvas.mainCanvas').evaluate(n=>n.matches(':hover')))
    await fixture.evaluate(f=>{f.peer.binding='';f.peer.settings=false})
    await page.mouse.move(x-2,y)
    await fixture.evaluate(f=>{f.peer.settings=true;f.peer.disabled=true})
    await page.mouse.move(x-1,y)
    assert.deepEqual(await calls(),[],'leave unconfigured and disabled tooltips alone')
    await fixture.evaluate(f=>{f.peer.disabled=false})
    await page.mouse.move(x+1,y)
    await page.mouse.move(x+2,y)
    if(version===null){
      assert.deepEqual(await calls(),[],'do not claim other mods with unbound canvases')
      assert.equal(await fixture.evaluate(f=>f.peer.moves),0)
      await original.press('Enter')
      return
    }
    assert.deepEqual(await calls(),['mouseenter.tooltip'],'redrawn canvas with CombatBody '+version)
    assert.equal(await fixture.evaluate(f=>f.peer.moves),2)
    await anchor.evaluate(n=>n.setAttribute('data-sw-owner','peer'))
    await page.mouse.move(x+3,y)
    assert.deepEqual(await calls(),['mouseenter.tooltip','hide'])
    await anchor.evaluate(n=>n.removeAttribute('data-sw-owner'))
    await page.mouse.move(x+4,y)
    await fixture.evaluate(f=>{f.peer.binding='mousemove'})
    await page.mouse.move(x+5,y)
    assert.deepEqual(await calls(),['mouseenter.tooltip','hide','mouseenter.tooltip','hide'])
    await fixture.evaluate(f=>{f.peer.binding=''})
    await page.mouse.move(x+6,y)
    await original.press('Enter')
    await page.mouse.move(x+7,y)
    assert.deepEqual(await calls(),['mouseenter.tooltip','hide','mouseenter.tooltip','hide','mouseenter.tooltip','hide'])
    assert.equal(await page.locator('[data-swn-hint]').count(),0)
  }finally{
    await fixture.evaluate(f=>f.restore())
    await fixture.dispose()
  }
}

// Put a test-only layer over the real synthetic layers, then read four
// distinct points from the browser screenshot. Matching DOMRects alone
// would also pass if an ancestor clipped the picture to one quadrant.
async function checkCorners(page:Page,width:number){
  const portrait=page.locator('#img')
  const probe=await portrait.evaluateHandle((node,w)=>{
    const source=node.querySelector<HTMLCanvasElement>('canvas.mainCanvas')!
    if(source.width!==w)throw new Error('Wrong backing size')
    const marks=document.createElement('canvas')
    marks.width=w
    marks.height=source.height
    const ctx=marks.getContext('2d')!
    const colors=['#ff0000','#00ff00','#0000ff','#ffff00']
    colors.forEach((color,i)=>{
      ctx.fillStyle=color
      ctx.fillRect((i%2)*.9*w,(i>>1)*.9*marks.height,.1*w,.1*marks.height)
    })
    node.append(marks)
    return marks
  },width)
  try{
    const sample=await visibleCoat(page,{width,height:await probe.evaluate(n=>n.height)})
    assert.deepEqual(sample.corners,[[255,0,0],[0,255,0],[0,0,255],[255,255,0]])
  }finally{
    await probe.evaluate(n=>n.remove())
    await probe.dispose()
  }
}

// The camera belongs to this neutral fixture. Product code never reads or
// copies pixels. A full screenshot also catches clipping by rail ancestors.
export async function checkPortraitZoom(page:Page,url:string,shot:(name:string)=>Promise<unknown>){
  const portrait=page.locator('#img')
  const enlarge=page.getByRole('button',{name:'放大立绘',exact:true})
  const close=page.getByRole('button',{name:'关闭立绘预览',exact:true})
  const viewer=page.getByRole('dialog',{name:'立绘预览',exact:true})
  const log=()=>page.locator('#log').textContent()
  const size=async(width:number,height:number)=>{
    await page.setViewportSize({width,height})
    await settle(page)
  }
  async function load(width:number,height:number){
    await size(width,height)
    await page.goto(url+'?wardrobe')
    await page.locator('#img[data-drawn]').waitFor()
    await settle(page)
  }
  async function opened(){
    await viewer.waitFor()
    await settle(page)
    assert.ok(await close.evaluate(n=>n.matches(':focus')))
    assert.ok(await viewer.evaluate(n=>n.matches('#sidebar-img-container:popover-open') &&
      n.getAttribute('aria-modal')==='true' && !!document.querySelector('#story[inert]')))
    await page.keyboard.press('Tab')
    assert.ok(await close.evaluate(n=>n.matches(':focus')))
  }
  async function released(){
    await settle(page)
    assert.equal(await page.locator(':popover-open,[data-swn-zoomed],#story[inert],#ui-bar-tray[inert],#canvasSkybox[inert]').count(),0)
    assert.ok(await enlarge.evaluate(n=>n.matches(':focus')))
  }
  async function hit(){
    assert.ok(await enlarge.evaluate(n=>{
      const b=n.getBoundingClientRect()
      return b.width>=43.99 && b.height>=43.99 && b.top>=0 && b.right<=innerWidth &&
        n.contains(document.elementFromPoint(b.x+b.width/2,b.y+b.height/2))
    }),'visible working magnifier')
  }
  for(const [width,height] of [[390,700],[1150,824],[320,480],[844,390]] as const){
    await load(width,height)
    await hit()
    const layers=await portrait.locator('canvas').elementHandles()
    assert.equal(layers.length,3)
    const before=(await portrait.boundingBox())!
    const scroll=await page.evaluate(()=>window.scrollY)
    if(width===390 || width===844)await portrait.tap()
    else await enlarge.press('Enter')
    await opened()
    assert.match(await viewer.evaluate(n=>getComputedStyle(n).backdropFilter),/blur\(/)
    const box=(await portrait.boundingBox())!
    assert.ok(box.width>before.width*1.2 && Math.abs(box.width/box.height-before.width/before.height)<.01,
      JSON.stringify({width,height,before,box}))
    assert.ok(await portrait.evaluate((n,previous)=>{
      const r=n.getBoundingClientRect()
      const layers=n.querySelectorAll('canvas')
      const head=n.parentElement!.querySelector('button')!.getBoundingClientRect()
      return head.width>=44 && head.height>=44 && head.bottom<=r.top+1 && r.left>=0 && r.right<=innerWidth &&
        r.bottom<=innerHeight && previous.every((layer,i)=>{
          if(!(layer instanceof HTMLCanvasElement))return false
          const a=layer.getBoundingClientRect()
          return layer===layers[i] && Math.abs(a.top-r.top)<1 && Math.abs(a.left-r.left)<1 &&
            Math.abs(a.width-r.width)<1 && Math.abs(a.height-r.height)<1
        })
    },layers),'same three layers, same coordinate system')
    assert.ok((await visibleCoat(page)).orange>100)
    await shot('portrait-'+width)
    if(width===390)await page.touchscreen.tap(5,5)
    else if(width===320)await close.tap()
    else if(width===844)await portrait.tap()
    else await page.keyboard.press('Escape')
    await released()
    await hit()
    assert.equal(await log(),'换装 0 次')
    assert.equal(await page.evaluate(()=>window.scrollY),scroll)
    const after=(await portrait.boundingBox())!
    // Compositing the folded sidebar rounds fractional transforms twice.
    for(const k of ['x','y','width','height'] as const)
      assert.ok(Math.abs(after[k]-before[k])<.001,JSON.stringify({k,before,after}))
    for(const layer of layers)await layer.dispose()
  }
  await load(390,700)
  for(const backing of [200,360,600]){
    if(backing!==200)await page.locator('#portrait-format').tap()
    await page.locator('#img[data-drawn]').waitFor()
    await enlarge.tap()
    await opened()
    await checkCorners(page,backing)
    await close.tap()
    await released()
  }
  // When opened from inside the phone overview, only the inner layer
  // leaves on Escape. The overview keeps its own background lock and focus.
  await page.locator('#ui-bar-toggle').tap()
  await page.locator('[data-swn-shade]').waitFor()
  await enlarge.tap()
  await opened()
  await page.keyboard.press('Escape')
  await released()
  assert.equal(await page.locator('#passage-wardrobe[inert]').count(),1)
  await page.keyboard.press('Escape')
  await page.locator('[data-swn-shade]').waitFor({state:'detached'})
  assert.equal(await page.locator('#passage-wardrobe[inert]').count(),0)
  await hit()

  // The native picture shares its frame with the inventory and two tooltip
  // targets. Only the separate magnifier may open a preview in this case.
  await load(1280,800)
  const probe=await portrait.evaluateHandle(image=>{
    const neighbor=(id:string,left:number,top:number)=>{
      const node=document.createElement('div')
      node.id=id
      node.style.cssText=`position:absolute;left:${left}px;top:${top}px;width:36px;height:32px;z-index:50`
      return node
    }
    const temperature=neighbor('characterTemperature',65,156)
    const hint=neighbor('characterTemperatureTooltip',65,156)
    const bag=neighbor('imgInv',176,122)
    const character=neighbor('characterTooltip',103,8)
    character.style.zIndex='-1'
    const item=document.createElement('button')
    item.textContent='包'
    bag.append(item)
    image.before(temperature,hint,bag)
    image.after(character)
    const calls={item:0,temperature:0,portrait:0}
    item.onclick=()=>calls.item++
    hint.addEventListener('click',()=>calls.temperature++)
    image.addEventListener('click',()=>calls.portrait++)
    return {calls,item,hint}
  })
  await settle(page)
  assert.equal(await enlarge.count(),1,'keep a separate zoom action alongside the native controls')
  await hit()
  const item=page.locator('#imgInv button'), hint=page.locator('#characterTemperatureTooltip')
  await item.click()
  await hint.click()
  await portrait.click()
  assert.equal(await viewer.count(),0)
  await enlarge.click()
  await opened()
  assert.equal(await item.isVisible(),false)
  assert.equal(await hint.isVisible(),false)
  await close.click()
  await released()
  await item.click()
  await hint.click()
  assert.deepEqual(await probe.evaluate(({calls,item,hint})=>[calls,item.isConnected,hint.isConnected]),
    [{item:2,temperature:2,portrait:1},true,true])
  await probe.dispose()
  await page.getByRole('button',{name:'原始布局',exact:true}).click()
  for(const version of [null,'1.0.0','1.0.1','1.1.0'])await checkCaptionRelay(page,version)
  await page.getByRole('button',{name:'分栏布局',exact:true}).click()
  // With temperature disabled the two original nodes disappear together.
  await page.locator('#characterTemperature').evaluate(n=>n.remove())
  await settle(page)
  assert.equal(await enlarge.count(),0,'a partially replaced caption is not ours')
  await hint.evaluate(n=>n.remove())
  await settle(page)
  await hit()
  await enlarge.click()
  await opened()
  await portrait.evaluate(n=>n.after(document.createElement('button')))
  await settle(page)
  assert.equal(await page.locator('[data-swn-magnify],:popover-open,#story[inert]').count(),0)
  assert.ok(await item.isVisible())
  await load(390,700)

  // Foreign interaction and a hidden source must retire the viewer.
  const box=page.locator('#sidebar-img-container')
  await enlarge.tap()
  await opened()
  await box.evaluate(node=>(node as HTMLElement).hidePopover())
  await page.locator('#story[inert]').waitFor({state:'detached'})
  await hit()
  await enlarge.tap()
  await opened()
  await portrait.evaluate(n=>{
    n.dataset.sfOwner='elsewhere'
    n.setAttribute('role','button')
    n.onclick=()=>{n.dataset.called=String(Number(n.dataset.called||0)+1)}
  })
  await settle(page)
  assert.equal(await page.locator('[data-swn-magnify],:popover-open,#story[inert]').count(),0)
  await portrait.tap()
  assert.equal(await portrait.getAttribute('data-called'),'1')
  await portrait.evaluate(n=>{n.onclick=null;n.setAttribute('role','img')})
  assert.equal(await enlarge.count(),0)
  await portrait.evaluate(n=>{delete n.dataset.sfOwner})
  await hit()
  await box.evaluate(n=>n.setAttribute('role','group'))
  assert.equal(await enlarge.count(),0)
  await box.evaluate(n=>n.removeAttribute('role'))
  await hit()
  await enlarge.tap()
  await opened()
  const removed=await portrait.evaluateHandle(n=>{n.remove();return n})
  await page.locator('#story[inert]').waitFor({state:'detached'})
  assert.equal(await page.locator('[data-swn-magnify],[data-swn-zoomed],:popover-open').count(),0)
  await box.evaluate((n,old)=>n.append(old),removed)
  await removed.dispose()
  await hit()
  // Opening a popover changes the containing block of an absolutely
  // positioned image. A percentage must not resolve against the preview.
  await portrait.evaluate(n=>{n.style.width='70%';n.style.height='156px';n.style.left='32px'})
  await settle(page)
  const aperture=()=>portrait.evaluate(n=>[(n as HTMLElement).offsetWidth,(n as HTMLElement).offsetHeight])
  const original=await aperture()
  await portrait.tap()
  await opened()
  assert.deepEqual(await aperture(),original)
  await size(844,390)
  assert.deepEqual(await aperture(),original)
  await close.tap()
  await released()
  assert.equal(await portrait.evaluate(n=>n.style.width),'70%')

  await load(390,700)
  await settings(page,120,120,true)
  await page.getByRole('link',{name:'外套',exact:true}).tap()
  await page.getByRole('link',{name:'观潮夹克',exact:true}).tap()
  await page.locator('#img[data-drawn]').waitFor()
  await enlarge.tap()
  await opened()
  assert.equal(await viewer.evaluate(n=>getComputedStyle(n).backdropFilter),'none')
  assert.ok((await visibleCoat(page)).blue>100)
  for(const [width,height] of [[844,390],[1280,800],[390,700],[320,480]] as const){
    await size(width,height)
    const r=(await portrait.boundingBox())!
    assert.ok(r.x>=0 && r.y>=44 && r.x+r.width<=width && r.y+r.height<=height,
      JSON.stringify({width,height,r}))
    assert.ok(await close.evaluate(n=>n.matches(':focus')))
    assert.equal(await log(),'换装 1 次')
  }
  await page.keyboard.press('Escape')
  await released()
  await hit()
  assert.ok(await portrait.evaluate(n=>{
    const s=document.querySelector('div[data-swn-fitting]')!.getBoundingClientRect()
    const r=n.getBoundingClientRect()
    return r.left>=s.left-1 && r.right<=s.right+1 && r.top>=s.top-1 && r.bottom<=s.bottom+1
  }),'back in the new folded slot after rotation')
  await page.getByRole('button',{name:'套装详情'}).tap()
  await page.keyboard.press('Escape')
  assert.ok(await page.getByRole('button',{name:'套装详情'}).evaluate(n=>n.matches(':focus')))
  await page.getByRole('button',{name:'原始布局'}).tap()
  assert.equal(await enlarge.count(),0)
  await page.getByRole('button',{name:'分栏布局'}).tap()
  await enlarge.tap()
  await opened()
  const late=await close.elementHandle()
  await page.evaluate(()=>document.dispatchEvent(new Event(':passageinit')))
  await late!.evaluate(n=>(n as HTMLElement).click())
  await late!.dispose()
  assert.equal(await page.locator(':popover-open,[data-swn-zoomed],#story[inert],#ui-bar-tray[inert]').count(),0)
  assert.equal(await enlarge.count(),0)
  assert.equal(await log(),'换装 1 次')

  // Focus may take us to another passage before presentSheet returns its
  // disposer. Start on the artwork, not on an already focused button.
  await load(390,700)
  await enlarge.evaluate(n=>n.addEventListener('focus',()=>{
    document.body.dataset.left='yes'
    document.dispatchEvent(new Event(':passageinit'))
  },{once:true}))
  await portrait.tap()
  await settle(page)
  assert.equal(await page.locator('body').getAttribute('data-left'),'yes')
  assert.equal(await page.locator(':popover-open,[data-swn-magnify],[data-swn-zoomed],#story[inert],#ui-bar-tray[inert]').count(),0)
}
