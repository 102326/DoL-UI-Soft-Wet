import assert from 'node:assert/strict'
import type {Page} from 'playwright'
import {settle} from './desk-settings.mts'
import {checkTone} from './tone.mts'
import {wholeTabs,fitText} from './phone-fit.mts'

const plan='[data-swn-round-plan]'
// Exercise the same real controls on both lines without recording their text.
export async function checkRoundFind(p:Page){
  const bar=p.locator(plan)
  const entry=bar.getByRole('button',{name:'查找',exact:true})
  const find=bar.locator('swn-round-find')
  const field=find.getByRole('searchbox')
  const before=()=>p.locator('#listContainer input:checked').evaluateAll(nodes=>nodes.map(n=>n.id))
  const initial=await before()
  const sample=p.locator('[data-swn-actions=shown] > label:visible > span:visible').last()
  const query=(await sample.innerText()).trim().slice(0,12)
  assert.ok(query)
  await entry.tap()
  await field.waitFor()
  assert.ok(await field.evaluate(n=>n.matches(':focus')))
  await field.fill(query)
  const mark=p.locator('[data-swn-round-hit]')
  await mark.waitFor()
  await settle(p)
  const metrics=await mark.evaluate(n=>{
    const rect=n.getBoundingClientRect()
    const panel=document.querySelector('[data-swn-round-plan]')!
    const end=document.querySelector('#next')!
    const floor=getComputedStyle(end).position==='fixed'?end.getBoundingClientRect().top:innerHeight
    return {top:rect.top,bottom:rect.bottom,bar:panel.getBoundingClientRect().bottom,floor,
      overflow:panel.scrollWidth-panel.clientWidth}
  })
  assert.ok(metrics.overflow<=1 && metrics.top>=metrics.bar-1 && metrics.bottom<=metrics.floor+1,JSON.stringify(metrics))
  await field.press('Enter')
  await field.fill('')
  assert.equal(await mark.count(),0)
  await find.getByRole('button',{name:'关闭查找并返回'}).tap()
  assert.ok(await entry.evaluate(n=>n.matches(':focus')))
  assert.deepEqual(await before(),initial)
}
export async function checkRoundPlan(p:Page,report:(s:string)=>void){
  await p.evaluate(()=>Reflect.get(window,'SugarCube').Engine.play('Possessed Fight Test'))
  const page=p.locator('#passages > .passage:not(.passage-out)')
  const paths=page.locator('a[data-passage="Possessed Fight"]')
  await paths.first().waitFor()
  assert.equal(await paths.count(),2)
  await paths.first().click()
  const bar=page.locator(plan)
  const changed=bar.locator('[data-changed]')
  const right=bar.locator('[data-part=rightaction]')
  const original=page.locator('#radiobutton-rightaction-0')
  const choice=page.locator('#radiobutton-rightaction-2')
  await bar.waitFor()
  assert.equal(await bar.locator('[data-part]').count(),6)
  assert.deepEqual(await bar.locator('[data-part] strong').allTextContents(),['左手','右手','双脚','口部','前部','后部'])
  assert.ok(await page.locator('label[data-swn-radio-divider]').count()>0)
  assert.doesNotMatch(await page.locator('[data-swn-round-summary] span').innerText(),/\|\s*$/)
  assert.equal(await changed.count(),0)
  assert.ok(await original.isChecked())
  await bar.getByRole('button',{name:'原始布局'}).tap()
  assert.equal(await page.locator('[data-swn-turns],[data-swn-actions],[data-swn-radio-divider],[data-swn-round-summary],'+plan).count(),0)
  await page.locator('[data-swn-round-restore]').tap()
  const record=await bar.evaluateHandle(bar=>{
    const events=new AbortController()
    const hits={choose:0,submit:0}
    document.addEventListener('click',e=>{
      if(!(e.target instanceof Element))return
      if(e.target.id==='radiobutton-rightaction-2')hits.choose++
      if(e.target.closest('#next a[data-passage="Possessed Fight"]'))hits.submit++
    },{capture:true,signal:events.signal})
    return {bar,events,hits,send:bar.querySelector<HTMLButtonElement>('header button:last-child')!}
  })
  try{
    await bar.getByRole('button',{name:'聚焦编辑'}).tap()
    await right.tap()
    assert.equal(await page.locator('[data-swn-actions=shown]').count(),1)
    assert.equal(await page.locator('[data-swn-actions=closed]').count(),5)
    const unchanged=await page.evaluateHandle(()=>{
      const labels=[...document.querySelectorAll('[data-swn-round-plan] [data-part] span')]
      const writes:MutationRecord[]=[]
      const observer=new MutationObserver(records=>writes.push(...records))
      observer.observe(document.querySelector('#listContainer')!,{subtree:true,attributes:true,
        attributeFilter:['data-swn-actions','data-swn-turns','data-swn-radio-divider']})
      return {labels:labels.map(n=>n.firstChild),observer,writes}
    })
    await page.locator('label:has(> #radiobutton-rightaction-2)').tap()
    const diff=await unchanged.evaluate(({labels,writes,observer})=>{
      writes.push(...observer.takeRecords())
      observer.disconnect()
      return {retained:labels.filter(n=>n?.isConnected).length,marks:writes.length}
    })
    await unchanged.dispose()
    assert.deepEqual(diff,{retained:6,marks:0},'Keep all six labels, including the one whose text changed')
    assert.ok(await choice.isChecked())
    assert.equal(await changed.count(),1)
    assert.equal(await right.locator('small').textContent(),'本次更改 · 待执行')
    // A previously folded group is no longer ours when a new control appears.
    const feet=page.locator('#listContainer > #feetaction')
    assert.equal(await feet.getAttribute('data-swn-actions'),'closed')
    const extra=await feet.evaluateHandle(node=>{
      const button=document.createElement('button')
      button.type='button'
      button.textContent='扩展操作'
      node.append(button)
      return button
    })
    try{
      await extra.waitForElementState('visible')
      assert.equal(await feet.getAttribute('data-swn-actions'),null)
      assert.equal(await feet.locator('[data-swn-radio-divider]').count(),0)
      assert.equal(await bar.locator('[data-part=feetaction]').count(),0)
    }finally{
      await extra.evaluate(n=>n.remove())
      await extra.dispose()
    }
    await bar.locator('[data-part=feetaction]').waitFor({state:'attached'})
    assert.equal(await feet.getAttribute('data-swn-actions'),'closed')
    assert.equal(await changed.count(),1)
    await p.setViewportSize({width:320,height:480})
    await p.locator('#ui-bar.stowed[data-swn-overview=sheet]').waitFor()
    await settle(p)
    assert.equal(await changed.count(),1)
    assert.ok(await choice.isChecked())
    assert.equal(await bar.evaluate(el=>el.scrollWidth-el.clientWidth),0)
    await wholeTabs(bar.locator(':scope > div'),'button')
    await fitText(bar.locator('header button'),2)
    assert.ok(await p.evaluate(()=>document.documentElement.scrollWidth<=innerWidth))
    await bar.getByRole('button',{name:'全部展开'}).tap()
    await checkRoundFind(p)
    await bar.evaluate(el=>window.scrollBy({top:el.getBoundingClientRect().top+220,behavior:'instant'}))
    await settle(p)
    const heights=await bar.evaluate(el=>{
      const hit=[...el.querySelectorAll('header button')].every(b=>{
        const r=b.getBoundingClientRect()
        return r.height>=44 && b.contains(document.elementFromPoint(r.x+r.width/2,r.y+r.height/2))
      })
      return {hit,top:Math.round(el.getBoundingClientRect().top),height:Math.round(el.getBoundingClientRect().height)}
    })
    assert.ok(heights.hit && Math.abs(heights.top)<2 && heights.height<240,JSON.stringify(heights))
    await checkTone(bar.getByRole('button',{name:'提交本轮'}),'bevel')
    await bar.getByRole('button',{name:'聚焦编辑'}).tap()
    await right.tap()
    await page.locator('label:has(> #radiobutton-rightaction-0)').tap()
    assert.equal(await changed.count(),0)
    assert.equal(await right.locator('small').textContent(),'沿用原选择')
    await page.locator('label:has(> #radiobutton-rightaction-2)').tap()
    assert.equal(await changed.count(),1)
    assert.deepEqual(await record.evaluate(r=>r.hits),{choose:2,submit:0})
    report('Six native groups, raw switch, focus, edit, revert and sticky controls at 320 px / 120%. Height '+heights.height)
    await bar.getByRole('button',{name:'提交本轮'}).tap()
    await p.waitForFunction(r=>!r.bar.isConnected,record)
    await bar.waitFor()
    await record.evaluate(r=>r.send.click())
    assert.deepEqual(await record.evaluate(r=>r.hits),{choose:2,submit:1})
    assert.equal(await changed.count(),0)
    assert.equal(await page.locator('.error').count(),0)
    report('Single native submission, stale shortcut withdrawn, new round has its own baseline')
  }finally{
    await record.evaluate(r=>r.events.abort())
    await record.dispose()
  }

  await p.setViewportSize({width:1280,height:800})
  await p.evaluate(()=>{Reflect.get(window,'SugarCube').Engine.play('Combat Demo Preparation')})
  await page.locator('button').filter({hasText:/Add human/i}).click()
  await page.locator('a[data-passage="Combat Demo"]').click()
  await bar.waitFor()
  assert.equal(await page.locator('.error').count(),0)
  assert.ok(await page.locator('a[data-passage="Combat Demo"]').count()>1)
  const state=await bar.evaluateHandle(bar=>{
    const events=new AbortController()
    const original=bar.closest('.passage')!.querySelector('#next > a')
    const hits={submit:0,other:0}
    document.addEventListener('click',e=>{
      if(!(e.target instanceof Element))return
      const link=e.target.closest('a[data-passage="Combat Demo"]')
      if(link===original)hits.submit++
      else if(link)hits.other++
    },{capture:true,signal:events.signal})
    return {bar,hits,events}
  })
  try{
    await bar.getByRole('button',{name:'提交本轮'}).tap()
    await p.waitForFunction(r=>!r.bar.isConnected,state)
    await bar.waitFor()
    assert.equal(await page.locator('.error').count(),0)
    assert.equal(await changed.count(),0)
    assert.deepEqual(await state.evaluate(r=>r.hits),{submit:1,other:0})
    report('Combat Demo via preparation: native Next activated once, same-route tools untouched')
  }finally{
    await state.evaluate(r=>r.events.abort())
    await state.dispose()
  }
}
