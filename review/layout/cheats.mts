import assert from 'node:assert/strict'
import type {Page,Locator} from 'playwright'
import {enterStore} from './native-clothes.mts'
import {swipeTabs} from './input-check.mts'

type RecordCheck=(message:string)=>void
const active='#customOverlayContainer:not(.hidden) #customOverlay'
const narrow={width:320,height:700}
const desktop={width:1280,height:800}

// Pin existing upstream misses in the log. Never dismiss another dialog,
// patch the script ourselves, or treat these features as working.
export async function checkPatches(page:Page,check:RecordCheck){
  const log=page.locator(active+'[data-overlay=modloader]')
  await log.locator('.modhub-log-msg').filter({hasText:'patch[cheat extended] done:'}).first().waitFor({state:'attached'})
  const report=await log.locator('.modhub-log-msg').evaluateAll(rows=>{
    const lines=rows.map(row=>row.textContent!.trim().split('\n')[0]!)
    const misses=lines.filter(t=>t.includes('cannot find'))
    return {
      result:lines.filter(t=>t.includes('done: [cheat extended]')).map(t=>t.split('] okCount:')[1]),
      passages:misses.map(t=>t.includes('[cheat extended]')?t.match(/ in:\[?([^\]]+)\]?$/)?.[1]:null).sort()
    }
  })
  assert.deepEqual(report,{result:['[18] errorCount:[6]'],
    passages:['FeatsUI','Widgets Bodywriting','Widgets Cafe','Widgets Cafe','Widgets Cafe','Widgets Market','Widgets Text']})
  await log.locator('.customOverlayClose').click()
  await log.waitFor({state:'hidden'})
  // ModHub may add its reload question after the log is already hidden.
  // A click also leaves a fading backdrop briefly. Do not race either
  // transition or answer a different question.
  const confirm=page.locator('#modHubConfirmOverlay')
  await confirm.waitFor({timeout:1000}).catch(error=>{
    if(error.name!=='TimeoutError')throw error
  })
  if(await confirm.isVisible()){
    assert.match(await confirm.innerText(),/模组配置已保存/)
    await confirm.getByRole('button',{name:'稍后重载',exact:true}).click()
    await confirm.waitFor({state:'detached'})
  }
  check('CE upstream warnings retained: 18 patches applied, six text misses and one FeatsUI miss')
}

async function tap(control:Locator,large=true){
  await control.scrollIntoViewIfNeeded()
  if(large){
    const r=await control.evaluate(n=>{
      const b=n.getBoundingClientRect()
      return [b.width,b.height,n.contains(document.elementFromPoint(b.x+b.width/2,b.y+b.height/2))]
    })
    assert.ok(Number(r[0])>=44 && Number(r[1])>=44 && r[2],JSON.stringify(r))
  }
  await control.tap()
}

async function fits(target:Locator){
  const extra=await target.evaluateAll(ns=>ns.filter(n=>n.scrollWidth>n.clientWidth+1)
    .map(n=>[n.id||n.className||n.localName,n.scrollWidth-n.clientWidth]).slice(0,8))
  assert.deepEqual(extra,[])
}

async function state(page:Page){
  return page.evaluate(()=>{
    const v=Reflect.get(window,'SugarCube').State.variables
    return {money:v.money,enabled:v.CE_moneyCheat,rate:v.CE_moneyInMultiplier,
      size:v.CE_wardrobePageSize,icon:v.CE_sideBarIconEnable,sort:v.CE_menuSortEnable}
  })
}

const focused=(control:Locator)=>control.evaluate(n=>n===document.activeElement)
const waitFocus=(control:Locator)=>control.evaluate(n=>new Promise<void>((resolve,reject)=>{
  const limit=performance.now()+2700
  function inspect(){
    if(n===document.activeElement)resolve()
    else if(!n.isConnected || performance.now()>limit)reject(Error('Focus lost: '+(n.id||n.className||n.localName)))
    else requestAnimationFrame(inspect)
  }
  inspect()
}))

