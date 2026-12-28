import assert from 'node:assert/strict'
import {checkLayoutProbe} from './diagnostics.mts'
import type {Page} from 'playwright'
import {checkPartTargets,checkShelfPaint} from './part-targets.mts'
import {settle} from './desk-settings.mts'
import {checkSearchKeyboard} from './filter-viewport.mts'

// A tall comparison must not push the strip away from the first row
// of the fitting area. On mobile the portrait shares the summary row.
export async function checkPartSpacing(p:Page){
  const result=await p.locator('[data-swn-inventory]').evaluate(n=>{
    const region=n.parentElement!
    const summary=region.querySelector(':scope > #clotheson')!.getBoundingClientRect()
    const tabs=region.querySelector(':scope > #wardrobeLinks')!.getBoundingClientRect()
    const preview=region.querySelector(':scope > [data-swn-fitting]')?.getBoundingClientRect()
    const first=preview?.height?preview:summary
    const wide=region.dataset.swnWardrobe==='wide'
    const actual=wide?first.top-tabs.bottom:tabs.top-Math.max(first.bottom,summary.bottom)
    const aligned=!wide || Math.abs(n.getBoundingClientRect().top-first.top)<=1
    return {mode:region.dataset.swnWardrobe,bar:region.hasAttribute('data-swn-part-bar'),actual,aligned,
      expected:parseFloat(getComputedStyle(region).rowGap),overlap:Math.min(summary.right,tabs.right)-Math.max(summary.left,tabs.left)}
  })
  assert.ok(result.bar && result.aligned && result.overlap>0 && result.expected>0 && result.expected<=12 &&
    Math.abs(result.actual-result.expected)<=1,'Wardrobe category gap '+JSON.stringify(result))
}

