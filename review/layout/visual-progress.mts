// Disposable progress in a new Thalia session. Keep the original category,
// quantity and purchase handlers. Never checkout or read a player's saves.
import assert from 'node:assert/strict'
import type {Locator,Page} from 'playwright'
import {bedroom} from './native-clothes.mts'
import {once} from './save-cycle.mts'
import {settle} from './desk-settings.mts'
import {action,paint} from './visual-style.mts'
import {inspectSheet,rail,themes} from './visual-title.mts'

const content='#passages > .passage:not(.passage-out) > #passage-content'
const visible=(n:Locator)=>n.filter({visible:true})
const skinned=(n:Locator)=>n.evaluate(el=>getComputedStyle(el).getPropertyValue('--swn-catalogue-active').trim()==='1')

async function fit(n:Locator){
  const problems=await n.evaluate(root=>{
    const errors:string[]=[]
    for(const el of [root,...root.querySelectorAll('button,input,.shopBlock,.numberStepperGroup,#search,#mobileHeader,#controls,#itemList,.foldoutHeader')]){
      if(!el.getClientRects().length || getComputedStyle(el).visibility==='hidden')continue
      const r=el.getBoundingClientRect()
      if(r.left< -1 || r.right>innerWidth+1 || el.scrollWidth>el.clientWidth+1)
        errors.push([el.id||el.className,el.scrollWidth,el.clientWidth,Math.round(r.left),Math.round(r.right)].join(' '))
    }
    return errors
  })
  assert.deepEqual(problems,[],'Overflow '+JSON.stringify(problems))
}

async function tapArea(target:Locator){
  await target.evaluate(n=>n.scrollIntoView({block:'center',inline:'nearest',behavior:'instant'}))
  await settle(target.page())
  const problem=await target.evaluate(n=>{
    const r=n.getBoundingClientRect()
    const first=document.elementFromPoint(r.x+r.width/2,r.top+r.height/2)
    if(!n.contains(first) || r.width<43.9 || r.height<43.9)
      return {id:n.id||n.className,first:first?.className,w:r.width,h:r.height,y:r.y}
  })
  assert.equal(problem,undefined,String(target)+' '+JSON.stringify(problem))
}

async function quantity(panel:Locator,unit:1|250){
  const row=panel.locator('#itemList .foldoutBody:visible > .item:has(.titlePercentage + .numberStepper:enabled)').first()
  await row.waitFor()
  const count=()=>row.evaluate((el,unit)=>{
    const v=Reflect.get(window,'SugarCube').State.variables
    return {amount:(unit===1?v.shoppingBasket:v.farmersProduce.toSell)[el.id]??0,
      money:v.money,owned:v.foodstuff[el.id]?.amount}
  },unit)
  const original=await count()
  assert.equal(original.amount,0)
  const add=row.locator('.titlePercentage + .numberStepper')
  const remove=row.locator('.numberStepper:has(+ .titlePercentage)')
  const buttons=visible(row.locator('button.numberStepper'))
  const length=await buttons.count()
  assert.ok(length===4 || length===6,'Visible quantity buttons '+length)
  await fit(panel)
  for(const button of await buttons.all())await tapArea(button)
  await once(add)
  await settle(panel.page())
  assert.deepEqual(await count(),{...original,amount:unit})
  await once(remove)
  await settle(panel.page())
  assert.deepEqual(await count(),original)
  return length
}

async function toggleAndCheck(p:Page,panel:Locator,enabled:boolean,wide:boolean){
  await rail(p,true,once)
  const d=p.locator('dialog.settings[open]')
  await once(p.locator('#sw-next-settings'))
  await once(d.locator('footer .about'))
  const state=d.locator('.feedback dl.layout > div').filter({hasText:'商店'}).locator('dd')
  assert.equal(await state.textContent(),enabled?'设置已关闭':'正在使用')
  await once(d.locator('.report-head button').first())
  await once(d.getByRole('button',{name:'快捷工具',exact:true}))
  const setting=d.getByRole('switch',{name:'商店',exact:true})
  assert.equal(await setting.isChecked(),!enabled)
  await once(setting)
  await once(d.locator('footer button.save'))
  await d.waitFor({state:'hidden'})
  await rail(p,wide,once)
  assert.equal(await skinned(panel),enabled)
  assert.equal(await panel.locator('[data-swn-group]').count(),enabled?4:0)
  assert.equal(await panel.locator('[data-swn-stock-action]').count()>0,enabled)
}

