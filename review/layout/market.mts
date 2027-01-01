import assert from 'node:assert/strict'
import type {Page} from 'playwright'
import {enterStore} from './native-clothes.mts'
import {selectHint} from './shop-hints.mts'
import {settings,settle} from './desk-settings.mts'

// A native select can clip its value even with scrollWidth === clientWidth.
// Keep room for the widest option and the arrow at the largest action size.
async function checkNarrowShop(p:Page){
  await settings(p,150,140)
  await p.setViewportSize({width:320,height:568})
  await settle(p)
  if(!await p.locator('#ui-bar.stowed').count())await p.locator('#ui-bar-toggle').tap()
  await p.locator('#ui-bar.stowed').waitFor({state:'attached'})
  await settle(p)
  const list=p.locator('#clothes-list[data-swn-shop=browse]')
  const selector=list.getByRole('combobox',{name:'本页筛选'})
  const bounds=await list.evaluate(async n=>{
    await document.fonts.ready
    const back=n.querySelector('.button-back-to-shop > a')!
    const tools=n.querySelector('[data-swn-shop-tools]')!
    const select=tools.querySelector('select')!,button=tools.querySelector('button')!
    const style=getComputedStyle(select),ctx=document.createElement('canvas').getContext('2d')!
    ctx.font=style.font
    const widest=Math.max(...Array.from(select.options,o=>ctx.measureText(o.text).width))
    const width=select.clientWidth-parseFloat(style.paddingLeft)-parseFloat(style.paddingRight)
    const a=select.getBoundingClientRect(),b=button.getBoundingClientRect()
    const shrinking=n.closest('#story')!.getAnimations().some(a=>a instanceof CSSTransition && a.transitionProperty==='margin-left')
    return {shrinking,font:parseFloat(style.fontSize),room:width-widest,lines:back.getBoundingClientRect().height/parseFloat(getComputedStyle(back).lineHeight),
      fits:a.height>=44&&b.height>=44&&a.right<=b.left&&b.right<=innerWidth&&a.top<b.bottom&&a.bottom>b.top,
      spill:Math.max(button.scrollHeight-button.clientHeight,button.scrollWidth-button.clientWidth,document.documentElement.scrollWidth-innerWidth)}
  })
  assert.ok(!bounds.shrinking&&bounds.font>=22&&bounds.room>=16&&bounds.lines<=2.05&&bounds.fits&&bounds.spill<=1,JSON.stringify(bounds))
  const grip=p.locator('[data-sw-next-tools] button.grip')
  for(const height of [505,390]){
    await p.setViewportSize({width:320,height})
    await selector.evaluate(n=>n.scrollIntoView({block:'center',behavior:'instant'}))
    await settle(p)
    const handle=await grip.boundingBox()
    const controls=await list.locator(':scope > .optionsBar').boundingBox()
    assert.ok(handle&&controls&&controls.x+controls.width<=handle.x+.1,JSON.stringify({handle,controls}))
  }
  await p.setViewportSize({width:320,height:568})
  await settle(p)
  await selector.selectOption('integrity')
  await settle(p)
  assert.equal(await selector.inputValue(),'integrity')
  const restore=list.getByRole('button',{name:'原始布局'})
  await restore.tap()
  await list.waitFor({state:'detached'})
  await p.locator('#clothes-list > .optionsBar').waitFor()
  assert.ok(await p.locator('#clothes-list').evaluate(n=>
    ![...n.style].some(key=>key.startsWith('--swn-grip-')||key.startsWith('--swn-pad-'))))
}

