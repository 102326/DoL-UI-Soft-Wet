import assert from 'node:assert/strict'
import type {Locator,Page} from 'playwright'
import {settle} from './desk-settings.mts'
import {exerciseOverlay} from './overlay-path.mts'

export async function checkWell(field:Locator){
  const actual=await field.evaluate(n=>{
    const style=getComputedStyle(n)
    return {height:n.getBoundingClientRect().height>=44,scheme:style.colorScheme,
      radius:style.borderRadius,recess:style.boxShadow.includes('inset')}
  })
  assert.deepEqual(actual,{height:true,scheme:'dark',radius:'6px',recess:true})
}

// The sample must stay visible while adjusting a longer column of
// settings. When the sample itself overflows, its last action must scroll in.
export async function checkPreviewScroll(page:Page,url:string){
  await page.setViewportSize({width:1280,height:800})
  await page.goto(url+'?rail')
  await page.locator('#sw-next-settings').tap()
  const panel=page.getByRole('dialog',{name:'界面设置'})
  const body=panel.locator('.body')
  const scroll=async()=>{
    await body.evaluate(n=>n.scrollTo({top:n.scrollHeight,behavior:'instant'}))
    await settle(page)
    return body.evaluate(n=>{
      const box=n.getBoundingClientRect()
      const sample=n.querySelector('aside')!.getBoundingClientRect()
      const btn=n.querySelector('aside button')!
      const r=btn.getBoundingClientRect()
      const hit=(n.getRootNode() as ShadowRoot).elementFromPoint(r.x+r.width/2,r.y+r.height/2)
      return {scroll:n.scrollTop,top:sample.top-box.top,bottom:r.bottom-box.bottom,
        reachable:r.top>=box.top && r.bottom<=box.bottom && btn.contains(hit)}
    })
  }
  await panel.getByText('界面外观',{exact:true}).tap()
  const normal=await scroll()
  assert.ok(normal.scroll>30 && Math.abs(normal.top)<=2 && normal.reachable,JSON.stringify(normal))
  await panel.getByText('阅读排版',{exact:true}).tap()
  await panel.getByRole('slider',{name:'正文字号'}).fill('150')
  await panel.getByRole('slider',{name:'行距',exact:true}).fill('210')
  assert.equal(await panel.locator('.sample').evaluate(n=>getComputedStyle(n).fontSize),'24px')
  await page.setViewportSize({width:824,height:430})
  await settle(page)
  const enlarged=await scroll()
  assert.ok(enlarged.scroll>30 && enlarged.reachable,JSON.stringify(enlarged))
  const title=panel.locator('aside h2'),first=await title.textContent()
  await panel.locator('aside button').tap()
  assert.notEqual(await title.textContent(),first)
  await page.keyboard.press('Escape')
  await panel.waitFor({state:'hidden'})
}

