import assert from 'node:assert/strict'
import type {Locator,Page} from 'playwright'

const labels={
  characteristics:/^(CHARACTERISTICS|属性|屬性)$/i,
  social:/^(SOCIAL|社交)$/i,
  journal:/^(JOURNAL|日志|日誌)$/i,
  feats:/^(FEATS|成就)$/i,
  saves:/^(SAVES|存档|存檔)$/i
}
type Kind=keyof typeof labels
const source=(p:Page,kind:Kind)=>p.locator('#story-caption :is(#overlayButtons,#startCaption)')
  .locator(':scope > button.link-internal.macro-button, :scope > .sidebarButtonSplit > button.link-internal.macro-button')
  .filter({hasText:labels[kind]})

// The live and neutral paths count the original elements. No profile values,
// journal entries or other source text are collected.
export async function exerciseOverlay(p:Page,kind:Kind,via:'tool'|'rail',inside?:()=>Promise<void>,
  dismiss:(close:Locator)=>Promise<void>=close=>close.click()){
  const journal=kind==='journal'
  const button=source(p,kind)
  const grip=p.locator('.grip')
  const origin=via==='tool'?grip:button
  const close=p.locator('#passages #customOverlayContainer .customOverlayClose')
  assert.equal(await button.count(),1,'Expected one native '+kind+' entry')
  const observed=await button.evaluateHandle(original=>{
    const events=new AbortController()
    const hits={open:0,close:0}
    document.addEventListener('click',e=>{
      if(e.target instanceof Element && original.contains(e.target))hits.open++
      if(e.target instanceof Element && e.target.closest('#customOverlayContainer .customOverlayClose'))hits.close++
    },{capture:true,signal:events.signal})
    return {events,hits,original}
  })
  try{
    if(via==='tool'){
      assert.ok(kind==='characteristics'||journal)
      await grip.press('Enter')
      await p.locator('#shortcuts').getByRole('button',{name:journal?'日志':'角色信息'}).press('Enter')
    }else await button.tap()
    await grip.waitFor({state:'hidden'})
    await close.waitFor()
    assert.deepEqual(await observed.evaluate(s=>s.hits),{open:1,close:0})
    await inside?.()
    await dismiss(close)
    await close.waitFor({state:'hidden'})
    await grip.waitFor()
    assert.equal(await p.locator('[data-swn-window]').count(),0)
    assert.deepEqual(await observed.evaluate(s=>s.hits),{open:1,close:1})
    assert.ok(await button.evaluate((el,s)=>s.original===el,observed))
    assert.ok(await origin.evaluate(el=>el.matches(':focus')),kind+' did not return focus to '+via)
  }finally{
    await observed.evaluate(s=>s.events.abort())
    await observed.dispose()
  }
}

// Home probes should remain useful even if the actual source has no
// dialog, a different key, or a wholly different scroll hierarchy.
function geometry(p:Page,kind:Kind){
  return p.evaluate(expected=>{
    const page=document.querySelector('#passages')
    const panel=page?.querySelector('#customOverlay')
    const shell=page?.querySelector('#customOverlayContainer')
    const close=shell?.querySelector('.customOverlayClose')
    const rect=close?.getBoundingClientRect()
    const tag=(el?:Element|null)=>el && /^(DIALOG|DIV|BUTTON|A|ARTICLE|SECTION|HEADER|H[1-6]|SPAN)$/.test(el.tagName)?el.tagName:'other'
    const area=panel?.lastElementChild
    const bounds=panel?.getBoundingClientRect()
    const key=panel?.getAttribute('data-overlay')
    const tabs=panel?.querySelector('#overlayTabs')
    return {
      width:innerWidth,shell:tag(shell),modal:!!shell?.matches(':modal'),
      direct:shell?.parentElement===page && panel?.parentElement===shell,
      key:expected==='feats' && shell?.tagName==='DIV'
        ? key===(document.querySelector('#passages > #passage-start')?'startFeats':'gameFeats')
        : key===expected,
      parts:panel?[...panel.children].slice(0,6).map(tag):[],close:tag(close),
      unique:page?.querySelectorAll('#customOverlayContainer').length===1 && shell?.querySelectorAll('.customOverlayClose').length===1,
      target:!!rect && rect.width>=44 && rect.height>=44 &&
        [3,rect.width/2,rect.width-3].every(x=>[3,rect.height/2,rect.height-3].every(y=>
          close?.contains(document.elementFromPoint(rect.x+x,rect.y+y)))),
      enhanced:page?.getAttribute('data-swn-window')===expected,
      overflow:!!bounds && (bounds.left<-.5 || bounds.right>innerWidth+.5 || bounds.top<-.5 ||
        bounds.bottom>innerHeight+.5 || [shell,panel,tabs,area].some(n=>n && n.scrollWidth>n.clientWidth+1)),
      internal:!!area && /^(auto|scroll)$/.test(getComputedStyle(area).overflowY),
      range:area?area.scrollHeight-area.clientHeight:0
    }
  },kind)
}

