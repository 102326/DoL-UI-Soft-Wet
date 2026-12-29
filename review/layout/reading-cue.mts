import assert from 'node:assert/strict'
import type {Page} from 'playwright'
import {settle} from './desk-settings.mts'
import {enterReader} from './immersion.mts'

const key='swn-read-return'
const cue=(p:Page)=>p.evaluate(name=>{
  const h=CSS.highlights.get(name)
  if(!h)return null
  const range=[...h][0]
  return range instanceof Range?[range.toString(),range.startContainer.parentElement?.id,h.size]:[]
},key)
const read='远处的灯光'
async function select(p:Page){
  await p.locator('#reading-five').evaluate(row=>{
    const r=document.createRange()
    r.setStart(row.firstChild!,2)
    r.setEnd(row.querySelector('span')!.firstChild!,2)
    const sel=document.getSelection()!
    sel.removeAllRanges()
    sel.addRange(r)
  })
  assert.equal(await p.evaluate(()=>String(getSelection())),read)
}
async function prepare(p:Page){
  await p.locator('#passages > .passage:not(.passage-out)').evaluate(page=>{
    document.dispatchEvent(new Event(':passageinit'))
    page.id='passage-cue'
    page.innerHTML='<p>港口还很安静。</p><p>船靠岸了。</p><p>等一等。</p><p>潮水正在退去。</p>'+
      '<p id="reading-five">看着远处的<span>灯光</span>，渡轮离开了港口。</p>'+
      '<p>还有一行文字。</p><a tabindex="0" class="link-internal" data-passage="Pier">查看班次</a>'
    document.dispatchEvent(new Event(':passageend'))
  })
  await settle(p)
  await enterReader(p)
  await p.locator('#reading-five').scrollIntoViewIfNeeded()
  await settle(p)
}

