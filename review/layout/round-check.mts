import assert from 'node:assert/strict'
import type {Page} from 'playwright'
import {checkRoundChanges} from './round-edges.mts'
import {exerciseRound} from './round-path.mts'

const settle=(p:Page)=>p.evaluate(()=>new Promise<void>(ok=>requestAnimationFrame(()=>requestAnimationFrame(()=>ok()))))

async function settings(page:Page,font:number,controls:number,solid=false){
  const toggle=page.locator('#ui-bar-toggle')
  // A folded desktop bar has the native toggle without sheet ARIA.
  if(await page.locator('#ui-bar.stowed').count())await toggle.tap()
  await page.locator('#sw-next-settings').click()
  const dialog=page.getByRole('dialog',{name:'界面设置'})
  await dialog.getByRole('slider',{name:'正文字号'}).fill(String(font))
  await dialog.getByRole('slider',{name:'按钮大小'}).fill(String(controls))
  await dialog.getByText('界面外观',{exact:true}).click()
  await dialog.getByRole('switch',{name:'Acrylic 玻璃'}).setChecked(!solid)
  await dialog.getByText(solid?'松绿':'潮蓝',{exact:true}).click()
  const save=dialog.getByRole('button',{name:'保存',exact:true})
  if(await save.isEnabled())await save.click()
  else await page.keyboard.press('Escape')
  await dialog.waitFor({state:'hidden'})
  await settle(page)
  if(await page.locator('[data-swn-shade]').count()){
    await page.keyboard.press('Escape')
    await page.locator('[data-swn-shade]').waitFor({state:'detached'})
  }
}

// Rows can leave an open spot for the grip at the top of the page but
// occupy the entire height after scrolling. Include the native folded rail.
async function edgeCoverage(p:Page,full:boolean,font=100,controls=100){
  const sizes=full?[[320,480],[760,360],[844,390],[1280,800],[390,700]] as const:
    [[320,480],[760,360],[390,700]] as const
  let visible=0
  for(const [width,height] of sizes){
    await p.setViewportSize({width,height})
    if(full){
      await p.reload()
      await p.locator('[data-swn-round-option]').nth(1).tap()
    }
    await geometry(p,font,controls)
    const before=await p.locator('.view').first().boundingBox()
    for(const direction of ['Left','Right']){
      await p.locator('.grip').press('Arrow'+direction)
      const sample=await p.evaluate(async()=>{
        const rows=document.querySelectorAll('[data-swn-round-option],[data-swn-round-summary] button,[data-swn-round-next]')
        const dock=document.querySelector('#ui-bar[data-swn-overview=sheet]')
        let visible=0,blocked=0
        for(const top of [0,90,180,260,310,400,530,630,780]){
          window.scrollTo({top,behavior:'instant'})
          await new Promise<void>(ok=>requestAnimationFrame(()=>requestAnimationFrame(()=>ok())))
          for(const row of rows){
            const r=row.getBoundingClientRect()
            if(r.top<0 || r.bottom>(dock?.getBoundingClientRect().top??innerHeight))continue
            visible++
            for(const x of [r.left+6,r.left+r.width/2,r.right-6]){
              if(!row.contains(document.elementFromPoint(x,r.top+r.height/2)))blocked++
            }
          }
        }
        return {visible,blocked}
      })
      assert.ok(sample.visible>0)
      assert.equal(sample.blocked,0,width+' px '+direction+' grip')
      const aligned=await p.locator('.grip').evaluate((n,side)=>{
        const frame=(n.getRootNode() as ShadowRoot).host.getBoundingClientRect()
        const grip=n.getBoundingClientRect()
        return grip.width>=44 && Math.abs(side==='Left'?grip.left-frame.left:grip.right-frame.right)<1
      },direction)
      assert.ok(aligned,width+' px '+direction+' grip must reach its side of the fixed layer')
      visible+=sample.visible
      assert.equal((await p.locator('.view').first().boundingBox())!.width,before!.width)
    }
    if(width===320){
      // A stable scrollbar can inset the fixed layer even when clientWidth
      // still reports the full width. Compare rendered controls directly.
      const gutter=await p.addStyleTag({content:'html:root{scrollbar-gutter:stable}'})
      await settle(p)
      const grip=await p.locator('.grip').boundingBox()
      assert.ok(grip)
      const far=await p.locator('[data-swn-round-option],[data-swn-round-next],[data-swn-round-summary] button')
        .evaluateAll(rows=>Math.max(...rows.map(n=>n.getBoundingClientRect().right)))
      assert.ok(far<=grip.x,'stable gutter: controls end at '+far+', grip starts at '+grip.x)
      await gutter.evaluate(n=>n.parentNode!.removeChild(n))
    }
  }
  return visible
}

