import assert from 'node:assert/strict'
import type {Page} from 'playwright'

const labels={
  characteristics:/^(CHARACTERISTICS|属性|屬性)$/i,
  social:/^(SOCIAL|社交)$/i,
  journal:/^(JOURNAL|日志|日誌)$/i,
  feats:/^(FEATS|成就)$/i
}
type Kind=keyof typeof labels
const source=(p:Page,kind:Kind)=>p.locator('#overlayButtons > button.link-internal.macro-button, #overlayButtons > .sidebarButtonSplit > button.link-internal.macro-button').filter({hasText:labels[kind]})

// The live and neutral paths count the original elements. No profile values,
// journal entries or other source text are collected.
export async function exerciseOverlay(p:Page,kind:Kind,via:'tool'|'rail',inside?:()=>Promise<void>){
  const journal=kind==='journal'
  const button=source(p,kind)
  const grip=p.locator('.grip')
  const origin=via==='tool'?grip:button
  const close=p.locator('#passages .customOverlayClose')
  assert.equal(await button.count(),1,'Expected one native '+kind+' entry')
  const observed=await button.evaluateHandle(original=>{
    const events=new AbortController()
    const hits={open:0,close:0}
    document.addEventListener('click',e=>{
      if(e.target instanceof Element && original.contains(e.target))hits.open++
      if(e.target instanceof Element && e.target.closest('.customOverlayClose'))hits.close++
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
    await close.click()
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
    const close=page?.querySelector('.customOverlayClose')
    const rect=close?.getBoundingClientRect()
    const tag=(el?:Element|null)=>el && /^(DIALOG|DIV|BUTTON|A|ARTICLE|SECTION|HEADER|H[1-6]|SPAN)$/.test(el.tagName)?el.tagName:'other'
    const area=panel?.lastElementChild
    return {
      width:innerWidth,shell:tag(shell),modal:!!shell?.matches(':modal'),
      direct:shell?.parentElement===page && panel?.parentElement===shell,
      key:panel?.getAttribute('data-overlay')===expected,
      parts:panel?[...panel.children].slice(0,6).map(tag):[],close:tag(close),
      unique:page?.querySelectorAll('.customOverlayClose').length===1,
      target:!!rect && rect.width>=44 && rect.height>=44 &&
        !!close?.contains(document.elementFromPoint(rect.x+rect.width/2,rect.y+rect.height/2)),
      enhanced:page?.getAttribute('data-swn-window')===expected,
      overflow:!!shell && shell.scrollWidth>shell.clientWidth+1,
      internal:!!area && /^(auto|scroll)$/.test(getComputedStyle(area).overflowY),
      range:area?area.scrollHeight-area.clientHeight:0
    }
  },kind)
}

export async function surveyOverlays(p:Page,report:(note:string)=>void){
  const missing=new Set<Kind>()
  for(const kind of ['journal','characteristics','social','feats'] as const){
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
        for(const width of [1280,390,1280]){
          await p.setViewportSize({width,height:width===390?700:800})
          await p.evaluate(()=>new Promise<void>(ok=>requestAnimationFrame(()=>requestAnimationFrame(()=>ok()))))
          const facts=await geometry(p,kind)
          report(kind+' '+JSON.stringify(facts))
          if(!facts.enhanced || !facts.internal || !facts.target || facts.overflow)missing.add(kind)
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
