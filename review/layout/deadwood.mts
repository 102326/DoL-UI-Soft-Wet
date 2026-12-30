import type {Page,Locator} from 'playwright'
import assert from 'node:assert/strict'
import {bedroom} from './native-clothes.mts'
import {heldItem} from './handheld.mts'
import {moduleState} from './maple.mts'

type Check=(message:string)=>void
const desktop={width:1280,height:820}
const mobile={width:320,height:700}
const panel='#customOverlayContainer:not(.hidden) > #customOverlay:not(.hidden)'
const current='.passage:not(.passage-out) > #passage-content'

async function focus(target:Locator){
  await target.page().waitForFunction(n=>document.activeElement===n,await target.elementHandle())
}

async function fits(target:Locator){
  const spill=await target.evaluateAll(ns=>ns.filter(n=>n.clientWidth && n.scrollWidth>n.clientWidth+1)
    .map(n=>[n.id||n.className||n.localName,n.scrollWidth-n.clientWidth]).slice(0,8))
  assert.deepEqual(spill,[])
}

async function hit(control:Locator,next:boolean){
  if(next){
    await control.scrollIntoViewIfNeeded()
    const r=await control.evaluate(n=>{
      const b=n.getBoundingClientRect()
      return {name:n.id||n.className||n.nodeName,width:b.width,height:b.height}
    })
    assert.ok(r.width>=44&&r.height>=44,JSON.stringify(r))
  }
  await control.tap()
}

// With and without Next, test the same naturally earned alert. Its close
// control can overlap the upper right of a newly opened native window.
async function achievement(page:Page,next:boolean,check:Check){
  const notice=page.locator('#passages > .feat.feat-overlay:visible > .closeFeat')
  if(!await notice.count()){
    check('No new achievement notification on this visit')
    return false
  }
  assert.equal(await notice.count(),1)
  for(const width of [1280,320,390,1280]){
    await page.setViewportSize({width,height:width===1280?820:700})
    await page.waitForFunction(({panel,next})=>{
      const close=document.querySelector(panel+' .customOverlayClose')!
      const r=close.getBoundingClientRect()
      const target=document.elementFromPoint(r.x+r.width/2,r.y+r.height/2)
      return next?close.contains(target):target?.matches('.feat-overlay > .closeFeat')
    },{panel,next})
  }
  await notice.tap()
  await notice.waitFor({state:'hidden'})
  await page.waitForFunction(panel=>{
    const n=document.querySelector(panel+' .customOverlayClose')!
    const b=n.getBoundingClientRect()
    return b.y<50 && n.contains(document.elementFromPoint(b.x+b.width/2,b.y+b.height/2))
  },panel)
  check(next?'1280, 320, 390: both close controls reachable and original window inset restored':
    'Without the adapter, the achievement notice blocks the original close button at all three widths')
  return true
}

async function facts(page:Page){
  return page.evaluate(()=>{
    const w=Reflect.get(window,'SugarCube').State,v=w.variables
    const equipment=Reflect.get(window,'maplebirch').services.modules.get('Equipment')
    const {applied_day,ready_day,issued}=v.Transport.school.provisional
    return {name:w.passage,money:v.money,phone:equipment.phone.owned,ready:equipment.phone.ready,
      option:v.options.maplebirch.modhint,applied_day,ready_day,issued}
  })
}

async function arrival(page:Page,name:string){
  await page.evaluate(place=>Reflect.get(window,'SugarCube').Engine.play(place),name)
  await page.locator('#passages > .passage:not(.passage-out)[data-passage="'+name+'"]').waitFor()
  await page.locator('#passages > .passage-out').waitFor({state:'detached'})
}