export async function checkSettingsRoot(page:Page,url:string,shared=true){
  await page.setViewportSize({width:1150,height:824})
  await page.goto(url+'?rail')
  const grip=page.locator('.grip')
  const panel=page.getByRole('dialog',{name:'界面设置'})
  const shortcuts=page.locator('#shortcuts')
  const opener=page.locator('#sw-next-settings')
  await grip.press('Enter')
  await shortcuts.getByText('界面设置').press('Enter')
  await panel.waitFor()
  const tool=await grip.elementHandle()
  assert.ok(tool)
  const result=await panel.evaluate((node,entry)=>{
    const root=node.getRootNode() as ShadowRoot
    const ids=[...root.querySelectorAll('[id]')].map(n=>n.id)
    const label=node.getAttribute('aria-labelledby')
    return {shared:root===entry.getRootNode(),unique:new Set(ids).size===ids.length,
      focus:root.activeElement===node.querySelector('.close'),modal:node.matches(':modal'),
      label:label && root.getElementById(label)?.textContent,open:root.mode==='open'}
  },tool)
  assert.deepEqual(result,{shared,unique:true,focus:true,modal:true,label:'界面设置',open:true})
  await panel.evaluate(n=>n.querySelector('input')?.focus())
  await grip.evaluate(n=>(n as HTMLButtonElement).focus())
  assert.ok(await panel.evaluate(n=>n.matches(':focus-within')),'modal still owns focus')
  await page.keyboard.press('Escape')
  await panel.waitFor({state:'hidden'})
  assert.ok(await grip.evaluate(n=>n.matches(':focus')))
  // A different surface under the same host is outside the edge menu.
  await grip.tap()
  await shortcuts.waitFor()
  await opener.evaluate(n=>(n as HTMLButtonElement).click())
  await panel.waitFor()
  assert.equal(await grip.getAttribute('aria-expanded'),'false')
  await page.keyboard.press('Escape')
  assert.ok(await tool.evaluate(n=>n.isConnected))
  await tool.dispose()
  await settle(page)
  if(!shared)return
  // The browser posts a close event *after* a native close. A new keyboard
  // destination in that interval owns focus.
  await opener.click()
  await panel.evaluate(n=>{
    const dialog=n as HTMLDialogElement
    dialog.close()
    document.querySelector<HTMLButtonElement>('#ui-bar-toggle')!.focus()
  })
  await page.locator('dialog.settings .sheet').waitFor({state:'detached'})
  assert.equal(await page.evaluate(()=>document.activeElement?.id),'ui-bar-toggle')
  const leases=await page.evaluate(()=>{
    const {createLayer}=Reflect.get(window,Symbol.for('stone-free.next.host')) as typeof import('../../host/dialog')
    const owner=document.body.appendChild(document.createElement('div'))
    const root=owner.attachShadow({mode:'open'})
    const a=createLayer(document,'.a{display:block}',owner,root)
    const b=createLayer(document,'.b{display:block}',owner,root)
    a.dispose()
    a.dispose()
    const retained=b.slot.isConnected && root.childElementCount===2 && !a.slot.isConnected
    b.dispose()
    const clean=owner.isConnected && root.childElementCount===0
    owner.remove()
    return {retained,clean}
  })
  assert.deepEqual(leases,{retained:true,clean:true})
  await checkRadioRelease(page,opener,panel)
}

// A detached radio can still be in the shadow root's named group, keeping
// a hidden sheet and the old reading preview alive through its listeners.
async function checkRadioRelease(page:Page,opener:Locator,panel:Locator){
  const cdp=await page.context().newCDPSession(page)
  try{
    for(const name of ['界面外观','快捷工具']){
      await opener.tap()
      await panel.getByRole('button',{name,exact:true}).tap()
      const radios=panel.locator('input[type=radio][name]')
      assert.equal(await radios.count(),name==='界面外观'?10:4)
      if(name==='快捷工具')assert.deepEqual(await radios.evaluateAll(nodes=>nodes.map(el=>el.getAttribute('name'))),
        ['shortcut-layout','shortcut-layout','edge-side','edge-side'])
      const retired=await panel.evaluateHandle(n=>({
        sheet:new WeakRef(n.querySelector('.sheet')!),
        choices:[...n.querySelectorAll('input[type=radio]')].map(i=>new WeakRef(i))
      }))
      try{
        if(name==='界面外观')await panel.getByRole('button',{name:'快捷工具',exact:true}).tap()
        await panel.getByRole('button',{name:'取消',exact:true}).tap()
        await panel.waitFor({state:'hidden'})
        // A cancelled entrance can retain its animation target until
        // Chromium retires the effect at the end of the 140ms interval.
        await page.waitForTimeout(260)
        await cdp.send('HeapProfiler.collectGarbage')
        assert.ok(await retired.evaluate(r=>!r.sheet.deref()&&r.choices.every(n=>!n.deref())),name+' radios retired')
      }finally{await retired.dispose()}
    }
  }finally{await cdp.detach()}
}

const viewports=[[1150,824],[768,1024],[844,390],[590,328],[430,860],[390,700],[320,568]] as const

