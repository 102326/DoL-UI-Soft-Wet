import assert from 'node:assert/strict'
import type {Page} from 'playwright'
import {settle} from './desk-settings.mts'
import {checkPartTargets} from './part-targets.mts'
import {once} from './save-cycle.mts'

// A locator scrolling each item into view would conceal a page jump. Exercise
// the same disclosure at the same viewport position in both directions.
export async function checkWardrobeActions(p:Page){
  const more=p.locator('[data-swn-more] summary')
  const list=p.locator('#wardrobeList')
  const rack=p.locator('[data-swn-inventory]')
  const search=rack.getByRole('searchbox')
  await search.fill('校服')
  await once(rack.locator('[data-piece]').getByRole('button',{name:'固定 A'}).first())
  const retained=await search.elementHandle()
  const original=await list.elementHandle()
  const positions=()=>p.evaluate(()=>{
    const rect=(sel:string)=>document.querySelector(sel)!.getBoundingClientRect()
    return [scrollY,rect('[data-swn-more]').top,rect('#wardrobeLinks').top,rect('#wardrobeLinks').height]
  })
  await p.evaluate(()=>window.scrollTo({top:0,behavior:'instant'}))
  await settle(p)
  const before=await positions()
  async function toggle(open:boolean){
    await once(more)
    await (open?list:rack).waitFor()
    await settle(p)
    assert.deepEqual(await positions(),before,'organising moved the page or parts')
    await checkPartTargets(p)
  }
  await toggle(true)
  const pick=(title:string)=>list.locator(':scope > label').filter({hasText:title}).locator('input')
  const discard=pick('丢弃')
  await once(discard)
  assert.ok(await discard.isChecked())
  await once(more)
  await more.filter({hasText:'请先选回'}).waitFor()
  assert.ok(await discard.isChecked() && !await rack.count(),'do not disguise discard as wear')
  await once(pick('穿上'))
  await toggle(false)
  assert.ok(await original!.evaluate(n=>n===document.querySelector('#wardrobeList')))
  assert.ok(await retained!.evaluate(n=>n.isConnected))
  assert.equal(await search.inputValue(),'校服')
  assert.equal(await rack.getByRole('button',{name:'取消固定 A'}).count(),1)
  await original!.dispose()
  await retained!.dispose()
  await once(rack.getByRole('button',{name:'取消固定 A'}))
  await search.fill('missing-test-item')
  await rack.getByText('没有符合条件的衣物').waitFor()
  await once(rack.getByRole('button',{name:'重置条件'}))
  assert.equal(await search.inputValue(),'')
  const layout=await p.locator('[data-swn-wardrobe]').evaluate(body=>{
    const actions=[...body.querySelectorAll(':scope > .wardrobe-action a.link-internal')].filter(a=>a.checkVisibility())
    const boxes=actions.map(a=>a.getBoundingClientRect())
    const pipes=(area:Element)=>[...area.childNodes].filter(n=>n instanceof Text && n.data.trim()==='|').length
    const warmth=body.querySelector('#warmth-description')!.getBoundingClientRect()
    const parts=body.querySelector('#wardrobeLinks')!.getBoundingClientRect()
    const picker=body.querySelector('#listoutfits')!
    return {pipes:pipes(body)+pipes(picker),count:boxes.length,
      inline:boxes.every(r=>r.top===boxes[0]!.top && r.height>=44 && r.bottom<=picker.getBoundingClientRect().top),
      warm:warmth.top>=parts.bottom && warmth.bottom<=boxes[0]!.top}
  })
  assert.deepEqual(layout,{pipes:0,count:4,inline:true,warm:true})
  const filter=p.locator('[data-swn-wardrobe] > .wardrobe-action a').filter({hasText:'随机搭配筛选器'})
  await once(filter)
  await p.locator('#randomClothingConfigure:visible').waitFor()
  await once(filter)
  await p.locator('#randomClothingConfigure').waitFor({state:'hidden'})
  await p.setViewportSize({width:320,height:640})
  await p.locator('[data-swn-wardrobe=compact]').waitFor()
  await p.locator('#ui-bar.stowed[data-swn-overview=sheet]').waitFor()
  await settle(p)
  // A locator tap can scroll before pointerdown when the button is close
  // to the bottom tray. Tap the centre as seen by the player, twice.
  await p.evaluate(()=>window.scrollTo({top:0,behavior:'instant'}))
  await settle(p)
  const top=await positions()
  const centre=()=>more.evaluate(n=>{
    const r=n.getBoundingClientRect(),x=r.x+r.width/2,y=r.y+r.height/2
    return {x,y,hit:n.contains(document.elementFromPoint(x,y))}
  })
  const point=await centre()
  assert.ok(point.hit)
  for(const panel of [list,rack]){
    await p.touchscreen.tap(point.x,point.y)
    await panel.waitFor()
    await settle(p)
    assert.deepEqual(await centre(),point)
    assert.deepEqual(await positions(),top)
  }
  await more.evaluate(n=>n.scrollIntoView({block:'center',behavior:'instant'}))
  await settle(p)
  const phone=await positions()
  for(const panel of [list,rack]){
    await once(more)
    await panel.waitFor()
    await settle(p)
    assert.deepEqual(await positions(),phone,'phone management changed position')
    const bottom=await more.evaluate(n=>n.getBoundingClientRect().bottom)
    const top=await panel.evaluate(n=>n.getBoundingClientRect().top)
    assert.ok(top>=bottom && top-bottom<=12,'disclosure must immediately precede the phone panel')
    const bounds=await panel.evaluate(n=>{
      const right=n.getBoundingClientRect().right
      return {width:n.clientWidth,content:n.scrollWidth,overflow:[...n.querySelectorAll('*')]
        .filter(el=>el.getBoundingClientRect().right>right+1)
        .slice(0,5).map(el=>[el.localName,el.className,el.clientWidth])}
    })
    assert.ok(bounds.content<=bounds.width+1,JSON.stringify(bounds))
  }
  await p.setViewportSize({width:1363,height:876})
  await p.locator('[data-swn-wardrobe=wide]').waitFor()
  await settle(p)
  await p.evaluate(()=>window.scrollTo({top:0,behavior:'instant'}))
}