// A second real sidebar click changes the existing window in place. Scrolling
// the content must not move the title, the close target or the passage.
export async function switchTabbedOverlay(p:Page){
  const surface=p.locator('#passages')
  const close=p.locator('#customOverlayTitle > .customOverlayClose')
  const social=source(p,'social')
  await p.locator('.grip').click()
  await p.locator('#shortcuts').getByText('日志',{exact:true}).click()
  await close.waitFor()
  assert.equal(await surface.getAttribute('data-swn-window'),'journal')
  const original=await p.locator('#customOverlay').elementHandle()
  await social.click()
  assert.equal(await surface.getAttribute('data-swn-window'),'social')
  assert.ok(await original!.evaluate(n=>n.isConnected && n.getAttribute('data-overlay')==='social'))
  await original!.dispose()
  await p.setViewportSize({width:390,height:700})
  const area=p.locator('#customOverlayContent')
  await area.hover()
  const before=await close.boundingBox()
  const paper=await p.evaluate(()=>scrollY)
  await p.mouse.wheel(0,5000)
  await p.waitForFunction(()=>{
    const n=document.querySelector('#customOverlayContent')!
    return n.scrollTop>0 && n.scrollTop+n.clientHeight>=n.scrollHeight-1
  })
  assert.deepEqual(await close.boundingBox(),before)
  assert.equal(await p.evaluate(()=>scrollY),paper)
  await p.setViewportSize({width:1280,height:800})
  await close.click()
  await p.locator('.grip').waitFor()
  assert.equal(await surface.getAttribute('data-swn-window'),null)
  assert.ok(await social.evaluate(n=>n.matches(':focus')))
}

// The Loader banner is outside the passage. A panel can fit the viewport
// perfectly while the banner still intercepts the last row of options.
export async function checkTitleFooter(p:Page){
  await exerciseOverlay(p,'saves','rail',async()=>{
    const area=p.locator('#customOverlayContent')
    await area.locator('input[id^="radiobutton-savedetailsexportedfrequency-"]').first().waitFor({state:'attached'})
    const problems:string[]=[]
    for(const [width,height] of [[390,844],[320,480]] as const){
      await p.setViewportSize({width,height})
      await p.locator('#story').evaluate(async node=>{
        const slide=node.getAnimations().filter(a=>a instanceof CSSTransition && a.transitionProperty==='margin-left')
        await Promise.allSettled(slide.map(a=>a.finished))
      })
      const result=await area.evaluate(async container=>{
        const banner=document.getElementById('startBannerModLoaderGui')!
        const name=document.querySelector<HTMLInputElement>('#passage-start #settingsExit > #textbox-savename')!
        const hit=(n:Element)=>{
          const box=n.getBoundingClientRect()
          return n.contains(document.elementFromPoint(box.x+box.width/2,box.y+box.height/2))
        }
        container.scrollTop=container.scrollHeight
        await new Promise(ok=>requestAnimationFrame(()=>requestAnimationFrame(ok)))
        const options=container.querySelectorAll('input[id^="radiobutton-savedetailsexportedfrequency-"]')
        const field=name.getBoundingClientRect(),row=name.parentElement!.getBoundingClientRect()
        return {banner:hit(banner),options:options.length>0 && [...options].every(hit),
          nameFits:field.width>0 && field.left>=row.left-1 && field.right<=row.right+1}
      })
      for(const [what,ok] of Object.entries(result))if(!ok)problems.push(width+'px '+what)
    }
    assert.deepEqual(problems,[],'Title controls covered or too wide: '+problems.join(', '))
    await p.setViewportSize({width:1280,height:800})
  })
}

export async function surveyOverlays(p:Page,report:(note:string)=>void,
  kinds:readonly Kind[]=['journal','characteristics','social','feats']){
  const missing=new Set<Kind>()
  for(const kind of kinds){
    const entry=source(p,kind)
    const count=await entry.count()
    if(count!==1 || !await entry.isVisible() || !await entry.isEnabled() ||
       await entry.evaluate(n=>!!n.closest('[data-sf-owner],[data-sw-owner],[inert],[aria-hidden=true]'))){
      report(kind+' unavailable, matches='+count)
      missing.add(kind)
      continue
    }
    const via=kind==='characteristics'||kind==='journal'?'tool':'rail'
    try{
      await exerciseOverlay(p,kind,via,async()=>{
        // Wait for the native save form, without reading or using any slot.
        if(kind==='saves')await p.locator('#customOverlayContent input').first().waitFor({state:'attached'})
        for(const [width,height] of [[1280,800],[390,700],[320,480],[844,390],[1280,800]] as const){
          await p.setViewportSize({width,height})
          await p.evaluate(()=>new Promise<void>(ok=>requestAnimationFrame(()=>requestAnimationFrame(()=>ok()))))
          const facts=await geometry(p,kind)
          report(kind+' '+JSON.stringify(facts))
          if(!facts.key || !facts.unique || !facts.enhanced || !facts.internal || !facts.target || facts.overflow)missing.add(kind)
        }
      })
      report(kind+' via '+via+' opened once, closed once and returned focus')
    }catch(error){
      report(kind+' interrupted '+JSON.stringify(await geometry(p,kind)))
      throw error
    }
  }
  assert.equal(missing.size,0,'Unverified native windows: '+[...missing].join(', '))
}
