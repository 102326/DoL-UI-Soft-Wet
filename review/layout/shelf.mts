import assert from 'node:assert/strict'
import type {Page} from 'playwright'
import {makeInventory,once} from './save-cycle.mts'
import {checkPartTargets,checkShelfPaint} from './part-targets.mts'
import {checkPartTurns} from './wardrobe-turn.mts'
import {checkPartStrip} from './part-strip.mts'
import {checkPartSpacing} from './shelf-edges.mts'
import {checkWardrobeActions} from './wardrobe-actions.mts'
import {checkFittingRow} from './wardrobe-edges.mts'
import {settle} from './desk-settings.mts'

// The same synthetic profile as the long run. No imported records.
export async function checkShelf(p:Page,check:(s:string)=>void){
  await makeInventory(p)
  const bedroom=p.locator('#passage-bedroom a[data-passage=Wardrobe]')
  const upper=p.locator('#wardrobeLinks a').filter({hasText:/^\s*上装\s*$/})
  const back=p.locator('#passage-wardrobe a[data-passage=Bedroom]:visible')
  const shelf=p.locator('[data-swn-inventory]')
  const rack=shelf.locator('.swn-rack')
  const cards=rack.locator('[data-piece]')
  const item=(s:string)=>cards.filter({hasText:s})
  const shirt=item('校服衬衫')
  const search=shelf.getByRole('searchbox')
  const button=(name:string)=>shelf.getByRole('button',{name,exact:true})
  const snapshot=()=>p.evaluate(()=>{
    const v=Reflect.get(window,'SugarCube').State.variables
    return JSON.stringify([v.worn,v.wardrobe,v.money,v.timeStamp])
  })
  const wearing=()=>p.evaluate(()=>Reflect.get(window,'SugarCube').State.variables.worn.upper.name)
  await p.setViewportSize({width:1363,height:876})
  await once(bedroom)
  await shelf.waitFor()
  const initial=await snapshot()
  check('Four single native switches, stable search, actionable garment and focus '+JSON.stringify(await checkPartTurns(p)))
  await checkPartStrip(p)
  assert.equal(await snapshot(),initial)
  check('390px strip: touch both ways, 11 reachable centres, no sidebar leak, End/Home, arrows, Enter and Space once')
  const parts=[]
  for(const label of ['腿饰','鞋子']){
    const {mode,names,height}=await checkPartTargets(p)
    parts.push({mode,count:names.length,height,ink:await checkShelfPaint(p)})
    if(mode==='folded')await checkFittingRow(p,'wide','cards')
    await once(p.locator('#wardrobeLinks a').filter({hasText:label}))
    await shelf.locator('.swn-shelf-head > strong').filter({hasText:label}).waitFor()
    await once(p.locator('#ui-bar-toggle'))
  }
  assert.deepEqual(parts.map(part=>part.mode),['desk','folded'])
  check('11/11 part centres, legs and shoes selected once '+JSON.stringify(parts))
  await once(upper)
  await shelf.waitFor()
  const start=await snapshot()
  await checkWardrobeActions(p)
  assert.equal(await snapshot(),start)
  check('Stationary native management, retained filter and comparison, discard guard, warmth, four actions and random filter')
  const stable=await shelf.elementHandle()
  const searchField=await search.elementHandle()
  const third=p.locator('#wardrobeList input[type=text]')
  const more=p.locator('[data-swn-more] summary')
  assert.ok(await third.count()>0 && !await third.first().isVisible(),'extension retained in collapsed native list')
  assert.equal(await cards.count(),14)
  assert.equal(await shelf.locator('.swn-order').count(),0)
  await once(button('全部部位'))
  assert.equal(await cards.count(),18)
  await once(button('下一页'))
  assert.equal(await cards.count(),18)
  await once(button('上一页'))
  await once(button('全部部位'))
  await p.waitForFunction(()=>[...document.querySelectorAll<HTMLImageElement>('[data-piece] .swn-art img')]
    .some(img=>img.naturalWidth>0))
  const art=await shirt.evaluate(n=>{
    const native=[...document.querySelectorAll('#wardrobeList .wardrobeItem a')].find(el=>el.textContent.trim()==='校服衬衫')
      ?.parentElement?.querySelector<HTMLImageElement>('img.icon')
    const copy=n.querySelector<HTMLImageElement>('.swn-art img')
    return !!copy && !!native && native!==copy && copy.src===native.src &&
      getComputedStyle(native).filter===getComputedStyle(copy).filter &&
      native.isConnected && copy.naturalWidth>0 && getComputedStyle(n.querySelector('.swn-art i')!).backgroundColor!=='rgba(0, 0, 0, 0)'
  })
  assert.ok(art,'icon raster, native filter and colour swatch')
  await once(shirt.getByRole('button',{name:'固定 A'}))
  await once(item('睡衣衬衫').getByRole('button',{name:'对比 B'}))
  assert.ok(await shelf.locator('td.changed').count()>=2)
  assert.match(await shelf.locator('table').innerText(),/-100/)
  await checkPartSpacing(p)
  await once(button('清除对比'))
  assert.equal(await shelf.locator('table').count(),0)
  const lower=p.locator('#wardrobeLinks a').filter({hasText:/^\s*下装\s*$/})
  await once(button('筛选与排序'))
  await shelf.getByLabel('衣物排序').selectOption('warmth')
  await rack.evaluate(n=>n.scrollTop=137)
  const top=await rack.evaluate(n=>n.scrollTop)
  assert.ok(top>60,'enough upper garments to scroll')
  await once(lower)
  await shelf.locator('.swn-shelf-head strong').filter({hasText:'下装'}).waitFor()
  assert.equal(await shelf.getByLabel('衣物排序').inputValue(),'recent')
  await search.fill('校服裙')
  await once(upper)
  await settle(p)
  assert.equal(await search.inputValue(),'')
  assert.equal(await shelf.getByLabel('衣物排序').inputValue(),'warmth')
  assert.ok(Math.abs(await rack.evaluate(n=>n.scrollTop)-top)<2,'returned to upper rack position')
  await shelf.getByLabel('衣物排序').selectOption('recent')
  await once(lower)
  await settle(p)
  assert.equal(await search.inputValue(),'校服裙')
  await search.fill('不存在')
  await once(upper)
  await settle(p)
  assert.equal(await snapshot(),start)
  check('Independent part filters, scroll and sort restored without wearing an item')
  await shelf.getByLabel('衣物颜色').selectOption('white')
  assert.ok(await shirt.isVisible())
  await shelf.getByLabel('衣物类别').selectOption('school')
  assert.equal(await cards.count(),1)
  await once(button('清除衣物筛选'))
  for(const order of ['warmth','reveal','integrity','color','set']){
    await shelf.getByLabel('衣物排序').selectOption(order)
    await once(button('升序'))
    await once(button('降序'))
  }
  await shelf.getByLabel('衣物排序').selectOption('recent')
  await search.fill('校服裙')
  assert.equal(await cards.count(),0)
  await once(button('全部部位'))
  const skirt=item('校服裙')
  assert.equal(await skirt.count(),1)
  assert.match(await skirt.innerText(),/下装/)
  assert.equal(await snapshot(),start)
  await once(skirt.getByRole('button',{name:'转到部位'}))
  await shelf.locator('.swn-shelf-head > strong').filter({hasText:'下装'}).waitFor()
  assert.equal(await search.inputValue(),'校服裙')
  assert.equal(await skirt.count(),1)
  assert.equal(await snapshot(),start)
  await once(upper)
  await once(button('清除衣物筛选'))
  await once(button('筛选与排序'))
  assert.ok(await searchField!.evaluate(n=>n.isConnected))
  check('84-piece synthetic wardrobe: color, category, 5 sort keys, pagination, A/B and cross-part lookup, no inventory or time edits')
  const checkSizes=async()=>{
    for(const [width,height] of [[320,505],[390,700],[844,390],[1280,800]] as const){
      await p.setViewportSize({width,height})
      await settle(p)
      // Check during the native margin transition as well as after reflow.
      if(width===320)assert.ok(await shelf.evaluate(n=>n.clientWidth>=220))
      await p.evaluate(async()=>Promise.allSettled([...document.querySelectorAll('#story,#ui-bar')]
        .flatMap(n=>n.getAnimations().filter(a=>a instanceof CSSTransition).map(a=>a.finished))).then(()=>{}))
      await settle(p)
      await checkPartSpacing(p)
      const overflow=await shelf.evaluate(n=>[n,...n.querySelectorAll('article,.swn-card-actions,.swn-worn,.swn-order,.swn-find')]
        .filter(a=>a.scrollWidth>a.clientWidth+1).map(a=>[a.className,a.scrollWidth,a.clientWidth]))
      assert.deepEqual(overflow,[],width+'px')
      assert.ok(await shelf.locator('button,input,select').evaluateAll(nodes=>nodes.every(n=>{
        const r=n.getBoundingClientRect()
        return r.width>=44 && r.height>=44
      })))
    }
  }
  await checkSizes()
  await rack.evaluate(n=>n.scrollIntoView({block:'center',behavior:'instant'}))
  await settle(p)
  const watch=await rack.evaluateHandle(n=>{
    const original=n.children[1]!,base=original.getBoundingClientRect().top,scroll=scrollY
    const list=document.querySelector('#wardrobeList')!
    const hits=(e:Event)=>{
      const a=e.target instanceof Element && e.target.closest('.wardrobeItem a')
      if(a)seen.push(a.textContent.trim())
    }
    list.addEventListener('click',hits,true)
    const seen:string[]=[]
    let frames=0,empty=0,drift=0,frame=0,outer=0
    const read=()=>{
      frames++
      if(!n.isConnected || !n.querySelector('article') || !original.isConnected)empty++
      else drift=Math.max(drift,Math.abs(original.getBoundingClientRect().top-base))
      outer=Math.max(outer,Math.abs(scrollY-scroll))
      frame=requestAnimationFrame(read)
    }
    read()
    return ()=>{
      list.removeEventListener('click',hits,true)
      cancelAnimationFrame(frame)
      return {frames,empty,drift,outer,seen,focus:n.contains(document.activeElement)}
    }
  })
  await shirt.getByRole('button',{name:'穿上'}).click()
  await item('夏日连衣裙').first().waitFor()
  await settle(p)
  assert.equal(await wearing(),'school shirt')
  await checkPartSpacing(p)
  const frames=await watch.evaluate(end=>end())
  await watch.dispose()
  assert.deepEqual(frames.seen,['校服衬衫'])
  assert.ok(frames.frames>=3 && !frames.empty && frames.outer<=1 && frames.drift<=1 && frames.focus,JSON.stringify(frames))
  assert.match(await cards.first().innerText(),/夏日连衣裙.*最近脱下/s)
  assert.equal(await p.evaluate(()=>Reflect.get(window,'SugarCube').State.variables.wardrobe.upper.at(-1).name),'sundress')
  assert.ok(await stable!.evaluate(el=>el.isConnected))
  check('Single native click, previous item last in inventory and first on screen. '+JSON.stringify(frames))
  await once(button('脱掉'))
  assert.equal(await wearing(),'naked')
  assert.match(await cards.first().innerText(),/校服衬衫.*最近脱下/s)
  await once(shirt.getByRole('button',{name:'穿上'}))
  assert.equal(await wearing(),'school shirt')
  assert.ok(await stable!.evaluate(el=>el.isConnected))
  // A detached presentation button must never resolve a different original.
  const stale=await cards.first().locator('.swn-wear').evaluate(n=>{
    const row=document.querySelector('#wardrobeList .wardrobeItem[data-swn-listed] > img')?.parentElement
    const name=(n.closest('article')!.querySelector('strong')!).textContent
    const a=[...document.querySelectorAll('#wardrobeList .wardrobeItem > a')].find(n=>n.textContent.trim()===name)
    if(!row||!a)throw Error('Missing original')
    const clone=a.cloneNode(true) as HTMLElement
    let hits=0
    clone.onclick=()=>{hits++}
    a.replaceWith(clone)
    ;(n as HTMLButtonElement).click()
    clone.replaceWith(a)
    return hits
  })
  assert.equal(stale,0)
  assert.equal(await wearing(),'school shirt')
  await once(cards.first().getByRole('button',{name:'固定 A'}))
  await once(back)
  await bedroom.waitFor()
  assert.ok(!await stable!.evaluate(n=>n.isConnected))
  await stable!.dispose()
  await searchField!.dispose()
  // Only the disposable, empty-profile fixture created by makeInventory.
  await p.evaluate(()=>{
    const v=Reflect.get(window,'SugarCube').State.variables
    v.sewingKit=1
    for(const slot of ['under_upper','under_lower']){
      const piece=v.wardrobe[slot].find((i:{name:string})=>i.name.startsWith('school swimsuit'))
      piece.integrity=1
    }
  })
  await once(bedroom)
  await once(upper)
  assert.equal(await button('清除对比').count(),0)
  assert.equal(await shelf.locator('.swn-recent').count(),0)
  await once(more)
  await shelf.waitFor({state:'detached'})
  assert.equal(await shelf.count(),0)
  assert.equal(await p.locator('[data-swn-listed],[data-swn-aux]').count(),0)
  assert.ok(await third.first().isVisible())
  await once(more)
  await shelf.waitFor()
  await p.setViewportSize({width:1363,height:876})
  const bottom=p.locator('#wardrobeLinks a').filter({hasText:'内衣（下装）'})
  await once(bottom)
  const part=item('学校泳装下部')
  await part.waitFor({timeout:3500})
  assert.match(await part.innerText(),/套装部件 · 学校泳装/)
  await search.fill('下部')
  const beforeJump=await snapshot()
  await once(part.getByRole('button',{name:'前往上装'}))
  const main=item('学校泳装')
  await main.getByRole('button',{name:'穿上'}).waitFor({timeout:3500})
  assert.equal(await snapshot(),beforeJump)
  await once(more)
  const list=p.locator('#wardrobeList')
  const time=()=>p.evaluate(()=>Reflect.get(window,'SugarCube').State.variables.timeStamp)
  const nativeAction=async(label:string,minutes:number)=>{
    await once(list.locator(':scope > label').filter({hasText:label}).locator('input'))
    const startTime=await time()
    await once(list.locator('.wardrobeItem a').filter({hasText:'学校泳装'}))
    await settle(p)
    assert.equal(await time()-startTime,minutes*60)
  }
  await nativeAction('0:05',10)
  assert.ok(await p.evaluate(()=>['under_upper','under_lower'].every(slot=>
    Reflect.get(window,'SugarCube').State.variables.wardrobe[slot]
      .find((i:{name:string})=>i.name.startsWith('school swimsuit')).integrity>1)))
  await nativeAction('剪开套装',10)
  await nativeAction('0:05',5)
  if(await more.isVisible() && await more.innerText()==='返回换装')await once(more)
  await shelf.waitFor({timeout:3500})
  await once(bottom)
  assert.doesNotMatch(await part.innerText(),/套装部件/)
  await once(part.getByRole('button',{name:'穿上'}))
  assert.equal(await p.evaluate(()=>Reflect.get(window,'SugarCube').State.variables.worn.under_lower.name),'school swimsuit bottom')
  check('Swimsuit navigation without wear, native repair 10 min, cut 10 min, single repair 5 min, independent bottom wear')
  await once(p.getByRole('button',{name:'切换原版',exact:true}))
  assert.ok(await p.locator('#wardrobeLinks').evaluate(n=>[...n.parentElement!.childNodes]
    .filter(c=>c instanceof Text && c.data.trim()==='|').length>=4),'original dividers restored')
  assert.equal(await p.locator('[data-swn-more],[data-swn-source],[data-swn-listed],[data-swn-aux],[data-swn-inventory],[data-swn-wardrobe]').count(),0)
  assert.equal(await p.locator('.error').count(),0)
  check('Four widths, take off and wear, stale action blocked, A/B cleared on exit, native rows and original layout recovered')
}