export async function checkInk(page:Page,url:string){
  const grip=page.locator('.grip')
  const panel=page.getByRole('dialog',{name:'界面设置'})
  const button=(name:string)=>panel.getByRole('button',{name,exact:true})
  const open=async()=>{
    await grip.tap()
    await page.locator('#shortcuts').getByText('界面设置').tap()
    await panel.waitFor()
    await panel.evaluate(d=>Promise.allSettled(d.getAnimations({subtree:true}).map(a=>a.finished)))
  }
  const key='soft-wet.next.game.v1'
  const saveState=()=>button('保存').evaluate(n=>{
    const style=getComputedStyle(n)
    const icon=n.closest('.sheet')!.querySelector('nav [aria-pressed=true] svg')!
    const same=getComputedStyle(icon).color===style.backgroundColor
    return {disabled:n.matches(':disabled'),filled:same}
  })
  const saved=()=>page.evaluate(k=>localStorage.getItem(k),key)
  const font=panel.getByRole('slider',{name:'正文字号'})
  const left=panel.getByRole('radio',{name:'左侧'})
  const right=panel.getByRole('radio',{name:'右侧'})
  const usable=async()=>{
    const defects=await panel.evaluate(d=>{
      const bad:string[]=[]
      for(const el of [d,...d.querySelectorAll('.sheet,.fields,.body,nav,footer,.scale,.position')]){
        if(el.scrollWidth>el.clientWidth+1)bad.push('overflow '+el.className)
      }
      const targets=[...d.querySelectorAll('button,.colors label,.toggle,.segments label,input[type=range]')]
      for(const t of targets){
        const b=t.getBoundingClientRect()
        if(b.width<44 || b.height<44)bad.push('small '+(t.getAttribute('aria-label')||t.textContent))
        if(t.closest('footer,nav') || t.matches('.close')){
          const hit=(d.getRootNode() as ShadowRoot).elementFromPoint(b.x+b.width/2,b.y+b.height/2)
          if(!t.contains(hit))bad.push('blocked '+t.textContent)
        }
      }
      return bad
    })
    assert.deepEqual(defects,[],JSON.stringify(page.viewportSize()))
  }
  await page.goto(url+'?rail')
  await page.emulateMedia({reducedMotion:'reduce'})
  const before=await saved()
  for(const [width,height] of viewports){
    await page.setViewportSize({width,height})
    await settle(page)
    await open()
    await usable()
    assert.deepEqual(await saveState(),{disabled:true,filled:false})
    if(width===390 || width===320)assert.ok((await font.boundingBox())!.width>=width*.45)
    const overflow=await panel.locator('.body').evaluate(n=>n.scrollHeight-n.clientHeight)
    assert.ok(overflow<=1,'default reading rows should fit at '+width+'x'+height+' (overflow '+overflow+')')
    const pointers=await panel.locator('.scale').evaluateAll(scales=>scales.map(s=>{
      const r=s.querySelector('input')!
      const track=r.getBoundingClientRect()
      const mark=s.querySelector('.indices b')!.getBoundingClientRect()
      const ratio=(Number(r.value)-Number(r.min))/(Number(r.max)-Number(r.min))
      return Math.abs(mark.x+mark.width/2-track.x-8.5-(track.width-17)*ratio)<1
    }))
    assert.deepEqual(pointers,[true,true,true,true])
    // Exercise the visible round thumb, not just a synthetic range value.
    if(width===1150 || width===390){
      const box=(await font.boundingBox())!
      const point=(t:number)=>({x:box.x+8.5+(box.width-17)*t,y:box.y+16})
      if(width===1150){
        const start=point(.5),end=point(.75)
        await page.mouse.move(start.x,start.y)
        await page.mouse.down()
        await page.mouse.move(end.x,end.y,{steps:5})
        await page.mouse.up()
      }else{
        const cdp=await page.context().newCDPSession(page)
        try{
          await cdp.send('Input.dispatchTouchEvent',{type:'touchStart',touchPoints:[point(.5)]})
          for(const t of [.55,.63,.69,.75])
            await cdp.send('Input.dispatchTouchEvent',{type:'touchMove',touchPoints:[point(t)]})
          await cdp.send('Input.dispatchTouchEvent',{type:'touchEnd',touchPoints:[]})
        }finally{await cdp.detach()}
      }
      assert.equal(await font.inputValue(),'125')
      assert.equal(await saved(),before)
      await button('恢复本页默认').tap()
    }
    await button('增大正文字号').tap()
    assert.equal(await font.inputValue(),'105')
    assert.deepEqual(await saveState(),{disabled:false,filled:true})
    await font.press('End')
    assert.ok(await button('增大正文字号').isDisabled())
    await font.press('Home')
    assert.ok(await button('减小正文字号').isDisabled())
    await font.press('ArrowRight')
    assert.equal(await font.inputValue(),'55')
    await button('恢复本页默认').tap()
    assert.ok(await button('保存').isDisabled())
    await button('界面外观').tap()
    await usable()
    await panel.getByText('暮砂',{exact:true}).tap()
    assert.ok(await panel.getByRole('radio',{name:'潮蓝'}).isChecked())
    await panel.getByText('松绿',{exact:true}).tap()
    const glass=panel.getByRole('switch',{name:'Acrylic 玻璃'})
    await glass.uncheck()
    assert.ok(await button('增大玻璃通透度').isDisabled())
    assert.equal(await panel.locator('.sheet').evaluate(e=>getComputedStyle(e).backdropFilter),'none')
    await button('快捷工具').tap()
    await panel.getByText('手势与停靠',{exact:true}).tap()
    await panel.getByText('页面增强',{exact:true}).tap()
    await usable()
    await right.press('ArrowLeft')
    assert.ok(await left.isChecked())
    await button('放弃更改').tap()
    await panel.waitFor({state:'hidden'})
    assert.equal(await saved(),before)
    assert.ok(await grip.evaluate(g=>g.matches(':focus')))
  }
  // Only save through the actual settings controller. A hidden grip no
  // longer owns focus. A collapsed native rail must remain reachable.
  await open()
  await button('快捷工具').tap()
  await panel.getByText('手势与停靠',{exact:true}).tap()
  await panel.getByText('页面增强',{exact:true}).tap()
  await left.tap()
  await button('保存').tap()
  await panel.waitFor({state:'hidden'})
  await page.reload()
  await grip.waitFor()
  await settle(page)
  assert.ok((await grip.boundingBox())!.x<=1)
  await open()
  await button('快捷工具').tap()
  await panel.getByText('手势与停靠',{exact:true}).tap()
  await panel.getByText('页面增强',{exact:true}).tap()
  assert.ok(await left.isChecked())
  await panel.getByRole('switch',{name:'显示贴边工具柄'}).uncheck()
  assert.ok(await right.isDisabled())
  await button('保存').tap()
  await panel.waitFor({state:'hidden'})
  await settle(page)
  assert.equal(await grip.count(),0)
  assert.equal(await page.evaluate(()=>document.activeElement?.id),'ui-bar-toggle')
  await page.locator('#ui-bar-toggle').press('Enter')
  await page.locator('#sw-next-settings').tap()
  await button('快捷工具').tap()
  await panel.getByText('手势与停靠',{exact:true}).tap()
  await panel.getByText('页面增强',{exact:true}).tap()
  await button('恢复本页默认').tap()
  await button('保存').tap()
  await grip.waitFor()
  assert.ok((await grip.boundingBox())!.x>260)
}