export async function checkCue(p:Page,url:string){
  await p.goto(url+'?rail')
  const back=p.locator('.reader-tools').getByText('回看',{exact:true})
  const status=p.locator('.reader-tools').getByText('状态',{exact:true})
  const drawer=p.getByRole('dialog',{name:'阅读回看'})
  const sheet=p.getByRole('dialog',{name:'角色状态'})
  const open=p.locator('#sw-next-settings')
  const dialog=p.getByRole('dialog',{name:'界面设置'})
  const option=dialog.getByRole('switch',{name:'返回正文时提示原处'})
  const save=dialog.getByRole('button',{name:'保存',exact:true})
  const done=async()=>{
    await p.keyboard.press('Escape')
    await settle(p)
  }
  await prepare(p)
  await select(p)
  await status.tap()
  await sheet.waitFor()
  await done()
  assert.equal(await cue(p),null,'default off')
  await done()
  await open.click()
  await dialog.getByRole('button',{name:'查找设置'}).click()
  const search=dialog.getByRole('combobox',{name:'搜索设置'})
  await search.fill('阅读续线')
  await search.press('Enter')
  await dialog.locator('.found-setting input:focus').waitFor()
  assert.equal(await option.isChecked(),false)
  await option.check()
  await save.click()
  await dialog.waitFor({state:'hidden'})
  await p.reload()
  await prepare(p)
  const row=p.locator('#reading-five')
  const before=await row.evaluate(n=>[n.innerHTML,n.getBoundingClientRect().top,scrollY])
  await status.tap()
  await sheet.waitFor()
  await done()
  assert.equal(await cue(p),null,'first line cannot grant a cue')

  for(const [button,panel] of [[status,sheet],[back,drawer]] as const){
    await select(p)
    await button.tap()
    await panel.waitFor()
    assert.equal(await cue(p),null)
    await done()
    assert.ok(await button.evaluate(n=>n.matches(':focus')))
    assert.deepEqual(await cue(p),[read,'reading-five',1])
    assert.deepEqual(await row.evaluate(n=>[n.innerHTML,n.getBoundingClientRect().top,scrollY]),before)
    if(button===status){
      await p.keyboard.press('Shift')
      assert.equal(await cue(p),null,'new input cancels the cue')
    }else await p.waitForFunction(name=>!CSS.highlights.has(name),key,{timeout:1200})
  }
  // The same sentence redrawn while the status sheet is open cannot
  // stand in for the original user-selected nodes.
  await select(p)
  await status.click()
  await sheet.waitFor()
  await row.evaluate(n=>n.replaceWith(n.cloneNode(true)))
  await done()
  assert.equal(await cue(p),null)
  await select(p)
  await back.click()
  await drawer.waitFor()
  await p.evaluate(name=>CSS.highlights.set(name,new Highlight()),key)
  await done()
  await p.keyboard.press('Shift')
  assert.ok(await p.evaluate(name=>CSS.highlights.get(name)?.size===0,key))
  await p.evaluate(name=>CSS.highlights.delete(name),key)
  await select(p)
  await status.tap()
  await sheet.waitFor()
  await row.evaluate(n=>n.querySelector('span')!.dataset.sfOwner='another')
  await done()
  assert.equal(await cue(p),null,'selection acquired a different owner')
  await row.evaluate(n=>delete n.querySelector('span')!.dataset.sfOwner)
  await select(p)
  await status.tap()
  await sheet.waitFor()
  await done()
  assert.ok(await cue(p))
  await p.evaluate(name=>CSS.highlights.set(name,new Highlight()),key)
  await p.keyboard.press('Shift')
  assert.ok(await p.evaluate(name=>CSS.highlights.get(name)?.size===0,key))
  assert.equal(await p.locator('[data-swn-cue]').count(),0)
  await p.evaluate(name=>CSS.highlights.delete(name),key)
  await done()

  const link=p.locator('#passage-cue a')
  await p.evaluate(()=>getSelection()?.removeAllRanges())
  await link.focus()
  await settle(p)
  await link.evaluate(n=>n.replaceWith(n.cloneNode(true)))
  await settle(p)
  assert.ok(await link.evaluate(n=>n===document.activeElement))
  assert.equal((await cue(p))?.[0],'查看班次')
  await p.evaluate(()=>document.dispatchEvent(new Event(':passageinit')))
  assert.equal(await cue(p),null)
  await p.evaluate(()=>document.dispatchEvent(new Event(':passageend')))
  await settle(p)
  assert.equal(await cue(p),null,'revisiting the passage')
  await p.addStyleTag({content:'html,body,#passages{overflow-anchor:none}#passage-cue{padding-bottom:125vh}'})
  await link.focus()
  await settle(p)
  const top=await link.evaluate(n=>n.getBoundingClientRect().top)
  await link.evaluate(n=>{
    const space=document.createElement('div')
    space.style.height='90px'
    n.parentElement!.prepend(space)
    n.replaceWith(n.cloneNode(true))
  })
  await settle(p)
  assert.ok(await link.evaluate(n=>n===document.activeElement))
  assert.ok(Math.abs(await link.evaluate(n=>n.getBoundingClientRect().top)-top)<1)
  assert.equal((await cue(p))?.[0],'查看班次','restoring the line itself is not a new input')
  await p.evaluate(()=>scrollBy(0,2))
  await settle(p)
  assert.equal(await cue(p),null,'scrolling away cancels the cue')

  await link.evaluate(n=>{
    n.parentElement!.querySelector('p')!.remove()
    n.replaceWith(n.cloneNode(true))
  })
  await settle(p)
  assert.ok(await link.evaluate(n=>n===document.activeElement))
  assert.equal(await cue(p),null,'only a neighbouring row survived')
  await link.evaluate(n=>n.replaceWith(n.cloneNode(true),n.cloneNode(true)))
  await settle(p)
  assert.equal(await link.count(),2)
  assert.ok(await p.evaluate(()=>document.activeElement===document.body))
  assert.equal(await cue(p),null,'two links share the same key')
  await link.first().focus()
  await settle(p)
  await link.first().evaluate(n=>n.remove())
  await settle(p)
  assert.ok(await p.evaluate(()=>document.activeElement===document.body))
  assert.equal(await cue(p),null,'a duplicate vanished')
  await open.click()
  await dialog.getByText('界面外观',{exact:true}).click()
  assert.equal(await option.isChecked(),true)
  await dialog.getByRole('button',{name:'恢复本页默认'}).click()
  assert.equal(await option.isChecked(),false)
  await save.click()
  await dialog.waitFor({state:'hidden'})
  await p.addInitScript(()=>Object.defineProperty(window,'Highlight',{value:undefined}))
  await p.reload()
  await open.click()
  await dialog.getByText('界面外观',{exact:true}).click()
  assert.equal(await option.count(),0,'a browser without custom highlights keeps ordinary recovery')
  await done()
  console.log('PASS optional reading return on exact selection and focus only, expiry, input, page and owner')
}