export async function checkShopTools(p:Page,report:(s:string)=>void){
  await enterStore(p,'title')
  const root=p.locator('#clothingShop-div')
  const list=root.locator('#clothes-list[data-swn-shop=browse]')
  const dialog=p.getByRole('dialog',{name:'界面设置'})
  const tools=list.locator('[data-swn-shop-tools]')
  const selector=tools.locator('select')
  const values=()=>p.evaluate(()=>{
    const v=Reflect.get(window,'SugarCube').State.variables
    return JSON.stringify([v.money,v.timeStamp,v.worn.head.name,v.shopClothingFilter])
  })
  const gender=()=>p.evaluate(()=>{
    const g=Reflect.get(window,'SugarCube').State.variables.shopClothingFilter.gender
    return [g.female,g.neutral,g.male]
  })
  const counters=await p.evaluateHandle(()=>{
    let open=0,apply=0,reset=0
    const events=new AbortController()
    document.addEventListener('click',e=>{
      const el=e.target
      if(!(el instanceof HTMLAnchorElement))return
      if(el.matches('#clothes-list > .filters-button > a'))open++
      if(el.matches('#filter-buttons > .button-apply > a'))apply++
      if(el.matches('#filter-buttons > .button-reset > a'))reset++
    },{capture:true,signal:events.signal})
    return {read:()=>[open,apply,reset],end:()=>events.abort()}
  })
  const read=()=>counters.evaluate(c=>c.read())
  async function configure(type:string){
    await p.locator('#sw-next-settings').click()
    await dialog.getByRole('button',{name:'快捷工具'}).click()
    await dialog.getByText('页面增强',{exact:true}).click()
    const choice=dialog.getByLabel('进店默认服装类型')
    const choices=choice.locator('option')
    assert.deepEqual(await choices.allTextContents(),['沿用游戏','女性及中性','仅女性','男性及中性','全部'])
    await choice.selectOption(type)
    await dialog.getByRole('button',{name:'保存',exact:true}).click()
    await dialog.waitFor({state:'hidden'})
    await settle(p)
    assert.equal(await p.evaluate(()=>JSON.parse(localStorage.getItem('soft-wet.next.game.v1')!).next2.shopType),type)
  }
  async function visit(){
    await p.evaluate(()=>{Reflect.get(window,'SugarCube').Engine.play('Shopping Centre Top')})
    await p.locator('#passage-shopping-centre-top a[data-passage="Clothing Shop"]').click()
    await root.waitFor()
  }
  async function enter(waitForGender?:readonly boolean[]){
    await root.locator(':scope > a').filter({hasText:/查看头饰$/}).click()
    await list.waitFor()
    if(waitForGender)await p.waitForFunction(expected=>{
      const g=Reflect.get(window,'SugarCube').State.variables.shopClothingFilter.gender
      return [g.female,g.neutral,g.male].every((b,i)=>b===expected[i])
    },waitForGender)
    await p.waitForFunction(()=>{
      const q=Reflect.get(window,'jQuery')
      const box=document.querySelector('#clothes-list > .filters-button')
      return box && q._data(box,'events')?.click?.length===1
    })
    await list.locator('#filters.hidden').waitFor({state:'attached'})
    await settle(p)
  }
  try{
    await configure('female')
    await enter([true,false,false])
    assert.deepEqual(await gender(),[true,false,false])
    assert.deepEqual(await read(),[1,1,0])
    const before=await values()
    const items=list.locator('.clothing-item:visible')
    const all=await items.count()
    assert.equal(all,12)
    const geometry=await items.evaluateAll(nodes=>nodes.map(n=>{
      const b=n.getBoundingClientRect()
      return [Math.round(b.y),n.scrollWidth-n.clientWidth]
    }))
    assert.equal(geometry.filter(pair=>pair[0]===geometry[0]![0]).length,3)
    assert.ok(geometry.every(pair=>pair[1]!<=1),JSON.stringify(geometry))
    const counts:number[]=[]
    for(const filter of ['price','warmth','reveal','integrity','']){
      await selector.selectOption(filter)
      const count=await items.count()
      counts.push(count)
      if(filter==='price'){
        assert.ok(count>0 && count<all)
        assert.ok((await items.locator('.clothing-price').allTextContents()).every(s=>Number(s.trim().slice(1))<=5))
      }
      if(!filter)assert.equal(count,all)
      assert.equal(await values(),before)
      assert.deepEqual(await read(),[1,1,0])
    }
    report('Shop · 864px list, three columns with no overflow. Budget, warmth, reveal, durability and reset · '+counts.join('/')+' visible, no state edits')
    await list.locator('.filters-button').tap()
    await list.locator('#checkbox-shopclothingfiltergenderneutral').check()
    await list.locator('.button-apply').tap()
    await list.locator('#filters.hidden').waitFor({state:'attached'})
    await list.locator('.button-back-to-shop').tap()
    await enter()
    assert.deepEqual(await gender(),[true,true,false])
    const after=await read()
    await tools.getByRole('button',{name:'原始布局'}).click()
    assert.equal(await p.locator('[data-swn-shop],[data-swn-excluded],[data-swn-shop-tools]').count(),0)
    await p.locator('[data-swn-shop-restore]').click()
    assert.deepEqual(await gender(),[true,true,false])
    assert.deepEqual(await read(),after)
    for(const [type,flags] of [
      ['masculine',[false,true,true]],['feminine',[true,true,false]],['all',[true,true,true]],['game',undefined]
    ] as const){
      await configure(type)
      const prior=await read()
      await visit()
      await enter(flags)
      if(flags)assert.deepEqual(await gender(),flags)
      const count=await read()
      assert.ok(count[0]!-prior[0]!<=1 && count[1]!-prior[1]!<=1 && count[2]===0)
      if(!flags)assert.deepEqual(count,prior)
    }
    report('All five saved types, native apply at most once per entry, no reset. Manual override survives re-entry into a department and original layout')
    for(const hover of [false,true]){
      await visit()
      await enter()
      const prior=await values()
      await selectHint(p,list.locator('.clothing-traits > span.noDivider[tooltip]:visible').first(),hover)
      assert.equal(await values(),prior)
      report((hover?'Mouse':'Tap')+' on original trait · one selection, no obsolete popup or handler, other resize subscriber retained')
    }
    await visit()
    await enter()
    const original=await values()
    await checkNarrowShop(p)
    assert.equal(await values(),original)
    report('Shop · 320px, 150% text and 140% actions. Full filter values, two-line return and original layout')
  }finally{
    await counters.evaluate(c=>c.end())
    await counters.dispose()
  }
}