export async function checkCheats(page:Page,next:boolean,check:RecordCheck){
  await enterStore(page,'title')
  if(next)await page.setViewportSize(narrow)
  const toggle=page.locator('#ui-bar-toggle')
  const folded=page.locator('#ui-bar.stowed')
  const panel=page.locator(active)
  const area=panel.locator('#customOverlayContent')
  const tab=panel.locator('#overlayTabs button').filter({hasText:'模组作弊'})
  const bar=panel.locator('#cheat_extended_options.CE-two-level-tabs')
  const box=panel.locator('#CE_settingsDiv')
  const icon=page.locator('#story-caption > #mobileStats > input.CE_sideBarIconBtn')
  const entry=(name:string)=>page.locator('#story-caption #overlayButtons button').filter({hasText:new RegExp('^'+name+'$')})
  const show=async(label:string,kind:string)=>{
    if(await folded.count())await toggle.tap()
    await entry(label).tap()
    await page.locator(active+'[data-overlay='+kind+']').waitFor()
    if(next)await page.locator('#passages[data-swn-window='+kind+']').waitFor()
  }
  // CE materializes its optional preferences on first opening this page.
  const initial={money:(await state(page)).money,enabled:false,rate:2,size:20,icon:false,sort:false}
  const preferences=async(on:boolean)=>{
    await show('选项','options')
    await panel.locator('#overlayTabs button[data-translation-key="mods settings"]').tap()
    const settings=area.locator('.CE-options > .settingsGrid')
    const size=settings.locator('input[type=number]')
    await size.waitFor()
    assert.deepEqual(await state(page),{...initial,icon:!on,sort:!on})
    if(on){
      await size.fill('201')
      await size.press('Tab')
      assert.equal((await state(page)).size,200)
      await size.fill('20')
      await size.press('Tab')
      if(next)await fits(settings.locator('select,input[type=number]'))
    }
    for(const text of [/Icon/,/標籤設定|标签设置/]){
      const label=settings.locator('label').filter({hasText:text})
      const control=label.locator('input[type=checkbox]')
      assert.equal(await control.isChecked(),!on)
      await tap(label,next)
      assert.equal(await control.isChecked(),on)
    }
    await tap(settings.locator('button').filter({hasText:/^保存設置$|^保存设置$/}),next)
    await panel.waitFor({state:'hidden'})
    await page.locator('#passages > .passage-out').waitFor({state:'detached'})
    if(next)await waitFocus(entry('选项'))
    assert.deepEqual(await state(page),{...initial,icon:on,sort:on})
    assert.equal(await icon.count(),Number(on))
  }

  await preferences(true)
  await show('作弊','cheats')
  await tab.tap()
  await bar.waitFor()
  const top=bar.locator('.CE-category-bar')
  const choose=async(type:'category'|'tab',id:string)=>{
    const trigger=bar.locator('button[data-'+type+'-id='+id+']')
    await tap(trigger,next)
    await bar.locator('button[data-'+type+'-id='+id+']:is(.CEtabSelected,.CEbuttonBarSelected)').waitFor()
  }
  if(next){
    await top.evaluate(n=>n.scrollIntoView({block:'center',behavior:'instant'}))
    await swipeTabs(top,'left')
    await swipeTabs(top,'right')
    assert.equal(await folded.count(),0)
  }
  await choose('category','money')
  await choose('tab','money')
  const rate=box.locator('#numberslider-input-ce-moneyinmultiplier')
  const change=box.locator('button').filter({hasText:/^收支/})
  const before=await state(page)
  const clicks=await box.evaluateHandle(node=>{
    const count={actions:0}
    node.addEventListener('click',e=>{
      if(e.target instanceof Element && /^收支/.test(e.target.closest('button')?.textContent??''))count.actions++
    },true)
    return count
  })
  await tap(change,next)
  assert.deepEqual(await state(page),{...before,enabled:true})
  await rate.press('ArrowRight')
  assert.deepEqual(await state(page),{...before,enabled:true,rate:2.5})
  await rate.press('ArrowLeft')
  await tap(change,next)
  assert.deepEqual(await state(page),before)
  assert.equal(await clicks.evaluate(v=>v.actions),2)
  await clicks.dispose()
  if(next)await fits(panel.locator('#customOverlayContent,#CE_settingsDiv,.macro-numberslider'))
  check('CE settings 201 → 200 → 20, two native toggles, income 2 → 2.5 → 2, balance unchanged')

  await choose('category','system')
  await choose('tab','featUnlocker')
  const search=box.locator('input[type=text]')
  const filter=box.locator('.dol-section > div > input[type=text] + select')
  const cards=box.locator('.dol-section > .dol-settings')
  assert.equal(await cards.count(),10)
  if(next){
    await fits(box.locator('.dol-section,.dol-settings,.dol-btn'))
    assert.ok((await search.boundingBox())!.width>168)
  }
  await search.tap()
  const old=await search.elementHandle()
  const times=await panel.evaluateHandle(n=>{
    const record={inputs:0,changes:0}
    n.addEventListener('input',e=>{
      if(e.target instanceof HTMLInputElement && e.target.type==='text')record.inputs++
    })
    n.addEventListener('change',e=>{if(e.target instanceof HTMLSelectElement)record.changes++})
    return record
  })
  const word='第一桶金'
  if(next){
    const ime=await page.context().newCDPSession(page)
    try{
      await ime.send('Input.imeSetComposition',{text:'diyi',selectionStart:4,selectionEnd:4})
      assert.ok(await old.evaluate(n=>n.isConnected && n===document.activeElement))
      assert.equal(await cards.count(),10)
      assert.equal(await times.evaluate(v=>v.inputs),0)
      await ime.send('Input.insertText',{text:word})
    }finally{await ime.detach()}
  }else await page.keyboard.insertText(word)
  await cards.filter({hasText:word}).waitFor()
  await page.waitForFunction(n=>!n.isConnected,old)
  await old.dispose()
  assert.equal(await search.inputValue(),word)
  assert.equal(await cards.count(),1)
  if(next)await waitFocus(search)
  assert.equal(await times.evaluate(v=>v.inputs),1)
  assert.equal(await focused(search),next)
  if(next){
    assert.equal(await search.evaluate((n:HTMLInputElement)=>n.selectionStart),4)
    await search.press('ArrowLeft')
    await search.press('Backspace')
    assert.equal(await search.inputValue(),'第一金')
    assert.equal(await search.evaluate((n:HTMLInputElement)=>n.selectionStart),2)
    assert.ok(await focused(search))
  }
  await search.fill('')
  assert.equal(await cards.count(),10)
  await filter.focus()
  await filter.selectOption('locked')
  if(next)await waitFocus(filter)
  assert.equal(await filter.inputValue(),'locked')
  await filter.selectOption('all')
  assert.equal(await times.evaluate(v=>v.changes),2)
  await times.dispose()
  assert.equal(await cards.count(),10)
  check(next?'CE: native IME pre-edit retained, one committed search, caret, selection and long results':
    'CE without Next: original filter replaces and blurs the search field')
  const command=top.locator('button[title*="管理"]')
  const dialog=page.locator('#ui-dialog.open:has(.CE-tab-sorter)')
  const titles=()=>top.locator('button').allTextContents()
  const categories=await titles()
  for(const back of next?['close','escape']:['escape']){
    await tap(command,next)
    const draft=dialog.locator('.CE-tab-manage-add-category input[type=text]')
    await draft.waitFor()
    assert.equal(await draft.inputValue(),'')
    await page.locator('#ui-dialog.open:focus').waitFor()
    if(back==='close')await draft.fill('测试草稿')
    if(next){
      await fits(dialog.locator('#ui-dialog-body,.CE-tab-sorter,.CE-tab-manage-group'))
      assert.equal(await dialog.locator('#ui-dialog-close').getAttribute('aria-label'),'关闭标签页管理')
    }
    if(back==='escape')await page.keyboard.press('Escape')
    else await tap(dialog.locator('#ui-dialog-close'))
    await dialog.waitFor({state:'hidden'})
    if(next){
      await waitFocus(command)
      // The SugarCube shade fades out after returning keyboard focus.
      await page.locator('#ui-overlay').waitFor({state:'hidden'})
      assert.ok(await command.evaluate(n=>{
        const r=n.getBoundingClientRect()
        return n.contains(document.elementFromPoint(r.x+r.width/2,r.y+r.height/2))
      }))
    }
    assert.deepEqual(await titles(),categories)
    assert.deepEqual(await state(page),before)
  }
  await tap(panel.locator('.customOverlayClose'),next)
  await panel.waitFor({state:'hidden'})
  if(next)await waitFocus(entry('作弊'))
  if(!await folded.count())await toggle.tap()
  await icon.waitFor()
  await page.waitForFunction(()=>!document.querySelector('#ui-bar')!.getAnimations().some(a=>a instanceof CSSTransition))
  await tap(icon,next)
  await panel.locator('#customOverlayTitle > #cheat_extended_options.CEtab').waitFor()
  if(next){
    assert.equal(await page.locator('#passages').getAttribute('data-swn-window'),'CEcheatMenu')
    await fits(panel.locator('#customOverlayTitle,#customOverlayContent'))
    await choose('category','system')
    await choose('tab','featUnlocker')
    await page.setViewportSize({width:320,height:420})
    await search.evaluate(n=>n.scrollIntoView({block:'end',behavior:'instant'}))
    await search.tap()
    await page.keyboard.insertText(word)
    await waitFocus(search)
    assert.equal(await cards.count(),1)
    const result=await cards.evaluate((card,word)=>{
      const input=document.activeElement!
      const bounds=card.closest('#customOverlayContent')!.getBoundingClientRect()
      const label=[...card.querySelectorAll('.gold.bold')].find(n=>n.textContent?.includes(word))
      const lines=label?[...label.getClientRects()]:[]
      return input.matches('input[type=text]') && lines.length>0 &&
        [input.getBoundingClientRect(),...lines].every(r=>{
          const hit=document.elementFromPoint(r.left+r.width/2,r.top+r.height/2)
          return r.top>=bounds.top-1 && r.bottom<=bounds.bottom+1 && (input===hit || label?.contains(hit))
        })
    },word)
    assert.ok(result,'The query and the matching title must be visible together')
    check('CE: short viewport retained both the focused query and all lines of the matching title')
    await search.fill('')
    await page.setViewportSize(desktop)
    await fits(panel.locator('#customOverlayTitle,#customOverlayContent'))
  }
  await tap(panel.locator('.CE-close-btn'),next)
  await panel.waitFor({state:'hidden'})
  if(next)await waitFocus(icon)
  if(next)await page.setViewportSize(narrow)
  await preferences(false)
  assert.deepEqual(await state(page),initial)
  check(next?'CE: discarded sorting draft, Escape, touch, direct icon, desktop resize, focus and preferences restored':
    'CE: native sorting dialog, direct icon and preferences restored')
}