async function geometry(p:Page,font:number,controls:number){
  await settle(p)
  const errors=await p.evaluate(([font,controls])=>{
    const bad=[]
    const active=document.querySelector<HTMLElement>('#passage-lighthouse')!
    if(document.documentElement.scrollWidth>innerWidth || active.scrollWidth>active.clientWidth+1)bad.push('overflow')
    if(Math.abs(parseFloat(getComputedStyle(active).fontSize)-16*font/100)>.05)bad.push('reading size')
    const items=active.querySelectorAll<HTMLElement>('[data-swn-round-option],[data-swn-round-next],[data-swn-round-summary] button')
    if(items.length!==active.querySelectorAll('input[type=radio]').length+2)bad.push('lost controls')
    for(const el of items){
      const rect=el.getBoundingClientRect()
      if(rect.height<44 || rect.width<44 || rect.right>innerWidth+.5 || rect.left<0 || el.scrollWidth>el.clientWidth+1)bad.push(el.tagName+' bounds')
      if(Math.abs(parseFloat(getComputedStyle(el).fontSize)-16*controls/100)>.05)bad.push(el.tagName+' size')
    }
    return bad
  },[font,controls] as const)
  assert.deepEqual(errors,[],JSON.stringify(p.viewportSize()))
}

export async function checkRound(page:Page,shot:(name:string)=>Promise<unknown>){
  await page.setViewportSize({width:1280,height:800})
  await page.locator('#round-example').click()
  const region=page.locator('#passage-lighthouse')
  const options=region.locator('input[type=radio]')
  const next=region.locator('#next a')
  const labels=region.locator('fieldset label')
  const note=region.locator('[data-swn-round-summary]')
  const locate=note.getByRole('button',{name:'定位已选'})
  const count=()=>page.locator('#log').textContent()
  await settings(page,100,100)
  const source=await region.evaluateHandle(page=>{
    const original=[...page.querySelectorAll('label,input,#next,#next a')]
    const hits={radio:0,change:0,submit:0}
    page.addEventListener('click',e=>{
      if(e.target instanceof HTMLInputElement)hits.radio++
      if(e.target instanceof Element && e.target.closest('#next a'))hits.submit++
    },true)
    page.addEventListener('change',e=>{if(e.target instanceof HTMLInputElement)hits.change++},true)
    return {original,hits}
  })
  const hits=()=>source.evaluate(s=>s.hits)
  assert.equal(await options.count(),4)
  assert.equal(await next.count(),1)
  assert.ok(await options.nth(2).isDisabled())
  // Locator.tap waits for an enabled control. Send the physical tap to
  // the visible label instead of simulating a click in the page.
  const disabled=await region.locator('label').nth(2).boundingBox()
  assert.ok(disabled)
  await page.touchscreen.tap(disabled.x+48,disabled.y+disabled.height/2)
  assert.equal(await count(),'已交班 0 次')
  assert.deepEqual(await hits(),{radio:0,change:0,submit:0})
  assert.equal(await note.count(),1,'the recognized round has one read-only summary')
  await geometry(page,100,100)
  assert.ok(await locate.isDisabled())
  await region.locator('label').nth(1).tap()
  assert.match(await note.innerText(),/点亮北岬灯塔/)
  assert.ok(await options.nth(1).isChecked())
  await locate.click()
  assert.ok(await options.nth(1).evaluate(n=>n.matches(':focus')))
  assert.deepEqual(await hits(),{radio:1,change:1,submit:0})
  assert.ok(await source.evaluate(s=>s.original.every(el=>el.isConnected)))
  await shot('round-wide')
  await next.press('Enter')
  assert.equal(await count(),'已交班 1 次')
  assert.deepEqual(await hits(),{radio:1,change:1,submit:1})
  assert.ok(await source.evaluate(s=>s.original.every(el=>!el.isConnected)))
  assert.equal(await options.count(),3)
  assert.equal(await note.count(),1)
  assert.ok(await locate.isDisabled())
  assert.doesNotMatch(await note.innerText(),/点亮北岬灯塔/)
  // Keyboard navigation skips disabled choices. Refreshing the adapter
  // synchronously during a source event must not reissue that event.
  await options.first().focus()
  await page.keyboard.press('ArrowDown')
  assert.ok(await options.nth(1).isChecked())
  assert.match(await note.innerText(),/记录潮位/)
  await next.evaluate(el=>el.addEventListener('click',()=>{
    document.dispatchEvent(new Event(':passageend'))
    document.dispatchEvent(new Event(':passageend'))
  },{capture:true,once:true}))
  await next.tap()
  assert.equal(await count(),'已交班 2 次')
  assert.deepEqual(await hits(),{radio:2,change:2,submit:2})
  assert.ok(await locate.isDisabled())

  await settings(page,120,120)
  await labels.nth(1).click()
  const chosen=await options.nth(1).elementHandle()
  assert.ok(chosen)
  await page.setViewportSize({width:390,height:700})
  await geometry(page,120,120)
  assert.equal(await page.locator('[data-swn-shade]').count(),0)
  assert.ok(await chosen.evaluate(n=>n.matches(':focus:checked')))
  await page.evaluate(()=>window.scrollTo(0,0))
  await settle(page)
  assert.ok(await labels.last().evaluate(label=>{
    const r=label.getBoundingClientRect()
    return label.contains(document.elementFromPoint(r.right-5,r.y+r.height/2))
  }),'the grip must leave the long option reachable at its outside edge')
  assert.ok(await next.evaluate(n=>n.getBoundingClientRect().bottom<=document.querySelector('#ui-bar-toggle')!.getBoundingClientRect().top),
    'the short choice, summary and submission fit above the folded sheet')
  await shot('round-phone')
  await labels.last().tap()
  await locate.tap()
  assert.ok(await options.last().evaluate(n=>n.matches(':focus:checked')))
  assert.deepEqual(await hits(),{radio:4,change:4,submit:2})
  await page.emulateMedia({reducedMotion:'reduce'})
  await settings(page,150,140,true)
  for(const [width,height] of [[320,480],[760,360],[1024,768],[390,700]] as const){
    await page.setViewportSize({width,height})
    await geometry(page,150,140)
    assert.ok(await options.last().isChecked())
  }
  assert.equal(await options.last().evaluate(n=>getComputedStyle(n).accentColor),'rgb(141, 213, 189)')
  assert.equal(await page.locator('#ui-bar').evaluate(n=>getComputedStyle(n).backdropFilter),'none')
  assert.equal(await labels.nth(2).locator('small').evaluate(n=>getComputedStyle(n).color),'rgb(237, 192, 139)')
  await locate.tap()
  assert.ok(await options.last().evaluate(n=>{
    const rect=n.closest('label')!.getBoundingClientRect()
    const hit=document.elementFromPoint(rect.x+rect.width/2,rect.y+rect.height/2)
    return n.matches(':focus') && rect.top>=0 && rect.bottom<=document.querySelector('#ui-bar-toggle')!.getBoundingClientRect().top &&
      n.closest('label')!.contains(hit)
  }))
  await shot('round-large')
  await region.locator('summary').tap()
  await region.getByText('暂停所选').tap()
  assert.ok(await locate.isDisabled())
  assert.ok(await options.last().isDisabled())
  assert.equal(await next.getAttribute('aria-disabled'),'true')
  assert.match(await note.innerText(),/暂不可用/)
  await region.getByText('撤走所选').tap()
  assert.ok(await locate.isDisabled())
  assert.doesNotMatch(await note.innerText(),/东岸/)
  await region.getByText('恢复本轮').tap()
  assert.deepEqual(await hits(),{radio:4,change:4,submit:2})
  assert.ok(await chosen.evaluate(n=>!n.isConnected))
  await chosen.dispose()
  await page.emulateMedia({reducedMotion:'no-preference'})
  await page.setViewportSize({width:1280,height:800})
  await settings(page,120,100)
  await exerciseRound(page)
  assert.equal(await count(),'已交班 3 次')
  const stress=process.argv.includes('--round-stress')
  if(stress){
    const start=await hits()
    for(let i=0;i<24;i++){
      await labels.nth(i%2).tap()
      await locate.tap()
      assert.ok(await options.nth(i%2).evaluate(n=>n.matches(':checked:focus')))
      if(i%2)await next.tap()
      else await next.press('Enter')
      assert.equal(await note.count(),1)
      assert.equal(await page.locator('[data-swn-round-insets]').count(),1)
      assert.ok(await locate.isDisabled())
      assert.equal(await region.locator('input:checked').count(),0)
      assert.deepEqual(await hits(),{radio:start.radio+i+1,change:start.change+i+1,submit:start.submit+i+1})
    }
    assert.equal(await count(),'已交班 27 次')
  }
  await source.dispose()
  await settings(page,100,100)
  const regular=await edgeCoverage(page,stress)
  if(stress){
    await settings(page,150,140,true)
    const large=await edgeCoverage(page,true,150,140)
    console.log('PASS round stress: 24 more turns, 20 layouts, visible control samples',regular,large,'hits',3*(regular+large))
    await settings(page,100,100)
  }
  await checkRoundChanges(page)
}
