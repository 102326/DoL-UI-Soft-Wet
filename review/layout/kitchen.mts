import assert from 'node:assert/strict'
import type {Locator,Page} from 'playwright'
import {once} from './save-cycle.mts'
import {rail} from './visual-title.mts'
import {settle} from './desk-settings.mts'

const source='#passages > .passage:not(.passage-out)'
async function hit(control:Locator){
  await control.scrollIntoViewIfNeeded()
  const ready=await control.evaluate(el=>{
    const r=el.getBoundingClientRect()
    return r.width>=44 && r.height>=44 && el.contains(document.elementFromPoint(r.x+r.width/2,r.y+r.height/2))
  })
  assert.ok(ready,'Kitchen control covered or too small '+String(control))
}

// Only in the new, isolated progress created by the live layout run.
// Grant recipe knowledge, not ingredients or results. Let the game filter,
// price and execute a single preparation.
export async function checkKitchen(p:Page,report:(s:string)=>void,fixed=false){
  const page=p.locator(source)
  const root=page.locator('#kitchenDisplay.food_ui')
  const visit=async()=>{
    await once(page.locator('a[data-passage="Kitchen"]'))
    await root.waitFor()
    await settle(p)
  }
  await visit()
  const filters=root.locator('#itemList .foldoutHeader')
  const input=root.locator('#textbox--foodsearch')
  const options=root.locator('#search > a')
  const close=root.locator('#basket .mobileOnly a')
  const mobile=async(width:number)=>{
    if(!fixed)await p.setViewportSize({width,height:width===320?480:780})
    await rail(p,width>=1000,once)
    await root.evaluate(n=>n.scrollIntoView({block:'center',behavior:'instant'}))
    await settle(p)
  }
  await mobile(1280)
  await hit(input)
  await hit(options)
  const advice=root.locator('#itemList > .info')
  assert.ok(await advice.evaluate(n=>n.clientHeight<120))
  await once(filters.first())
  const milk=root.locator('#bottle_of_milk .recipe a')
  await hit(milk)
  await once(milk)
  await root.locator('#basket .recipeTitle').waitFor()
  await once(options)
  const search=root.locator('#listbox-optionsingredientssearch')
  await hit(search)
  // SugarCube numbers its option elements. Read the corresponding game value.
  const choice=()=>p.evaluate(()=>Reflect.get(window,'SugarCube').State.variables.options.ingredientsSearch)
  await search.selectOption({index:1})
  assert.equal(await choice(),'recipes')
  await search.selectOption({index:0})
  assert.equal(await choice(),'all')
  await p.evaluate(()=>{
    const g=Reflect.get(window,'SugarCube')
    for(const name of ['bread','cheese','omelette'])g.State.variables.foodstuff[name].knows_recipe=true
    g.Engine.play('Bedroom')
  })
  await page.locator('a[data-passage="Kitchen"]').waitFor()
  await visit()
  const dishes=filters.filter({hasText:'菜肴'})
  await hit(dishes)
  await once(dishes)
  const book=root.locator('#bread > .recipe > a')
  await book.waitFor()
  const quantity=()=>p.evaluate(()=>Reflect.get(window,'SugarCube').State.variables.foodstuff.bread.amount)
  const count=await quantity()
  const narrow=fixed?[await p.evaluate(()=>innerWidth)]:[1280,601,390,320]
  for(const width of narrow){
    await mobile(width)
    // On rotation an already open recipe moves from the side to a modal.
    if(width<=600 && await close.isVisible()){await hit(close);await once(close)}
    await hit(input)
    await hit(options)
    await once(options)
    await hit(search)
    if(width<=600){await hit(close);await once(close)}
    await hit(book)
    await once(book)
    const actions=root.locator('#requiredForRecipe > div > a.link-internal')
    await hit(actions.first())
    assert.ok(await root.evaluate(n=>[n,...n.querySelectorAll('#body,#itemList,#search,#altSection,#basketItems,.item')]
      .every(el=>!el.clientWidth || el.clientWidth+1>=el.scrollWidth)),String(width))
    if(width<=600){
      await hit(close)
      await once(close)
      assert.equal(await root.locator('#altSection').isVisible(),false)
    }
    assert.equal(await quantity(),count)
  }
  await mobile(1280)
  await input.fill('bread')
  await p.waitForFunction(()=>!!document.querySelector('#bread') && !document.querySelector('#cheese'))
  await input.fill('')
  await root.locator('#cheese').waitFor({state:'attached'})
  await once(book)
  await once(root.locator('#requiredForRecipe > div > a.link-internal').filter({hasText:/^1\b/}))
  await p.waitForFunction(q=>Reflect.get(window,'SugarCube').State.variables.foodstuff.bread.amount!==q,count)
  assert.equal(await quantity(),count+1)
  assert.equal(await page.locator('.error').count(),0)
  report('Kitchen · untrained entry, ingredient panel, generated recipe knowledge, search and one native preparation (+1). Widths '+narrow.join('/'))
}
