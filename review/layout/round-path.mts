import assert from 'node:assert/strict'
import type {Page} from 'playwright'

// The desk and the opt-in home run use the same controls and event counter.
// Do not record option text or infer success from a passage name staying put.
export async function exerciseRound(p:Page,resize=true){
  const active=p.locator('#passages > .passage:not(.passage-out)')
  const option=active.locator('#radiobutton-leftaction-2')
  const end=active.locator('#next a[data-passage="Possessed Fight"]')
  const locate=active.locator('[data-swn-round-summary] button')
  await option.waitFor({state:'attached'})
  await end.waitFor()
  const facts=await active.evaluate(page=>{
    const row=page.querySelector('#radiobutton-leftaction-2')
    const label=row?.closest('label')
    return {
      radio:row instanceof HTMLInputElement && row.type==='radio' && !!row.name,
      plainLabel:!!label && label.control===row && label.querySelectorAll('input,button,select,textarea,a').length===1,
      enabled:!!row?.matches(':enabled:not(:checked)'),
      recognized:!!label?.hasAttribute('data-swn-round-option') &&
        page.querySelectorAll('[data-swn-round-summary]').length===1 &&
        page.querySelectorAll('#next a[data-swn-round-next]').length===1
    }
  })
  assert.deepEqual(facts,{radio:true,plainLabel:true,enabled:true,recognized:true},
    'Inspect the native structure and initial state before proceeding: '+JSON.stringify(facts))
  const record=await active.evaluateHandle(page=>{
    const original=page.querySelector<HTMLInputElement>('#radiobutton-leftaction-2')!
    const next=page.querySelector('#next a[data-swn-round-next]')!
    const events=new AbortController()
    const hits={choose:0,change:0,commit:0}
    document.addEventListener('click',e=>{
      if(e.target===original)hits.choose++
      if(e.target instanceof Element && e.target.closest('#next a[data-passage="Possessed Fight"]'))hits.commit++
    },{capture:true,signal:events.signal})
    original.addEventListener('change',()=>hits.change++,{capture:true,signal:events.signal})
    return {original,next,hits,events}
  })
  const hits=()=>record.evaluate(r=>r.hits)
  try{
    await active.locator('label[data-swn-round-option]:has(#radiobutton-leftaction-2)').tap()
    assert.deepEqual(await hits(),{choose:1,change:1,commit:0})
    if(resize){
      await p.setViewportSize({width:390,height:700})
      await p.locator('#ui-bar.stowed[data-swn-overview=sheet]').waitFor()
    }
    await locate.evaluate(n=>n.scrollIntoView({block:'center',behavior:'instant'}))
    await locate.tap()
    assert.ok(await record.evaluate(r=>r.original.matches(':checked:focus') && r.next.isConnected))
    assert.deepEqual(await hits(),{choose:1,change:1,commit:0})
    await end.evaluate(n=>n.scrollIntoView({block:'center',behavior:'instant'}))
    await end.tap()
    await p.waitForFunction(r=>!r.next.isConnected && !r.original.isConnected,record)
    await end.waitFor()
    assert.deepEqual(await hits(),{choose:1,change:1,commit:1})
    assert.equal(await active.locator('[data-swn-round-summary]').count(),1)
    assert.equal(await active.locator('.error').count(),0)
  }finally{
    await record.evaluate(r=>r.events.abort())
    await record.dispose()
  }
}