async function recipe(p:Page,panel:Locator,shop:boolean,checkOwnership=false){
  const row=visible(panel.locator('#itemList .item:has(.recipe a)')).first()
  const action=row.locator('.recipe > a')
  const state=()=>row.evaluate(el=>{
    const v=Reflect.get(window,'SugarCube').State.variables
    return [v.money,v.foodstuff[el.id]?.amount,JSON.stringify(v.shoppingBasket),el.querySelector('input')?.checked]
  })
  const before=await state()
  if(checkOwnership){
    await action.evaluate(el=>el.setAttribute('aria-label','外部说明'))
    try{
      await settle(p)
      assert.equal(await action.getAttribute('data-swn-stock-action'),null)
      assert.equal(await action.getAttribute('aria-label'),'外部说明')
    }finally{await action.evaluate(el=>el.removeAttribute('aria-label'))}
    await settle(p)
  }
  const recipeLink=row.getByRole('link',{name:'食谱',exact:true})
  await tapArea(recipeLink)
  await once(recipeLink)
  const details=panel.locator('#altSection')
  await details.waitFor()
  await settle(p)
  assert.match(await details.innerText(),/食谱/)
  const close=details.locator('#basket .mobileOnly a')
  if(await close.isVisible()){
    await tapArea(close)
    await once(close)
    await details.waitFor({state:'hidden'})
  }else if(shop){
    await once(details.getByText('返回购物篮',{exact:true}))
    await settle(p)
    assert.match(await details.innerText(),/你的购物篮是空的。/)
  }
  assert.deepEqual(await state(),before)
}

async function supermarket(p:Page,body:Locator,wide:boolean,first:boolean){
  const panel=body.locator('#supermarketDisplay')
  assert.ok(await skinned(panel))
  const titles=panel.locator('#itemList > .foldout > .foldoutHeader')
  const labels=['肉类','水果','海鲜','烹饪原料']
  const firstHeader=titles.first()
  const read=()=>titles.evaluateAll(nodes=>nodes.map(el=>el.getAttribute('data-swn-group')??el.textContent.trim()))
  assert.deepEqual(await read(),labels)
  if(first){
    await toggleAndCheck(p,panel,false,wide)
    await toggleAndCheck(p,panel,true,wide)
    const undo=await firstHeader.evaluateHandle(n=>{
      const text=new Text('已有标题')
      n.prepend(text)
      return ()=>text.remove()
    })
    try{
      await settle(p)
      assert.deepEqual(await read(),['已有标题',...labels.slice(1)])
    }finally{await undo.evaluate(fn=>fn());await undo.dispose()}
    await panel.evaluate(n=>n.setAttribute('data-sw-owner','probe'))
    try{
      assert.equal(await skinned(panel),false)
      assert.equal(await firstHeader.evaluate(n=>getComputedStyle(n,'::before').content),'none')
      assert.equal(await panel.locator('[data-swn-stock-action]').count(),0)
    }finally{await panel.evaluate(n=>n.removeAttribute('data-sw-owner'))}
    await settle(p)
    assert.deepEqual(await read(),labels)
  }
  const mobile=await panel.locator('#mobileHeader > #controls > div.bold').isVisible()
  const ratios=visible(panel.locator(mobile?'#controls a':'#basketItems > .mobileHidden a'))
  assert.deepEqual(await ratios.allTextContents(),['25%','50%','75%','100%'])
  for(const link of await ratios.all())await tapArea(link)
  if(mobile)assert.ok(await ratios.evaluateAll(links=>links.every(el=>getComputedStyle(el).boxShadow!=='none')))
  await tapArea(panel.locator('#search input'))
  await fit(panel)
  if(!await firstHeader.locator('.extended').count())await once(firstHeader)
  await settle(p)
  const length=await quantity(panel,1)
  await recipe(p,panel,true,first)
  if(mobile){
    const opener=panel.locator('#mobileHeader').getByRole('link',{name:'购物篮',exact:true})
    await tapArea(opener)
    await once(opener)
    const close=panel.locator('#altSection #basket .mobileOnly a')
    await tapArea(close)
    assert.match(await panel.locator('#altSection').innerText(),/你的购物篮是空的。/)
    await once(close)
    await panel.locator('#altSection').waitFor({state:'hidden'})
  }
  const search=panel.locator('#search input')
  await search.fill('bacon')
  await p.waitForFunction(()=>document.querySelectorAll('#supermarketDisplay #itemList .foldoutHeader').length===1)
  assert.deepEqual(await read(),['肉类'])
  await search.fill('')
  await p.waitForFunction(()=>document.querySelectorAll('#supermarketDisplay #itemList .foldoutHeader').length===4)
  assert.deepEqual(await read(),labels)
  return length
}

