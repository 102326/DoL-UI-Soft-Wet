import assert from 'node:assert/strict'
import type {Locator,Page} from 'playwright'
import {swipeTabs} from './input-check.mts'
import {checkInstalledMods} from './modhub-list.mts'

const labels={
  characteristics:/^(CHARACTERISTICS|属性|屬性)$/i,
  social:/^(SOCIAL|社交)$/i,
  journal:/^(JOURNAL|日志|日誌)$/i,
  feats:/^(FEATS|成就)$/i,
  options:/^选项$/,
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

// No writes to MapleBirch settings. Exercise its own disclosure, not
// the neighbouring mods' actions or a copy of the settings tree.
export async function checkMapleBirch(p:Page){
  await exerciseOverlay(p,'options','rail',async()=>{
    const panel=p.locator('#passages[data-swn-window=options] #customOverlay[data-overlay=options]')
    const tab=panel.locator('#overlayTabs > button[data-translation-key="mods settings"]')
    await tab.click()
    const group=panel.locator('#customOverlayContent > details').filter({has:p.locator('#checkbox-optionsmaplebirchpetlocked')})
    const summary=group.locator(':scope > summary')
    const select=group.locator('select#lanListbox-optionsmaplebirchcharactercharartselect')
    const original=await select.evaluateHandle(n=>n)
    await p.setViewportSize({width:320,height:700})
    try{
      assert.equal(await summary.textContent(),'秋枫白桦框架')
      assert.ok(await select.isVisible())
      await summary.tap()
      await select.waitFor({state:'hidden'})
      await summary.press('Enter')
      await select.waitFor()
      assert.ok(await select.evaluate((n,before)=>n===before && n instanceof HTMLSelectElement && n.options.length>0,original))
      assert.ok(await panel.evaluate(n=>{
        const body=n.querySelector('#customOverlayContent')!
        const tab=n.querySelector('#overlayTabs > .tab-selected')!
        const close=n.querySelector('.customOverlayClose')!.getBoundingClientRect()
        return body.scrollWidth<=body.clientWidth+1 && tab.getBoundingClientRect().height>=44 &&
          close.width>=44 && close.height>=44 && close.right<=innerWidth
      }))
    }finally{await original.dispose()}
  },button=>button.tap())
  await p.setViewportSize({width:1280,height:800})
}

export async function finishModHub(p:Page,entry:Locator){
  await p.locator('#customOverlay[data-overlay=modloader]').waitFor({state:'hidden'})
  const prompt=p.locator('#modHubConfirmOverlay')
  if(await prompt.count()){
    const controls=prompt.locator('.modhub-modal-dialog[data-swn-reload] button')
    await controls.first().waitFor()
    assert.equal(await controls.count(),3)
    assert.ok(await controls.evaluateAll(items=>items.every(n=>{
      const r=n.getBoundingClientRect()
      return r.width>=44 && r.height>=44 && n.contains(document.elementFromPoint(r.x+r.width/2,r.y+r.height/2))
    })),'Reload question buttons must be reachable')
    await prompt.getByRole('button',{name:'稍后重载',exact:true}).click()
    await prompt.waitFor({state:'detached'})
  }
  assert.ok(await entry.evaluate(n=>n.matches(':focus')))
  assert.equal(await p.locator('[data-swn-window]').count(),0)
}

// In a live passage the drawer can fold behind ModHub even if no tab
// fires. A reverse swipe can reopen it with the focused button offscreen.
export async function checkModHubSwipe(p:Page){
  await p.setViewportSize({width:320,height:480})
  const rail=p.locator('#ui-bar[data-swn-overview=sheet]')
  await rail.waitFor()
  if(await rail.evaluate(n=>n.classList.contains('stowed')))await p.locator('#ui-bar-toggle').tap()
  const entry=rail.locator('#overlayButtons span.modhub-sidebar-entry > button')
  const hit=()=>entry.evaluate(n=>{
    const r=n.getBoundingClientRect()
    return n.contains(document.elementFromPoint(r.x+r.width/2,r.y+r.height/2))
  })
  await entry.tap()
  const panel=p.locator('#passages[data-swc-hub=modloader] #customOverlay')
  await panel.locator('#modHubManagerControls').waitFor()
  const tabs=panel.locator('#overlayTabs')
  const trace=await tabs.evaluateHandle(node=>{
    const rail=document.querySelector('#ui-bar')!
    const state={folded:rail.classList.contains('stowed'),clicks:0}
    const watch=new MutationObserver(records=>{
      if(rail.classList.contains('stowed') || records.some(r=>r.oldValue?.split(/\s+/).includes('stowed')))state.folded=true
    })
    watch.observe(rail,{attributes:true,attributeFilter:['class'],attributeOldValue:true})
    const clicked=()=>state.clicks++
    node.addEventListener('click',clicked,true)
    return {state,stop:()=>{watch.disconnect();node.removeEventListener('click',clicked,true)}}
  })
  try{
    for(const dir of ['left','right','left'] as const){
      await swipeTabs(tabs,dir)
      assert.deepEqual(await trace.evaluate(t=>t.state),{folded:false,clicks:0},'Tab swipe changed the drawer or fired a click')
    }
    // Hit the exposed part of Help without letting a locator scroll it.
    const help=tabs.locator('button').filter({hasText:'帮助中心'})
    const point=await help.evaluate(n=>{
      const tab=n.getBoundingClientRect(),strip=n.parentElement!.getBoundingClientRect()
      const l=Math.max(tab.left,strip.left),r=Math.min(tab.right,strip.right)
      const x=(l+r)/2,y=tab.top+tab.height/2
        return r-l>=44 && tab.height>=44 && n.contains(document.elementFromPoint(x,y))?{x,y}:null
    })
    if(!point){
      const geometry=await help.evaluate(n=>{
        const bar=n.parentElement!,b=n.getBoundingClientRect(),r=bar.getBoundingClientRect()
        return {offset:bar.scrollLeft,limit:bar.scrollWidth-bar.clientWidth,
          visible:Math.min(b.right,r.right)-Math.max(b.left,r.left),height:b.height}
      })
      assert.fail('Help must be reachable after a left swipe '+JSON.stringify(geometry))
    }
    await p.touchscreen.tap(point.x,point.y)
    await panel.locator('#modHubHelpContainer').waitFor()
    assert.deepEqual(await trace.evaluate(t=>t.state),{folded:false,clicks:1})
  }finally{
    await trace.evaluate(t=>t.stop())
    await trace.dispose()
  }
  await panel.locator('button.customOverlayClose').tap()
  await finishModHub(p,entry)
  assert.ok(await hit(),'The focused ModHub entry is offscreen')
  await entry.tap()
  const management=await checkInstalledMods(panel)
  await panel.locator('button.customOverlayClose').tap()
  await finishModHub(p,entry)
  assert.ok(await hit(),'The manager did not return to a visible entry')
  await p.setViewportSize({width:1280,height:800})
  return management
}

// Only the official ModHub package in the opt-in Thalia session. Do not
// enter the market, install updates, or replace the native reload decision.
export async function checkModHub(p:Page,visit:'first'|'reloaded'='first'){
  const entry=p.locator('#story-caption span.modhub-sidebar-entry > button')
  const shell=p.locator('#passages[data-swc-hub=modloader] #customOverlay[data-overlay=modloader]')
  const close=shell.locator('button.customOverlayClose')
  // Return to the title with the saved palette and glass setting. Do
  // not apply them again before checking the newly created controls.
  for(const width of visit==='first'?[390,320]:[320]){
    if(width===320 && visit==='first'){
      await p.locator('#sw-next-settings').click()
      const panel=p.locator('dialog[open]')
      await panel.getByRole('slider',{name:'正文字号'}).fill('120')
      await panel.getByText('界面外观',{exact:true}).click()
      await panel.getByRole('radio',{name:'墨线',exact:true}).press('ArrowRight')
      await panel.getByRole('switch',{name:'Acrylic 玻璃'}).uncheck()
      await panel.locator('.save').click()
      await panel.waitFor({state:'hidden'})
      await p.locator('#passages button').filter({hasText:/开始游戏[！!]$/}).click()
      await p.locator('#passage-start2').waitFor()
      await p.locator('#overlayButtons .modhub-sidebar-entry > button').waitFor()
    }
    // A narrow reload can leave the rail closed even after widening the viewport.
    if(await p.locator('#ui-bar.stowed').count()){
      await p.locator('#ui-bar-toggle').tap()
      await p.locator('#ui-bar:not(.stowed)').waitFor()
    }
    await entry.click()
    await shell.locator('#modHubManagerControls').waitFor()
    if(width===390 && visit==='first'){
      const states=await shell.evaluate(async panel=>{
        const root=document.getElementById('passages')!
        const id='SoftWetCompat-ModHub'
        const version=Reflect.get(window,'modUtils').getMod(id).version
        const inspect=Reflect.get(window,Symbol.for('soft-wet.compat.'+id))[Symbol.for('soft-wet.compat.inspect.v1')]
        const sample=async()=>{
          await new Promise<void>(done=>requestAnimationFrame(()=>done()))
          return [inspect(version,root),root.hasAttribute('data-swc-hub')]
        }
        const results=[await sample()]
        const prior=panel.getAttribute('data-sf-owner')
        if(prior!==null)throw Error('unexpected panel owner')
        try{
          panel.setAttribute('data-sf-owner','fixture')
          results.push(await sample())
        }finally{panel.removeAttribute('data-sf-owner')}
        results.push(await sample())
        return results
      })
      assert.deepEqual(states,[['active',true],['yielded',false],['active',true]])
      console.log('PASS live adapter: active, peer ownership withdrawal, restored')
    }
    await p.setViewportSize({width,height:700})
    await shell.locator('#modHubModManageContainer .modhub-list').waitFor()
    const tabs=shell.locator('#overlayTabs')
    assert.equal(await tabs.locator('button.modhub-core-tab').count(),5)
    for(const [label,target] of [['模组管理','#modHubModManageContainer'],['帮助中心','#modHubHelpContainer'],['模组说明','#modHubReadmeContainer']] as const){
      if(label!=='模组管理')await tabs.locator('button').filter({hasText:label}).click()
      await shell.locator(target).waitFor()
      const box=await shell.evaluate(node=>{
        const area=node.querySelector('#customOverlayContent')!
        const bar=node.querySelector('#overlayTabs')!
        const close=node.querySelector('button.customOverlayClose')!
        const rect=close.getBoundingClientRect(),panel=node.getBoundingClientRect()
        return {left:panel.left,right:panel.right,spill:area.scrollWidth-area.clientWidth,
          tabs:bar.scrollWidth>bar.clientWidth && bar.getBoundingClientRect().right<=rect.left,
          close:rect.width>=44 && rect.height>=44 && close.contains(document.elementFromPoint(rect.x+22,rect.y+22)),
          bg:getComputedStyle(node).backgroundColor,blur:getComputedStyle(node).backdropFilter}
      })
      console.log(width,label,box)
      assert.ok(box.left>=6 && Math.abs(box.left-(width-box.right))<=1 && box.spill<=1 && box.tabs && box.close)
      if(width===320)assert.deepEqual([box.bg,box.blur],['rgb(24, 43, 40)','none'])
      else assert.notEqual(box.blur,'none')
    }
    await close.click()
    await finishModHub(p,entry)
    await p.setViewportSize({width:1280,height:800})
  }
}
