import assert from 'node:assert/strict'
import { resolve } from 'node:path'
import type { Browser } from 'playwright'

export async function checkMotion(browser:Browser, url:string, dist:string) {
  const page = await browser.newPage({offline:true,viewport:{width:1280,height:800},reducedMotion:'no-preference'})
  page.setDefaultTimeout(3000)
  const errors:string[]=[]
  page.on('pageerror',e=>errors.push(e.message))
  const lab=new URL(url)
  lab.searchParams.set('reversible','1')
  await page.goto(lab.href)
  const button=page.locator('#settings')
  const dialog=page.locator('dialog')
  const sheet=dialog.locator('.sheet')
  const grip=page.locator('.grip')
  const menu=page.locator('.tool-frame:has(> #shortcuts)')
  const settle=async()=>page.evaluate(()=>new Promise<void>(resolve=>requestAnimationFrame(()=>requestAnimationFrame(()=>resolve()))))
  const closed=async()=>{
    await dialog.waitFor({state:'hidden'})
    assert.equal(await sheet.count(),0)
    assert.ok(await button.evaluate(n=>n===document.activeElement))
  }
  // Use real UI handlers. Pin samples inside native WAAPI tracks to make the
  // identity/position checks independent of the speed of the test machine.
  await button.click()
  await sheet.getByRole('slider',{name:'正文字号'}).fill('120')
  const opened=async()=>sheet.evaluate(async n=>Promise.all(n.getAnimations().map(a=>a.finished.then(()=>{}))))
  await opened()
  const original=await sheet.elementHandle()
  const transitions=await sheet.evaluate(node=>{
    const target=node as HTMLElement
    const close=target.querySelector<HTMLButtonElement>('.close')!
    const reopen=document.querySelector<HTMLButtonElement>('#settings')!
    close.click()
    const track=target.getAnimations()[0]!
    return [58,91,32,72].map((time,i)=>{
      track.currentTime=time
      const style=getComputedStyle(target)
      const before=[style.opacity,style.translate]
      if(i%2===0) reopen.click()
      else close.click()
      const current=target.getAnimations()
      return {same:current.length===1 && current[0]===track, continuous:track.currentTime===time &&
        before[0]===style.opacity && before[1]===style.translate, forward:track.playbackRate>0,
        inactive:target.inert,modal:target.closest('dialog')!.matches(':modal')}
    })
  })
  assert.deepEqual(transitions, [true,false,true,false].map(forward=>({
    same:true,continuous:true,forward,inactive:!forward,modal:true
  })))
  await closed()
  assert.equal(await original.evaluate(n=>n.getAnimations().length),0)

  // Leave a real exit in flight and request the same settings entry from the keyboard.
  await button.click()
  await sheet.getByRole('slider',{name:'正文字号'}).fill('120')
  await opened()
  const held=await sheet.evaluateHandle(node=>{
    node.querySelector<HTMLButtonElement>('.close')!.click()
    const animation=node.getAnimations()[0]!
    animation.pause()
    animation.currentTime=58
    return {node, animation, form:node.querySelector('input')}
  })
  assert.ok(await sheet.evaluate(n=>n instanceof HTMLElement && n.inert && n.closest('dialog')!.matches(':modal')))
  assert.equal(await dialog.evaluate(n=>n.getAnimations().length),0)
  assert.deepEqual(await sheet.evaluate(n=>{
    const style=getComputedStyle(n)
    return [style.opacity,style.backdropFilter]
  }),['1','blur(24px) saturate(1.28)'])
  await page.screenshot({path:resolve(dist,'motion-exit.png')})
  await page.keyboard.press('F2')
  await held.evaluate(async ({animation})=>{if (animation.playState!=='idle') await animation.finished})
  assert.ok(await held.evaluate(({node,form,animation})=>node.isConnected && node.querySelector('input')===form &&
    animation.playState==='idle' && node.getAnimations().length===0 && !node.hasAttribute('inert')))
  assert.equal(await sheet.getByRole('slider',{name:'正文字号'}).inputValue(),'100')
  const changeTab=()=>sheet.getByRole('button',{name:'界面外观'}).evaluate(async n=>{
    ;(n as HTMLButtonElement).click()
    // Wait for rendering and the selection observer in the same frame.
    await Promise.resolve()
    await Promise.resolve()
    const root=n.closest('.sheet')!
    const tracks=root.getAnimations({subtree:true})
    return {selected:n.matches('[aria-pressed=true]'),motion:tracks.map(t=>{
      const effect=t.effect as KeyframeEffect
      return {indicator:effect.target===n && effect.pseudoElement==='::after',duration:effect.getTiming().duration}
    })}
  })
  assert.deepEqual(await changeTab(),{selected:true,motion:[{indicator:true,duration:154}]})
  await sheet.evaluate(n=>Promise.all(n.getAnimations({subtree:true}).map(a=>a.finished.then(()=>{}))))
  assert.equal(await sheet.evaluate(n=>n.getAnimations({subtree:true}).length),0)
  await page.keyboard.press('Escape')
  await closed()

  const edge=await grip.evaluate(node=>{
    const key=node as HTMLButtonElement
    const panel=(key.getRootNode() as ShadowRoot).querySelector('.tool-frame:has(> nav#shortcuts)')!
    key.click()
    const track=panel.getAnimations()[0]!
    track.currentTime=44
    const position=getComputedStyle(panel).translate
    key.click()
    const backwards=track.playbackRate<0
    key.click()
    return {backwards,forward:track.playbackRate>0,same:panel.getAnimations()[0]===track,
      continuous:position===getComputedStyle(panel).translate && track.currentTime===44}
  })
  assert.deepEqual(edge,{backwards:true,forward:true,same:true,continuous:true})
  await menu.evaluate(async n=>Promise.all(n.getAnimations().map(a=>a.finished)))
  await grip.click()
  await menu.waitFor({state:'hidden'})
  assert.equal(await menu.evaluate(n=>n.getAnimations().length),0)

  // External cancellation and live accessibility changes must finish exactly once.
  await button.click()
  await opened()
  await sheet.evaluate(n=>{
    n.querySelector<HTMLButtonElement>('.close')!.click()
    n.getAnimations()[0]!.cancel()
  })
  await closed()
  await button.click()
  await opened()
  await sheet.evaluate(n=>{
    n.querySelector<HTMLButtonElement>('.close')!.click()
    const a=n.getAnimations()[0]!
    a.pause()
    a.currentTime=80
  })
  await page.emulateMedia({reducedMotion:'reduce'})
  await closed()
  await button.click()
  assert.equal(await sheet.evaluate(n=>n.getAnimations().length),0)
  assert.deepEqual(await changeTab(),{selected:true,motion:[]})
  await page.keyboard.press('Escape')
  await closed()
  await page.emulateMedia({reducedMotion:'no-preference'})

  // Replace a live owner while its old exit is still pending.
  await button.click()
  await opened()
  await sheet.evaluate(n=>{
    n.querySelector<HTMLButtonElement>('.close')!.click()
    const a=n.getAnimations()[0]!
    a.pause()
    a.currentTime=55
  })
  await page.evaluate('window.second=SoftWetNext.mountSettings(StoneFreeNext.createDialog, opener, store); opener.click(); dispose()')
  await settle()
  assert.equal(await page.locator('dialog[open]').count(),1)
  await page.keyboard.press('Escape')
  await closed()

  // Two independent consumers, including an attempt to animate the wrong layer.
  const isolation=await page.evaluate(async ()=>{
    const factory:typeof import('./host/dialog').createLayer=Reflect.get(window,'StoneFreeNext').createLayer
    const a=factory(document,''), b=factory(document,'')
    const motion={enterMs:120,exitMs:90,x:5}
    const completed:string[]=[]
    try {
      a.motion.to(a.slot,true,motion,()=>completed.push('a'))
      b.motion.to(b.slot,true,motion,()=>completed.push('b'))
      const first=a.slot.getAnimations()[0]!, second=b.slot.getAnimations()[0]!
      second.pause()
      second.currentTime=48
      a.motion.to(b.slot,false,motion,()=>completed.push('foreign'))
      a.dispose()
      await Promise.resolve()
      const isolated=first.playState==='idle' && second.currentTime===48 &&
        b.slot.getAnimations().length===1 && b.slot.getAnimations()[0]===second
      second.finish()
      await second.finished
      return {isolated, completed, remaining:b.slot.getAnimations().length}
    } finally {a.dispose();b.dispose()}
  })
  assert.deepEqual(isolation,{isolated:true,completed:['b'],remaining:0})

  await page.addInitScript(()=>Object.defineProperty(Element.prototype,'animate',{value:undefined}))
  await page.reload()
  await button.click()
  assert.equal(await sheet.evaluate(n=>n.getAnimations().length),0)
  await page.keyboard.press('Escape')
  await closed()
  await grip.click()
  await menu.waitFor()
  await grip.click()
  assert.ok(await menu.isHidden())
  assert.deepEqual(errors,[])
  await page.close()
  console.log('PASS motion: same track and nodes, four reversals, modal focus, draft discard, cancellation, reduce, rebinding, no WAAPI')
}