export async function checkProgress(p:Page,record:(s:string)=>void,tablet=false){
  const body=p.locator(content)
  const go=async(name:string)=>{
    await p.evaluate(name=>{Reflect.get(window,'SugarCube').Engine.play(name)},name)
    await p.waitForTimeout(415)
    assert.equal(await body.locator('.error').count(),0,name)
    assert.equal(await p.evaluate(()=>Reflect.get(window,'SugarCube').State.passage),name)
  }
  await bedroom(p)
  for(const [i,theme] of themes.entries()){
    const width=[1363,601,320][i]!
    const small=!tablet && width<=760
    if(!tablet)await p.setViewportSize({width,height:small?760:876})
    await p.waitForTimeout(400)
    await rail(p,true,once)
    await inspectSheet(p,theme,i!==2,once,small)
    await rail(p,!small,once)
    const label=theme.name+' '+await p.evaluate(()=>innerWidth)
    for(const [page,key,amount] of [['Furniture Shop Catalogue','furniture',7],['Furniture Shop Papers','paper',2]] as const){
      await go(page)
      const menu=body.locator('#'+key+'Container').first()
      const tabs=menu.locator('#'+key+'ContainerHeader button')
      assert.equal(await skinned(menu),true,page)
      const values=await paint(tabs)
      assert.equal(values.length,amount)
      for(const s of values)action(s,small?18.4:16)
      assert.equal(values[0]!.color,theme.ink)
      assert.ok(new Set(values.map(s=>s.y)).size<=Math.ceil(amount/2))
      for(const tab of await tabs.all())await tapArea(tab)
      await fit(body)
      await once(tabs.nth(1))
      await settle(p)
      await tabs.nth(1).and(p.locator('.selected')).waitFor()
      assert.equal((await paint(tabs))[1]!.color,theme.ink)
      await fit(body)
      // Let the game's return link clear the category before opening papers.
      await once(body.locator('a.link-internal.macro-link').first())
      await p.locator('#passage-furniture-shop').waitFor()
    }
    record(label+' · 7 furniture tabs and 2 paper tabs, tap centres, selection and original return')
    await go('Supermarket')
    const buy=await supermarket(p,body,!small,i===0)
    record(label+' · 4 stock groups, search, recipe and basket, '+buy+' controls, one unit added and removed')
    await go('Farmers Centre')
    await p.evaluate(()=>{
      const game=Reflect.get(window,'SugarCube'),v=game.State.variables
      for(const key of ['apple','pear','potato','tomato','strawberry','cabbage','plum','lemon','onion','banana','orange']){
        if(!game.setup.foodstuff[key])throw Error('Missing test produce')
        v.foodstuff[key]={...v.foodstuff[key],amount:1250}
      }
    })
    await go('Farmers Centre Produce Sale')
    const sale=body.locator('#supermarketDisplay')
    assert.ok(await skinned(sale))
    await tapArea(sale.locator('input#textbox--foodsearch'))
    // The game also lists all unavailable goods in a collapsed group.
    const offered=await sale.locator('#itemList .item:has(.numberStepperGroup)').evaluateAll(els=>els.map(n=>n.id).sort())
    assert.deepEqual(offered,['apple','banana','cabbage','lemon','onion','orange','pear','plum','potato','strawberry','tomato'])
    const sell=await quantity(sale,250)
    await go('Stall Manage')
    const stall=body.locator('#marketStockDisplay')
    assert.ok(await skinned(stall))
    const fruit=stall.locator('#itemList .foldoutHeader').first()
    await tapArea(fruit)
    if(!await fruit.locator('.extended').count())await once(fruit)
    const item=visible(stall.locator('.item label')).first()
    const box=item.locator('input')
    const before=await box.isChecked()
    await tapArea(item)
    await once(box)
    assert.equal(await box.isChecked(),!before)
    await once(box)
    assert.equal(await box.isChecked(),before)
    await recipe(p,stall,false)
    await fit(body)
    record(label+' · 11 crops, '+sell+' controls, one 250-unit lot added and removed, stall recipe and checkbox restored')
    if(!i){
      const errors=await p.evaluate(()=>{
        const tmp=document.createElement('div')
        const {Wikifier}=Reflect.get(window,'SugarCube')
        new Wikifier(tmp,'<<farm_init>><<fields_init>>')
        return tmp.querySelectorAll('.error').length
      })
      assert.equal(errors,0)
    }
    await p.evaluate(()=>{Reflect.get(window,'SugarCube').State.variables.eventskip=1})
    for(const page of ['Farm Fields','Farm Upgrades']){
      await go(page)
      await fit(body)
      assert.ok(await body.locator('a.link-internal').count()>=2)
      assert.equal(await body.locator('[data-swn-group],.food_ui').count(),0)
    }
    record(label+' · generated farm fields and upgrade page, no error or horizontal overflow')
    await go('Bedroom')
  }
}