export async function checkDeadwood(page:Page,next:boolean,check:Check){
  const root=page.locator(panel),area=root.locator('#customOverlayContent')
  const toggle=page.locator('#ui-bar-toggle')
  const icon=page.locator('#mobileStats > input.DeadwoodRebloomsHintMobile')
  const entry=(name:string)=>page.locator('#overlayButtons button').filter({hasText:new RegExp('^'+name+'$')})
  const tabs=root.locator('#overlayTabs')
  const desktopGuide=entry('枯木逢春')
  const rail=async(show:boolean)=>{
    if(!!await page.locator('#ui-bar.stowed').count()===show)await toggle.tap()
    await page.waitForFunction(show=>{
      const n=document.querySelector('#ui-bar')!
      return n.classList.contains('stowed')!==show && !n.getAnimations().some(a=>a instanceof CSSTransition)
    },show)
  }
  const show=async(name:string,kind:string)=>{
    await rail(true)
    await entry(name).tap()
    await root.waitFor()
    if(next)await page.locator('#passages[data-swc-deadwood='+kind+']').waitFor()
  }
  const close=async(back:Locator)=>{
    await hit(root.locator('.customOverlayClose'),next)
    await root.waitFor({state:'hidden'})
    if(next)await focus(back)
    assert.equal(await page.locator('[data-swn-window],[data-swc-deadwood]').count(),0)
  }
  const prefer=async(value:'desktop'|'mobile'|'disable')=>{
    await show('选项','options')
    await tabs.locator('[data-translation-key="mods settings"]').tap()
    const hint=area.locator('#lanListbox-optionsmaplebirchmodhint')
    const title=area.locator('details:has(#lanListbox-optionsmaplebirchmodhint) > summary')
    if(!await hint.isVisible())await hit(title,next)
    if(next)assert.ok((await hint.boundingBox())!.height>=44)
    await hint.selectOption({label:{desktop:'桌面端',mobile:'移动端',disable:'禁用'}[value]})
    await root.locator('.customOverlayClose').tap()
    await root.waitFor({state:'hidden'})
    await page.locator('#passages > .passage-out').waitFor({state:'detached'})
    assert.equal((await facts(page)).option,value)
    assert.equal(await icon.count(),Number(value==='mobile'))
    assert.equal(await desktopGuide.count(),Number(value==='desktop'))
  }
  await moduleState(page,true)
  await bedroom(page)
  await heldItem(page,next)
  check('Equipment: two swaps, both frames match the original, 324/332 and 332/332 pixels visible, one copy after removal')
  await arrival(page,'Bedroom')
  assert.equal((await facts(page)).option,'disabled')
  await prefer('desktop')
  // Disposable in-game prerequisites for opening hours, the fictional
  // document check at the driving school, and two purchases. Do not seed
  // a phone, licence, calendar reminder or the balance after either action.
  await page.evaluate(()=>{
    const v=Reflect.get(window,'SugarCube').State.variables,t=Reflect.get(window,'Time')
    if(t.days!==0 || t.weekDay!==1)throw Error('Unexpected start day')
    v.money=120000
    v.id=1
    t.pass(((24+10-t.hour)*60-t.minute)*60)
    if(t.days!==1 || t.weekDay!==2 || t.hour!==10)throw Error('Expected Monday at 10 am')
  })
  await arrival(page,'Shopping Centre Top')
  await show('枯木逢春','guide')
  const notified=await achievement(page,next,check)
  await area.locator('#modhint-content').waitFor()
  await close(desktopGuide)
  await rail(false)
  const link=(name:string)=>page.locator(current+' a[data-passage="'+name+'"]')
  async function command(control:Locator,kind:string){
    await control.waitFor()
    if(!next){
      assert.equal(await control.getAttribute('data-swc-dw-row'),null)
      return
    }
    await control.scrollIntoViewIfNeeded()
    assert.equal(await control.getAttribute('data-swc-dw-row'),kind)
    const row=await control.evaluate(a=>{
      const r=a.getBoundingClientRect(),hit=document.elementFromPoint(r.x+r.width/2,r.y+r.height/2)
      return {size:r.width>=44&&r.height>=44,inside:r.x>=0&&r.right<=innerWidth+1,hit:a.contains(hit)}
    })
    assert.deepEqual(row,{size:true,inside:true,hit:true})
  }
  const shop=link('Deadwood Reblooms Phone Shop')
  await command(shop,'single')
  await shop.click()
  const buy=page.locator(current+' a').filter({hasText:'买部手机'})
  await buy.waitFor()
  const initial=await facts(page)
  assert.equal(initial.money,120000)
  assert.equal(initial.phone,false)
  assert.equal(initial.name,'Deadwood Reblooms Phone Shop')
  if(next)await page.setViewportSize(mobile)
  await command(buy,'purchase')
  await command(link('Shopping Centre Top'),'single')
  if(next){
    const price=page.locator(current+' [data-swc-dw-row=price]')
    assert.equal(await price.count(),1)
    const a=await buy.boundingBox(),b=await price.boundingBox()
    assert.ok(a&&b&&a.x+a.width<=b.x+1&&b.x+b.width<=mobile.width+1&&
      b.y+b.height/2>=a.y&&b.y+b.height/2<=a.y+a.height,'Price outside the row or inside the purchase target')
  }
  const clicks=await buy.evaluateHandle(node=>{
    const state={hits:0}
    node.addEventListener('click',()=>state.hits++,{capture:true})
    return state
  })
  await buy.click()
  // The shop also has a return link while the original goto is queued.
  await page.locator('#passages > .passage:not(.passage-out)[data-passage="Deadwood Reblooms Phone Bought"]').waitFor()
  await link('Shopping Centre Top').waitFor()
  assert.equal(await clicks.evaluate(state=>state.hits),1)
  await clicks.dispose()
  await command(link('Shopping Centre Top'),'single')
  check('Phone shop entry, purchase and both return links: '+(next?'command rows, separate price, one click':'native fallback, one click'))
  assert.deepEqual(await facts(page),{...initial,name:'Deadwood Reblooms Phone Bought',money:20000,phone:true,ready:true})
  await link('Shopping Centre Top').click()
  await link('Deadwood Reblooms Phone Shop').waitFor()
  await page.setViewportSize(mobile)
  await arrival(page,'Deadwood Reblooms Transport School')
  await rail(false)
  const apply=page.locator('#deadwood-reblooms-transport-school a').filter({hasText:'申领临时驾照'})
  const school=page.locator('#deadwood-reblooms-transport-school')
  await command(apply,'single')
  if(next){
    await page.waitForFunction(sel=>Math.abs(parseFloat(getComputedStyle(document.querySelector(sel)!).fontSize)-19.2)<.01,current)
    await fits(school)
    const links=await school.locator('a').evaluateAll(ns=>ns.map(n=>n.textContent!.trim().replace(/^\(\d+\)\s*/,'')))
    assert.deepEqual(links.slice(0,2),['摩托车课程','汽车课程'])
  }
  await hit(apply,next)
  await apply.waitFor({state:'detached'})
  const applied=await facts(page)
  assert.deepEqual(applied,{...initial,name:'Deadwood Reblooms Transport School',money:15700,
    phone:true,ready:true,applied_day:1,ready_day:2})
  check('Phone shop and driving school: original links 1200 → 200 → 157, ready for collection tomorrow')
  await prefer('mobile')
  await show('日志','journal')
  const task=area.locator('.deadwood-reblooms-journal-group').filter({hasText:'临时驾照'})
  await task.scrollIntoViewIfNeeded()
  assert.equal(await task.count(),1)
  assert.match(await task.textContent()??'',/临时驾照可于\s*9月6日\s*起到前台领取/)
  if(next)await fits(task)
  await close(entry('日志'))
  // The guide inherits the last data-overlay value ("journal" here).
  await rail(false)
  await hit(icon,next)
  const guide=area.locator('#modhint-content')
  await guide.waitFor()
  assert.equal(await root.getAttribute('data-overlay'),'journal')
  if(next){
    assert.equal(await page.locator('#passages').getAttribute('data-swc-deadwood'),'guide')
    await fits(area.locator('#deadwood-reblooms-guide-search,#modhint-content,section'))
    await fits(area)
    assert.equal(await guide.locator('nav a').count(),23)
    assert.equal(await guide.locator('a').count(),61)
    const nav=guide.locator('nav a[href="#deadwood-reblooms-guide-DeadwoodReblooms"]')
    assert.ok((await nav.boundingBox())!.height>=44)
  }else{
    assert.ok(await area.evaluate(n=>n.scrollWidth>n.clientWidth))
  }
  const bar=area.locator('#deadwood-reblooms-guide-search')
  const query=bar.locator('input[type=text]')
  await query.fill('手机')
  await hit(bar.locator('button').filter({hasText:'搜索'}),next)
  const results=guide.locator('.searchResult')
  await results.first().waitFor()
  assert.equal(await results.first().textContent(),'手机')
  await page.waitForFunction(()=>{
    const content=document.querySelector('#customOverlayContent')!
    const b=content.getBoundingClientRect()
    return content.scrollTop>0 && [...content.querySelectorAll('.searchResult')].some(n=>{
      const r=n.getBoundingClientRect()
      return r.top>=b.top && r.bottom<=b.bottom
    })
  })
  await hit(bar.locator('button').filter({hasText:'清除'}),next)
  await results.first().waitFor({state:'detached'})
  // This upstream command clears highlights but retains the search term.
  assert.equal(await query.inputValue(),'手机')
  await query.fill('')
  await hit(tabs.locator('[data-translation-key="mods contents"]'),next)
  const playback=area.locator('details.deadwood-reblooms-playback')
  await playback.waitFor()
  await hit(playback.locator('summary'),next)
  await playback.locator('.deadwood-reblooms-playback-track').first().waitFor()
  if(next)await fits(playback.locator('.deadwood-reblooms-playback-left,.deadwood-reblooms-playback-track'))
  await hit(tabs.locator('[data-translation-key="mods introduction"]'),next)
  await guide.waitFor()
  if(next)await fits(area)
  await close(icon)
  check('Journal deadline, mobile guide after journal, native matching, clear, playback list and return')
  await show('统计','statistics')
  await hit(tabs.locator('[data-translation-key="mods statistics"]'),next)
  const stats=area.locator('#deadwood-reblooms-statistics')
  const row=stats.locator('.foldout').filter({hasText:'随身物品与手机'})
  const text=row.locator('.foldoutBody')
  await hit(row.locator('.foldoutHeader'),next)
  await text.waitFor()
  assert.match((await text.textContent())!.replace(/\s/g,''),/手机：已持有/)
  if(next)await fits(stats)
  await hit(row.locator('.foldoutHeader'),next)
  await text.waitFor({state:'hidden'})
  await close(entry('统计'))
  await show('作弊','cheats')
  await hit(tabs.locator('[data-translation-key="mods cheats"]'),next)
  const cheats=area.locator('#deadwood-reblooms-mod-cheats')
  const phone=cheats.locator('#deadwood-reblooms-phone-cheats a').filter({hasText:'领取一部可送人的手机'})
  await phone.scrollIntoViewIfNeeded()
  assert.equal(await phone.count(),1)
  await phone.tap({trial:true})
  if(next){
    await fits(cheats)
    assert.ok((await phone.boundingBox())!.height>=44)
  }
  await close(entry('作弊'))
  // The initial variable is "disabled" but the original option writes
  // "disable". Check the real value and disappearance of both entries.
  await prefer('disable')
  assert.deepEqual(await facts(page),{...applied,option:'disable'})
  assert.equal(await page.locator('.passage:not(.passage-out) .error').count(),0)
  check('Phone recorded in statistics, original cheat target reachable without activation, hint setting restored')
  return notified
}
