import assert from 'node:assert/strict'
import type {Page,Locator} from 'playwright'
import {enterStore} from './native-clothes.mts'
import {action,field,one,paint,sliders} from './visual-style.mts'
import {checkManagementAppearance} from './visual-management.mts'

const narrow={width:320,height:700}
const desktop={width:1280,height:800}
const settle=(p:Page)=>p.waitForTimeout(410)
const size=18.4
type Colors=Awaited<ReturnType<typeof checkManagementAppearance>>

async function buttons(nodes:Locator,c:Colors){
  const samples=await paint(nodes)
  assert.ok(samples.length,String(nodes))
  for(const s of samples){
    action(s,size)
    assert.equal(s.fill,c.normal)
  }
}
async function checks(nodes:Locator,c:Colors){
  const samples=await paint(nodes)
  assert.ok(samples.length,String(nodes))
  for(const s of samples){
    assert.equal(s.accent,c.ink)
    assert.ok(s.width>=18&&s.height>=18&&s.label>=44,JSON.stringify(s))
  }
}
async function fits(node:Locator){
  const overflow=await node.evaluateAll(ns=>ns.filter(n=>n.scrollWidth>n.clientWidth+1).map(n=>n.className))
  assert.deepEqual(overflow,[],String(node))
}

export async function checkPartnerAppearance(p:Page,report:(msg:string)=>void,intermediateWidths:number[]=[]){
  const c=await checkManagementAppearance(p,report)
  await enterStore(p,'title')
  const panel=p.locator('#customOverlayContainer:not(.hidden) #customOverlay')
  const area=panel.locator('#customOverlayContent')
  const tabs=panel.locator('#overlayTabs')
  const tap=async (n:Locator)=>{
    await n.tap()
    await settle(p)
  }
  const resize=async (size:typeof narrow)=>{
    await p.setViewportSize(size)
    await settle(p)
  }
  const show=async (label:string)=>{
    if(await p.locator('#ui-bar.stowed').count())await tap(p.locator('#ui-bar-toggle'))
    await tap(p.locator('#overlayButtons button').filter({hasText:new RegExp('^'+label+'$')}))
    await panel.waitFor()
  }
  const closed=async ()=>{
    await panel.waitFor({state:'hidden'})
    await p.locator('#passages > .passage-out').waitFor({state:'detached'})
  }
  const close=async ()=>{
    await tap(panel.locator('.customOverlayClose'))
    await closed()
  }
  const mods=()=>tap(tabs.locator('button[data-translation-key="mods settings"]'))
  const ce=area.locator('.CE-options > .settingsGrid')
  const select=ce.locator('label').filter({hasText:/標籤設定|标签设置/})
  const hint=area.locator('#lanListbox-optionsmaplebirchmodhint')
  async function preferences(enable:boolean){
    if(!await hint.isVisible())await tap(area.locator('details:has(#lanListbox-optionsmaplebirchmodhint) > summary'))
    const current=enable?'禁用':'桌面端'
    assert.equal(await hint.locator('option:checked').innerText(),current)
    await hint.selectOption({label:enable?'桌面端':'禁用'})
    assert.equal(await select.locator('input[type=checkbox]').isChecked(),!enable)
    await tap(select)
    await tap(ce.locator('button').filter({hasText:/^保存設置$|^保存设置$/}))
    await closed()
  }

  await show('选项')
  await tap(tabs.locator('button').filter({hasText:'性能'}))
  const avatar=area.locator('details.journal:has(input[name=avatar_radio_Avery])')
  const heading=avatar.locator(':scope > summary')
  if(!await avatar.evaluate(n=>n.hasAttribute('open')))await tap(heading)
  await resize(narrow)
  const head=await one(heading)
  assert.ok(head.height>=44&&head.radius==='10px')
  assert.equal(head.fill,c.selected)
  await checks(avatar.locator('input[name=avatar_radio_Avery]'),c)
  await fits(area)
  report('NPC Avatars · selected appearance group and original radios at 320px')
  await mods()
  await ce.waitFor()
  await checks(ce.locator('input[type=checkbox]'),c)
  await buttons(ce.locator('button'),c)
  for(const f of await paint(ce.locator('select,input[type=number]')))field(f,c.well)
  await checks(area.locator('details > .settingsGrid input[type=checkbox][id^=checkbox-optionsmaplebirch]'),c)
  await fits(area)
  await resize(desktop)
  await preferences(true)

  await show('枯木逢春')
  const search=area.locator('#deadwood-reblooms-guide-search')
  const links=area.locator('nav.deadwood-reblooms-guide-contents')
  await links.waitFor()
  await resize(narrow)
  field(await one(search.locator('input')),c.well)
  await buttons(search.locator('button'),c)
  const chapters=await paint(links.locator('li > a'))
  assert.equal(chapters.length,23)
  for(const s of chapters)action(s,size)
  const boxes=links.locator('li > a + input[data-guide-module][type=checkbox]')
  const choices=await paint(boxes)
  assert.equal(choices.length,21)
  assert.ok(choices.every(b=>b.width>=44&&b.height>=44&&b.accent===c.ink))
  assert.ok(await boxes.evaluateAll(ns=>ns.every(n=>{
    const link=n.previousElementSibling!
    return link.getBoundingClientRect().right<n.getBoundingClientRect().left&&n.hasAttribute('aria-label')
  })))
  await fits(area)
  await resize(desktop)
  await close()
  report('Deadwood · filter, 23 original links and 21 distinct module checkboxes')

  await show('作弊')
  await tap(tabs.locator('button[data-translation-key="mods cheats"]'))
  const bar=panel.locator('#cheat_extended_options.CE-two-level-tabs')
  const settings=area.locator('#CE_settingsDiv')
  const selectTab=async (category:string,tab:string)=>{
    await tap(bar.locator('button[data-category-id="'+category+'"]'))
    await tap(bar.locator('button[data-tab-id="'+tab+'"]'))
  }
  await selectTab('money','money')
  await resize(narrow)
  const extras=area.locator('#cheatsShown > .settingsGrid')
  // Expand the console just to check the form. Leave all commands untouched.
  const tools=extras.locator('#ConsoleCheat > details.JSCheatConsole')
  const fold=tools.locator(':scope > summary')
  assert.equal(await tools.evaluate(n=>n.hasAttribute('open')),false)
  await tap(fold)
  assert.ok((await one(fold)).height>=44)
  field(await one(tools.locator('#textbox--maplebirch-js-cheat-console')),c.well)
  await buttons(tools.locator('.input-row > button'),c)
  await tap(fold)
  const date=extras.locator('.maplebirch-time-travel')
  const fields=await paint(date.locator('input[type=number]'))
  assert.equal(fields.length,5)
  for(const f of fields)field(f,c.well)
  await buttons(date.locator('.maplebirch-time-travel-actions > button'),c)
  const steps=extras.locator('.numberStepperGroup.three-buttons')
  const arrows=await paint(steps.locator(':scope > button.numberStepper'))
  assert.ok(arrows.length>16&&arrows.some(b=>b.disabled))
  for(const b of arrows){
    assert.ok(b.width>=44&&b.height>=44,JSON.stringify(b))
    assert.equal(b.fill,c.normal)
    if(b.disabled)assert.ok(b.opacity<1)
  }
  const checkColumns=async()=>{
    await fits(steps)
    await fits(steps.locator(':scope > .titlePercentage'))
    await fits(date.locator('.maplebirch-time-travel-form'))
    await fits(area.locator('#cheatsShown'))
    await fits(area)
  }
  await checkColumns()
  for(const width of [390,...intermediateWidths,desktop.width]){
    await resize({width,height:800})
    await checkColumns()
  }
  await resize(narrow)
  report('Mod forms · empty console, date, and uncut values in four- and six-arrow rows')
  for(const strip of ['.CE-category-bar','.CE-subtab-bar']){
    const row=bar.locator(strip)
    const all=await paint(row.locator(':scope > button'))
    assert.ok(all.length>=5)
    for(const s of all)action(s,16)
    const current=await one(row.locator(':scope > button:is(.CEtabSelected,.CEbuttonBarSelected)'))
    assert.equal(current.fill,c.selected)
    assert.equal(current.color,c.ink)
    assert.match(current.shadow,/inset/)
  }
  await buttons(settings.locator('.dol-btn > button'),c)
  const multipliers=settings.locator('#numberslider-input-ce-moneyinmultiplier, #numberslider-input-ce-moneyoutmultiplier')
  assert.equal(await multipliers.filter({visible:true}).count(),2)
  await sliders(multipliers,c.ink)
  await selectTab('system','featUnlocker')
  for(const selector of ['input[type=text]','select'])field(await one(settings.locator(selector)),c.well)
  // Read-only inspection. Do not run either batch command.
  const bulk=await paint(settings.locator('.dol-section > .dol-btn > button'))
  assert.equal(bulk.length,2)
  for(const s of bulk){
    action(s,size)
    assert.equal(s.color,'ffb0a8ff')
  }
  const pager=await paint(settings.locator('.dol-section > div:has(> span.dol-desc + button) > button'))
  assert.equal(pager.length,2)
  assert.ok(pager[0]!.disabled&&!pager[1]!.disabled)
  for(const s of pager){
    action(s,size)
    assert.ok(s.width>=s.size*3&&s.height<=50)
  }
  await fits(settings)
  const command=bar.locator('.CE-category-bar button[title*="管理"]')
  await tap(command)
  const dialog=p.locator('#ui-dialog.open:has(.CE-tab-sorter)')
  const draft=dialog.locator('.CE-tab-manage-add-category')
  await draft.waitFor()
  field(await one(draft.locator('input[type=text]')),c.well)
  await buttons(draft.locator('button'),c)
  const sample=await one(dialog.locator('.CE-tab-manage-category-row input[type=checkbox]').first())
  assert.equal(sample.accent,c.ink)
  assert.ok(sample.width>=18&&sample.height>=18)
  await fits(dialog)
  await tap(dialog.locator('#ui-dialog-close'))
  await dialog.waitFor({state:'hidden'})
  await p.locator('#ui-overlay').waitFor({state:'hidden'})
  assert.ok(await command.evaluate(n=>n.matches(':focus')))
  await resize(desktop)
  await close()
  await show('选项')
  await mods()
  await preferences(false)
  assert.equal(await p.locator('.error').count(),0)
  report('Cheat Extended · preferences, two tab strips, range, search, filter and nested editor with focus restored')
}