// Deliberately replace both the list and its children. Nothing in this
// fixture is a gameplay action, inventory mutation or real save load.
export async function checkShelfEdges(p:Page,url:string){
  await p.goto(url+'?wardrobe')
  await p.locator('[data-swn-wardrobe]').waitFor()
  const fixture=await p.evaluateHandle(()=>{
    const art=document.querySelector('#wardrobeLinks')!
    const tab=document.createElement('a')
    tab.className='selected'
    tab.textContent='上装'
    tab.id='dynamic-10'
    art.replaceChildren(tab)
    for(const label of ['头饰','面饰','颈部','下装','内衣（上装）','内衣（下装）','手饰','手持物品','腿饰','鞋子']){
      const button=document.createElement('a')
      button.id='dynamic-'+(10+art.childElementCount)
      button.textContent=label
      art.append(' | ',button)
    }
    const items=Array.from({length:18},(_,i)=>({
      name:'coat'+i,cn_name_cap:i<2?'同名外套':'值班外套 '+i,colour:'blue',integrity:40+i,one_piece:0
    }))
    const state={lastWardrobeSlot:'upper',wardrobeOption:'wear',worn:{upper:{name:'outdoor',cn_name_cap:'海风衫'}},
      wardrobe:{space:20,upper:items}}
    Reflect.set(window,'SugarCube',{State:{variables:state,passage:'Wardrobe'}})
    let list=document.querySelector<HTMLElement>('#wardrobeList')!
    let hits=0,foreign=0,complete:(()=>void)|undefined
    function render(replace=false){
      const next=document.createElement('div')
      next.id='wardrobeList'
      next.innerHTML='<label><input type="radio" name="radiobutton-wardrobeoption" checked>穿上</label><u>上装</u><i>18 / 20</i>'
      for(const [i,item] of items.entries()){
        const row=document.createElement('div')
        row.className='wardrobeItem wardrobe-action no-numberify'
        row.innerHTML='<img class="icon" alt=""><a role="link" class="link-internal macro-link" tabindex="0"></a>'
        const a=row.querySelector('a')!
        a.textContent=item.cn_name_cap
        a.onclick=()=>{
          hits++
          if(i===4){
            list.replaceChildren()
            complete=()=>render(true)
          }else render(true)
        }
        if(i===2){
          const extra=document.createElement('button')
          extra.textContent='扩展原件'
          extra.onclick=()=>foreign++
          row.append(extra)
        }
        next.append(row)
      }
      if(replace){list.replaceWith(next);list=next}
      else list.replaceChildren(...next.childNodes)
    }
    render()
    return {
      current:()=>({hits,foreign}),
      finish:()=>complete?.(),
      disable:()=>{state.wardrobeOption='discard';list.dispatchEvent(new Event('change',{bubbles:true}))},
      enable:()=>{state.wardrobeOption='wear';render(true)}
    }
  })
  const shelf=p.locator('[data-swn-inventory]')
  await shelf.waitFor()
  await checkLayoutProbe(p,{shelf:'projected'})
  await checkPartSpacing(p)
  await checkPartTargets(p)
  await checkShelfPaint(p)
  await p.locator('#ui-bar-toggle').tap()
  await p.locator('#ui-bar.stowed').waitFor()
  await checkPartTargets(p)
  await checkShelfPaint(p)
  const size=p.viewportSize()!
  const message=p.locator('#clotheson')
  const extra=await message.evaluateHandle(n=>n.appendChild(document.createTextNode('整理完毕。'.repeat(35))))
  await p.setViewportSize({width:1280,height:800})
  await checkPartTargets(p)
  assert.ok(await message.evaluate(n=>n.scrollHeight>n.clientHeight && getComputedStyle(n).overflowY==='auto'))
  const enlarged=await p.addStyleTag({content:
    '#passages[data-sw-next]{--swn-font:150%!important;--swn-action:1.4rem!important;--swn-line:2.1!important;--swn-gap:32px!important}'})
  try{
    for(const height of [800,850,871,872,876,940]){
      await p.setViewportSize({width:1280,height})
      const {height:summary}=await checkPartTargets(p)
      assert.ok(await message.evaluate(n=>n.scrollHeight>n.clientHeight && getComputedStyle(n).overflowY==='auto'))
      if(height>=872 && height<940)assert.ok(summary<=90)
    }
  }finally{
    await enlarged.evaluate(n=>{n.parentNode?.removeChild(n)})
    await enlarged.dispose()
    await extra.evaluate(n=>n.remove())
    await extra.dispose()
    await p.setViewportSize(size)
  }
  await p.locator('#ui-bar-toggle').tap()
  await p.locator('#ui-bar:not(.stowed)').waitFor()
  await checkPartTargets(p)
  await checkShelfPaint(p)
  const retained=await shelf.elementHandle()
  const card=(title:string)=>shelf.locator('article').filter({hasText:title})
  const wear=(i:number)=>card('值班外套 '+i).first().getByRole('button',{name:'穿上'})
  assert.ok(await shelf.locator('.warning').isVisible())
  assert.equal(await card('同名外套').count(),2)
  assert.equal(await card('同名外套').getByRole('button',{name:'穿上'}).count(),0)
  await card('值班外套 3').getByRole('button',{name:'固定 A'}).tap()
  await card('值班外套 6').getByRole('button',{name:'对比 B'}).tap()
  await shelf.locator('table').waitFor()
  await checkPartSpacing(p)
  await shelf.getByText('清除对比').tap()
  // An expanded mobile overview intentionally makes the passage inert.
  await p.locator('#ui-bar-toggle').tap()
  await p.locator('#ui-bar.stowed').waitFor()
  await checkSearchKeyboard(shelf.getByRole('searchbox'),'.swn-rack article:first-child .swn-compare')
  await p.locator('#ui-bar-toggle').tap()
  await p.locator('#ui-bar:not(.stowed)').waitFor()
  assert.equal(await p.locator('#wardrobeList').isVisible(),false)
  assert.deepEqual(await fixture.evaluate(f=>f.current()),{hits:0,foreign:0})
  await wear(4).evaluate(n=>{(n as HTMLElement).click();(n as HTMLElement).click()})
  await settle(p)
  assert.equal(await shelf.locator('article').count(),18)
  assert.ok(await wear(4).isDisabled())
  assert.deepEqual(await fixture.evaluate(f=>f.current()),{hits:1,foreign:0})
  await fixture.evaluate(f=>f.finish())
  await settle(p)
  assert.ok(await retained!.evaluate(n=>n.isConnected))
  await wear(5).tap()
  await wear(6).tap()
  const disclosure=p.locator('[data-swn-more] summary')
  const source=p.locator('#wardrobeList')
  const node=await source.elementHandle()
  await disclosure.tap()
  await checkLayoutProbe(p,{shelf:'organize'})
  await p.getByRole('button',{name:'扩展原件'}).tap()
  assert.deepEqual(await fixture.evaluate(f=>f.current()),{hits:3,foreign:1})
  await disclosure.press('Enter')
  await shelf.waitFor()
  assert.ok(await node!.evaluate(n=>n===document.querySelector('#wardrobeList')))
  await node!.dispose()
  assert.equal(await source.isVisible(),false)
  // A late extension can take ownership without replacing its anchor.
  // Leave that native control intact and withdraw our own tab stops.
  const extraTab=p.locator('#wardrobeLinks a').last()
  const entry=p.locator('#wardrobeLinks a.selected')
  const nextGroup=p.locator('[data-swn-part-next]')
  assert.equal(await nextGroup.count(),1)
  assert.equal(await entry.getAttribute('tabindex'),'0')
  assert.equal(await p.locator('#wardrobeLinks a[tabindex]').count(),1)
  await extraTab.evaluate(a=>a.setAttribute('href','#from-extension'))
  await nextGroup.waitFor({state:'detached'})
  assert.equal(await extraTab.getAttribute('href'),'#from-extension')
  assert.equal(await entry.getAttribute('tabindex'),null)
  assert.equal(await extraTab.getAttribute('tabindex'),null)
  assert.equal(await p.locator('[data-swn-part-bar],[data-swn-full]').count(),0)
  await extraTab.evaluate(a=>a.removeAttribute('href'))
  await nextGroup.waitFor({state:'attached'})
  await fixture.evaluate(f=>f.disable())
  assert.equal(await nextGroup.count(),0)
  assert.equal(await entry.getAttribute('tabindex'),null)
  assert.equal(await shelf.count(),0)
  assert.equal(await p.locator('[data-swn-listed]').count(),0)
  await fixture.evaluate(f=>f.enable())
  await shelf.waitFor()
  await p.locator('#wardrobeList').evaluate(n=>n.setAttribute('data-sw-owner','other'))
  await shelf.waitFor({state:'detached'})
  assert.ok(await p.getByRole('button',{name:'扩展原件'}).isVisible())
  await retained!.dispose()
  await fixture.dispose()
  console.log('PASS 90% capacity, ambiguous names, foreign control, late list, double activation, whole-node redraw and discard fallback')
}