export async function checkPalettes(page:Page,url:string){
  const key='soft-wet.next.game.v1'
  // A record written before palettes existed, including an unrelated extension.
  const previous={accent:'iris',clarity:47,edgeSide:'left',edgeY:.32,font:120,controls:115,extra:'keep'}
  await page.goto(url+'?rail')
  await page.evaluate(([key,text])=>localStorage.setItem(key,text),[key,JSON.stringify(previous)] as const)
  await page.reload()
  const saved=()=>page.evaluate(k=>JSON.parse(localStorage.getItem(k)!),key)
  const panel=page.getByRole('dialog',{name:'界面设置'})
  const bg=(node:Locator)=>node.evaluate(n=>getComputedStyle(n).backgroundColor)
  const rail=page.locator('#ui-bar')
  const entry=page.locator('#sw-next-settings')
  const palette=(name:string)=>panel.getByRole('radio',{name,exact:true})
  const open=async()=>{
    await entry.click()
    await panel.getByText('界面外观',{exact:true}).click()
  }
  const close=async(name:string)=>{
    await panel.getByRole('button',{name,exact:true}).click()
    await panel.waitFor({state:'hidden'})
    await settle(page)
    assert.ok(await entry.evaluate(n=>n.matches(':focus')))
  }
  const untouched=()=>page.locator('body,#passages,.intro,.message,#extension').evaluateAll(nodes=>nodes.map(n=>{
    const s=getComputedStyle(n)
    return [s.color,s.backgroundColor,s.fontSize]
  }))
  await entry.waitFor()
  // A body-level consumer receives saved tokens immediately. A draft,
  // release or replacement must not affect another author or body.
  const bound=await page.evaluateHandle(()=>{
    const root=document.querySelector('#passages')!
    const bind=Reflect.get(root,Symbol.for('soft-wet.next.bindTheme'))
    const popup=document.body.appendChild(document.createElement('aside'))
    popup.setAttribute('aria-label','theme probe')
    popup.style.setProperty('--author-accent','purple')
    const stop=bind(popup)
    return {popup,stop}
  })
  const popup=page.locator('aside[aria-label="theme probe"]')
  const paletteOf=(node:Locator)=>node.evaluate(n=>{
    const css=getComputedStyle(n)
    return ['surface','text','accent','primary-text','control','current','hover','pressed','stroke','control-radius','blur','action']
      .map(name=>css.getPropertyValue('--swn-'+name).trim())
  })
  const starting=await paletteOf(popup)
  assert.ok(starting.every(Boolean))
  assert.deepEqual(starting,await paletteOf(rail))
  const before=await untouched(), initial=await bg(rail)
  const position=await page.locator('.grip').boundingBox()
  await open()
  assert.ok(await palette('墨线').isChecked())
  await palette('墨线').press('ArrowRight')
  assert.ok(await palette('松影').isChecked())
  assert.ok(await palette('鸢紫').isChecked())
  assert.match(await bg(panel.locator('.sheet')),/^rgba\(19, 31, 30,/)
  assert.equal(await bg(rail),initial)
  await close('放弃更改')
  assert.deepEqual(await saved(),previous)
  assert.deepEqual(await paletteOf(popup),starting)
  assert.equal(await bg(rail),initial)
  await open()
  await palette('暮砂').check()
  await panel.getByRole('switch',{name:'Acrylic 玻璃'}).uncheck()
  await close('保存')
  assert.deepEqual(await paletteOf(popup),await paletteOf(rail))
  assert.notDeepEqual(await paletteOf(popup),starting)
  await bound.evaluate(({stop})=>{stop();stop()})
  assert.ok((await paletteOf(popup)).every(v=>!v))
  assert.equal(await popup.evaluate(n=>getComputedStyle(n).getPropertyValue('--author-accent')),'purple')
  await bound.evaluate(({popup})=>popup.remove())
  await bound.dispose()
  for(const reload of [false,true]){
    if(reload)await page.reload()
    await entry.waitFor()
    await settle(page)
    assert.deepEqual(await saved(),{...previous,palette:'dusk',glass:false})
    assert.equal(await bg(rail),'rgb(44, 34, 31)')
    assert.equal(await bg(page.locator('.grip .lip')),await bg(rail))
    assert.deepEqual(await page.locator('.grip').boundingBox(),position)
    assert.deepEqual(await untouched(),before)
    await exerciseOverlay(page,'journal','rail',async()=>{
      assert.equal(await bg(page.locator('#customOverlayContainer')),'rgb(46, 36, 32)')
    })
  }
  await open()
  assert.ok(await palette('暮砂').isChecked())
  await panel.getByText('恢复本页默认',{exact:true}).click()
  assert.ok(await palette('墨线').isChecked() && await palette('潮蓝').isChecked())
  await close('保存')
  assert.deepEqual(await saved(),{...previous,palette:'ink',accent:'tide',glass:true,clarity:64})
  assert.deepEqual(await untouched(),before)
}
