import assert from 'node:assert/strict'
import type {Page} from 'playwright'
import {settle} from './desk-settings.mts'
import {checkDialogTyping,checkSearchKeyboard} from './filter-viewport.mts'

export async function checkSettingsSearch(p:Page,url?:string){
  const panel=p.locator('dialog.settings[open]')
  const trigger=p.locator('#sw-next-settings')
  const find=panel.getByRole('button',{name:'查找设置'})
  const field=panel.getByRole('combobox',{name:'搜索设置'})
  const options=panel.getByRole('listbox').getByRole('option')
  const hit=panel.locator('.found-setting')
  const save=panel.getByRole('button',{name:'保存',exact:true})
  const size=panel.getByRole('slider',{name:'正文字号'})
  if(url)await p.goto(url+'?rail')
  await trigger.click()
  await size.fill('120')
  if(url){
    const reading=panel.locator('.reading-sheet')
    for(const [width,height] of [[320,568],[320,640],[320,641],[320,650],[430,551],[431,551]] as const){
      await p.setViewportSize({width,height})
      await settle(p)
      await reading.waitFor()
      const result=await reading.evaluate(el=>{
        const title=el.querySelector('h1')!.getBoundingClientRect()
        const key=el.querySelector('.find-setting')!.getBoundingClientRect()
        const tabs=el.querySelector('nav')!.getBoundingClientRect()
        const last=el.querySelector('nav button:last-of-type')!.getBoundingClientRect()
        const body=el.querySelector('.body')!
        return {
          clear:innerWidth>430?last.right<=key.left+1:title.width>60 && title.right<=key.left && key.bottom<=tabs.top+1,
          fits:body.scrollHeight<=body.clientHeight+1,
          preview:el.getBoundingClientRect().top>=innerHeight/4
        }
      })
      assert.deepEqual(result,{clear:true,fits:true,preview:true},'Reading sheet at '+width+'×'+height)
    }
    await p.setViewportSize({width:1280,height:800})
    await settle(p)
  }
  await find.click()
  await checkDialogTyping(field)
  await field.fill('不应展示<script>')
  assert.equal(await options.count(),0)
  assert.ok(await panel.locator('.find-none').isVisible())
  await field.fill('毛玻璃')
  assert.equal(await options.count(),2)
  await field.press('ArrowDown')
  assert.equal(await field.getAttribute('aria-activedescendant'),'setting-hit-1')
  await field.press('Enter')
  await hit.waitFor()
  assert.equal(await hit.getAttribute('data-field'),'clarity')
  assert.ok(await panel.getByRole('switch',{name:'Acrylic 玻璃'}).isChecked())
  await find.click()
  await field.fill('ttf')
  await field.press('Enter')
  await hit.locator('button:focus').waitFor()
  await find.click()
  await field.fill('战斗')
  await field.dispatchEvent('keydown',{key:'Enter',isComposing:true})
  assert.ok(await field.isVisible())
  await options.first().click()
  const round=panel.getByRole('switch',{name:'战斗',exact:true})
  assert.ok(await round.isChecked())
  assert.ok(await round.evaluate(el=>el.matches(':focus')))
  const area=panel.locator('.body')
  const top=await area.evaluate(el=>el.scrollTop)
  assert.ok(top>0)
  await find.click()
  await field.fill('正文')
  await field.press('Escape')
  assert.ok(await find.evaluate(el=>el.matches(':focus')))
  assert.equal(await area.evaluate(el=>el.scrollTop),top)
  await find.press('/')
  if(url)await checkSearchKeyboard(field,'#setting-hit-0')
  await panel.dispatchEvent('cancel',{cancelable:true})
  await find.waitFor()
  assert.ok(await save.isEnabled())
  assert.equal(await panel.locator('.settings-find').count(),0)
  for(const height of [568,700]){
    await p.setViewportSize({width:320,height})
    await settle(p)
    await panel.evaluate(d=>{
      const row=d.querySelector('nav')!.getBoundingClientRect()
      const status=d.querySelector<HTMLElement>('footer [role=status]')!
      const key=d.querySelector('.find-setting')!.getBoundingClientRect()
      const last=d.querySelector('nav button:last-of-type')!
      if(key.bottom>row.top+1 || parseFloat(getComputedStyle(last).fontSize)<14)
        throw Error('Expected a separate title row and full size tabs')
      if(status.offsetHeight>22 || status.innerText.trim()!=='尚未保存')throw Error('Draft status wraps')
      for(const n of d.querySelectorAll('nav button,header button,footer button')){
        const r=n.getBoundingClientRect()
        if(r.height<44 || r.width<44 || !n.contains((d.getRootNode() as ShadowRoot).elementFromPoint(r.x+r.width/2,r.y+r.height/2)))
          throw Error('Blocked settings action '+n.className)
      }
    })
  }
  await p.setViewportSize({width:320,height:270})
  await settle(p)
  for(const control of await panel.locator('nav button,header button').all()){
    assert.ok(await control.evaluate(n=>{
      const r=n.getBoundingClientRect()
      return r.height>=44 && r.left>=0 && r.right<=innerWidth && n.contains((n.getRootNode() as ShadowRoot).elementFromPoint(r.x+r.width/2,r.y+r.height/2))
    }),await control.innerText())
  }
  await find.tap()
  await field.fill('字号')
  await options.filter({hasText:'正文字号'}).tap()
  assert.equal(await size.inputValue(),'120')
  assert.ok(await size.evaluate(el=>el.matches(':focus')))
  await panel.getByRole('button',{name:'放弃更改'}).tap()
  await panel.waitFor({state:'hidden'})
  await p.setViewportSize({width:1280,height:800})
  await trigger.click()
  assert.equal(await size.inputValue(),'100')
  await find.click()
  const labels=await options.locator('span').allTextContents()
  assert.ok(labels.length>=23,String(labels))
  for(const [i,label] of labels.entries()){
    if(i)await find.click()
    await options.nth(i).click()
    await settle(p)
    assert.equal(await hit.count(),1,label)
    assert.ok(await hit.evaluate(el=>{
      const r=el.getBoundingClientRect()
      return el.matches(':focus-within') && r.top>=0 && r.bottom<=innerHeight
    }),label)
    assert.ok(await save.isDisabled(),label)
  }
  await find.click()
  await field.fill('商店')
  await options.first().click()
  await panel.getByRole('switch',{name:'商店',exact:true}).uncheck()
  await find.click()
  await field.fill('服装类型')
  assert.match(await options.first().innerText(),/先开启商店布局/)
  await field.press('Enter')
  assert.ok(await hit.locator('select').isDisabled())
  assert.equal(await hit.evaluate(n=>n.matches(':focus')),true)
  await p.keyboard.press('Escape')
  await panel.waitFor({state:'hidden'})
  console.log('PASS settings search: '+labels.length+' destinations, IME, aliases, disabled controls, draft, focus, keyboard and cancel')
}
