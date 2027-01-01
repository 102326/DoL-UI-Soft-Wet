import assert from 'node:assert/strict'
import type {Page,Locator} from 'playwright'
import {action,checkPointer,checkTabMark,contrast,emptyPicker,field,navigation,one,paint,sliders} from './visual-style.mts'
import {checkPanelAppearance} from './visual-panels.mts'

export const themes=[
  {name:'墨线',well:'0d0f12ff',accent:'潮蓝',ink:'8fc9fcff'},
  {name:'松影',well:'091614ff',accent:'松绿',ink:'8dd5bdff'},
  {name:'暮砂',well:'1a100dff',accent:'浅金',ink:'edc08bff'}
] as const
type Theme=typeof themes[number]
type RecordCheck=(event:string)=>void
type Choose=(item:Locator)=>Promise<void>
const wait=(page:Page)=>page.waitForTimeout(420)

export async function rail(page:Page,show:boolean,choose:Choose){
  const bar=page.locator('#ui-bar')
  if(await bar.evaluate(n=>n.classList.contains('stowed'))===show){
    await choose(page.locator('#ui-bar-toggle'))
    await wait(page)
  }
  assert.equal(await bar.evaluate(n=>n.classList.contains('stowed')),!show)
}

export async function inspectSheet(page:Page,theme:Theme,glass:boolean,choose:Choose,narrow:boolean){
  const dialog=page.locator('dialog.settings[open]')
  await choose(page.locator('#sw-next-settings'))
  const save=dialog.locator('.save')
  await save.waitFor()
  assert.ok((await one(save)).disabled)
  assert.ok((await one(save)).opacity<1)
  const rows=await dialog.locator('.heading > *').evaluateAll(nodes=>nodes.map(n=>{
    const b=n.getBoundingClientRect()
    return [Math.round(b.top+b.height/2),n.scrollWidth-n.clientWidth]
  }))
  assert.equal(rows.length,3)
  assert.ok(rows.every(([y,w])=>Math.abs(y!-rows[0]![0]!)<=1&&w!<=1),'Heading wrap '+JSON.stringify(rows))
  await dialog.getByRole('slider',{name:'正文字号'}).fill(narrow?'120':'100')
  await dialog.getByRole('slider',{name:'按钮大小'}).fill(narrow?'115':'100')
  await choose(dialog.getByText('界面外观',{exact:true}))
  await choose(dialog.getByText(theme.name,{exact:true}))
  await choose(dialog.getByText(theme.accent,{exact:true}))
  const toggle=dialog.getByRole('switch',{name:'Acrylic 玻璃'})
  if(await toggle.isChecked()!==glass)await choose(toggle)
  await wait(page)
  assert.equal(await dialog.getByRole('slider',{name:'玻璃通透度'}).isEnabled(),glass)
  assert.equal(await dialog.locator('.sheet').evaluate(n=>getComputedStyle(n).backdropFilter!=='none'),glass)
  const nav=await paint(dialog.locator('nav button'))
  assert.equal(nav.length,3)
  for(const tab of nav)action(tab,narrow?14:15)
  await checkTabMark(dialog.locator('nav button[aria-pressed=true]'))
  const chosen=nav.filter(n=>n.selected)
  assert.equal(chosen.length,1)
  const current=chosen[0]!
  assert.equal(current.color,theme.ink)
  assert.match(current.shadow,/inset/)
  assert.notEqual(current.fill,nav[0]!.fill)
  const primary=await one(save)
  if(!primary.disabled){
    assert.equal(primary.fill,theme.ink)
    contrast(primary)
    await choose(save)
  }else await choose(dialog.getByText('取消',{exact:true}))
  await dialog.waitFor({state:'hidden'})
  await wait(page)
  assert.equal(await page.evaluate(()=>document.activeElement?.id),'sw-next-settings')
  return {normal:nav[0]!.fill,selected:current.fill}
}

async function checkRail(page:Page,theme:Theme,size:number){
  const launches=await paint(page.locator('#sw-next-settings,#sf-choose:visible'))
  assert.equal(launches.length,await page.locator('#sw-next-settings[data-sf-sole-interface]').count()?1:2)
  const buttons=await paint(page.locator('#startCaption button'))
  assert.equal(buttons.length,4)
  for(const n of [...launches,...buttons]){
    navigation(n,size)
    assert.ok(Math.abs(n.height-launches[0]!.height)<=1)
  }
  for(const n of launches)assert.equal(n.color,theme.ink)
  assert.equal(launches[0]!.width,buttons[0]!.width)
  assert.ok(buttons[1]!.y>=buttons[0]!.y+buttons[0]!.height+4)
  assert.ok(buttons[2]!.x>=buttons[1]!.x+buttons[1]!.width+4)
  assert.ok(buttons[3]!.y>=buttons[2]!.y+buttons[2]!.height+4)
  for(const n of launches)assert.equal(n.x,buttons[0]!.x)
}

async function inspectTitle(page:Page,choose:Choose,theme:Theme,size:number,normal:string,selected:string,pointer:boolean){
  const root=page.locator('#passage-start:not(.passage-out) #settingsStart')
  const modes=root.locator('#startOptions > .containerStart:first-child button')
  const alternatives=root.locator('#startOptions > .containerStart:nth-of-type(2) button')
  const primary=root.locator('#settingsExit button')
  const name=root.locator('#textbox-savename')
  const measure=async(index:number)=>{
    const samples=await paint(modes)
    assert.equal(samples.length,3)
    for(const [i,n] of samples.entries()){
      action(n,size)
      assert.equal(n.selected,index===i)
      assert.equal(n.fill,n.selected?selected:normal)
      if(n.selected){
        assert.match(n.shadow,/inset/)
        assert.equal(n.color,theme.ink)
      }
      if(i){
        const prior=samples[i-1]!
        assert.ok(Math.abs(prior.y-n.y)<1&&n.x-prior.x-prior.width>=4)
      }
    }
  }
  await measure(0)
  const actions=await paint(alternatives)
  assert.equal(actions.length,4)
  for(const n of actions){
    action(n,size)
    assert.equal(n.fill,normal)
  }
  const start=await one(primary)
  action(start,size)
  assert.equal(start.fill,theme.ink)
  field(await one(name),theme.well)
  if(pointer)await checkPointer(page,modes.nth(1),theme.ink)
  await choose(modes.nth(1))
  await wait(page)
  await measure(1)
  await choose(modes.nth(2))
  await wait(page)
  await measure(2)
  await choose(modes.first())
  await wait(page)
  await measure(0)
}

async function checkOptions(page:Page,choose:Choose,theme:Theme,size:number,normal:string,selected:string,deep:boolean){
  const entry=page.locator('#startCaption button').filter({hasText:/^选项$/})
  await choose(entry)
  const panel=page.locator('#passages[data-swn-window=options] #customOverlay')
  await panel.waitFor()
  const tabs=panel.locator('#overlayTabs > button')
  const content=panel.locator('#customOverlayContent')
  const close=panel.locator('.customOverlayClose')
  for(const title of deep?['通用','主题','性能','高级','信息','模组设置']:['通用','主题','性能']){
    const tab=tabs.filter({hasText:new RegExp('^'+title+'$')})
    if(!await tab.evaluate(n=>n.classList.contains('tab-selected')))await choose(tab)
    await wait(page)
    const row=await paint(tabs)
    assert.equal(row.length,6)
    assert.equal(row.filter(n=>n.selected).length,1)
    for(const n of row){
      action(n,size)
      assert.equal(n.fill,n.selected?selected:normal,title+' tab background')
      if(n.selected)assert.equal(n.color,theme.ink)
    }
    const overflow=await content.evaluate(n=>n.scrollWidth-n.clientWidth)
    assert.ok(overflow<=1,title+' horizontal overflow '+overflow)
    if(title==='通用'||title==='主题'){
      const defaults=await paint(content.locator(':scope > .settingsGrid:first-child button'))
      assert.equal(defaults.length,2)
      for(const n of defaults){
        action(n,size)
        assert.equal(n.fill,normal)
      }
      const [first,second]=defaults
      assert.ok(second!.x>=first!.x+first!.width+4||second!.y>=first!.y+first!.height+4)
      const fields=await paint(content.locator(':scope > .settingsGrid select.macro-listbox'))
      assert.ok(fields.length)
      for(const item of fields)field(item,theme.well)
    }
    if(title==='通用')assert.equal(await content.locator(':scope > button.link-internal.macro-button').count(),0)
    if(title==='通用'||title==='主题'||title==='性能'||title==='高级'){
      const dots=await paint(content.locator('input[type=checkbox],input[type=radio]'))
      assert.ok(dots.length)
      for(const n of dots){
        assert.equal(n.accent,theme.ink)
        assert.ok(n.width>=18&&n.height>=18&&n.label>=44,title+' check/radio label '+JSON.stringify(n))
      }
    }
    if(title==='性能'||title==='高级'){
      await sliders(content.locator('.macro-numberslider > input[type=range]'),theme.ink)
    }
    if(title==='模组设置'){
      const maple=await paint(content.locator('.maplebirch-options-actions button'))
      assert.equal(maple.length,3)
      for(const n of maple)action(n,size)
      field(await one(content.locator('#lanListbox-optionsmaplebirchmodhint')),theme.well)
    }
  }
  await choose(close)
  await panel.waitFor({state:'hidden'})
  await wait(page)
  assert.ok(await entry.evaluate(n=>n.matches(':focus')))
}

async function checkOpeningForms(page:Page,choose:Choose,theme:Theme){
  const settings=page.locator('dialog.settings[open]')
  const change=async (font:number,controls:number)=>{
    await rail(page,true,choose)
    await choose(page.locator('#sw-next-settings'))
    await settings.getByRole('slider',{name:'正文字号'}).fill(String(font))
    await settings.getByRole('slider',{name:'按钮大小'}).fill(String(controls))
    await choose(settings.locator('.save'))
    await settings.waitFor({state:'hidden'})
    await rail(page,false,choose)
    await wait(page)
  }
  await change(150,140)
  const box=page.locator('#settingsDiv')
  for(const label of ['角色创建','成就加成','导出/导入设置']){
    await choose(page.locator('#startOptions > .containerStart button').filter({hasText:label}))
    await wait(page)
    const issues=await box.evaluate(root=>[...root.querySelectorAll(
      'input,select,textarea,button,.settingsGrid,.settingsToggleItem,.settingsToggleItemWide,.macro-numberslider'
    )].filter(n=>{
      const b=n.getBoundingClientRect()
      return b.width&&(b.x<0||b.right>innerWidth+1||n.scrollWidth>n.clientWidth+1)
    }).map(n=>n.id||n.className||n.localName))
    assert.deepEqual(issues,[],label+' controls fit at 320px')
    if(label==='角色创建'){
      const items=await paint(box.locator('input[type=radio],input[type=range],input[type=checkbox]'))
      assert.ok(items.length>10)
      for(const n of items)assert.equal(n.accent,theme.ink)
      await sliders(box.locator('.macro-numberslider > input[type=range]'),theme.ink)
    }else if(label==='成就加成')field(await one(box.locator('#listbox--upgradenameid')),theme.well)
    else{
      // Thalia's APK omits the desktop file chooser and file export.
      // Both variants still have the code textarea and external import.
      const apk=await page.evaluate(()=>Reflect.get(window,'cordova')?.platformId==='android')
      const picker=box.locator('#saveImport')
      assert.equal(await picker.count(),apk?0:1)
      if(!apk){
        field(await one(picker),theme.well)
        await emptyPicker(picker)
      }
      field(await one(box.locator('#settingsDataInput')),theme.well)
      assert.equal(await box.locator('#LoadExternalExportFile').count(),1)
      const actions=await paint(box.locator('.settings-intro > input[type=button]'))
      assert.equal(actions.length,apk?7:8)
      for(const n of actions)action(n,22.4)
    }
  }
  await change(120,115)
}

// Start on the unmodified title with ModHub installed. Use the real settings
// for every preview, save and return. The caller owns the disposable profile.
export async function checkTitleAppearance(page:Page,check:RecordCheck){
  const touch=await page.evaluate(()=>matchMedia('(pointer:coarse)').matches)
  const choose:Choose=async n=>{
    if(touch)await n.tap()
    else{
      await n.click()
      // Resting colors exclude the pointer left on a newly selected tab.
      await page.mouse.move(1,1)
    }
  }
  const seen=new Set<string>()
  let panelFill=''
  for(const [i,theme] of themes.entries()){
    for(const narrow of [false,true]){
      const glass=(i%2===0)!==narrow
      const width=narrow?320:1280,height=narrow?700:800
      await page.setViewportSize({width,height})
      await wait(page)
      await rail(page,true,choose)
      const {normal,selected}=await inspectSheet(page,theme,glass,choose,narrow)
      if(!narrow){
        assert.ok(!seen.has(normal),'Repeated palette')
        seen.add(normal)
      }
      const size=narrow?18.4:16
      panelFill=normal
      await checkRail(page,theme,size)
      await checkOptions(page,choose,theme,size,normal,selected,i===0)
      if(narrow)await rail(page,false,choose)
      await inspectTitle(page,choose,theme,size,normal,selected,!touch&&!narrow)
      check('Title, rail and settings · '+theme.name+' '+width+'×'+height+' glass '+glass+
        ', button '+size+'px, '+normal+'/'+selected+', accent '+theme.ink)
    }
  }
  await checkOpeningForms(page,choose,themes[2])
  check('Character setup, achievements and transfer fit at 320px, 150% text and 140% controls')
  await choose(page.locator('#settingsExit button').filter({hasText:/开始游戏[！!]$/}))
  await page.locator('#passage-start2').waitFor()
  await page.setViewportSize({width:1280,height:800})
  await wait(page)
  await rail(page,true,choose)
  await checkRestart(page,18.4,choose)
  check('Start2 · restart visible and distinct, left untouched')
  await checkPanelAppearance(page,choose,themes[2],check,panelFill)
}

// Restart exists only after entering the game. Inspect the control without
// activating it; the caller owns the restart and the fresh title.
async function checkRestart(page:Page,size:number,choose:Choose){
  await choose(page.locator('#overlayButtons button').filter({hasText:/^选项$/}))
  const panel=page.locator('#passages[data-swn-window=options] #customOverlay')
  await panel.waitFor()
  const tab=panel.locator('#overlayTabs > button').filter({hasText:'通用'})
  if(!await tab.evaluate(n=>n.classList.contains('tab-selected')))await choose(tab)
  await wait(page)
  const restart=await one(panel.locator('#customOverlayContent > button.link-internal.macro-button').filter({hasText:'重启游戏'}))
  action(restart,size)
  assert.equal(restart.color,'ffb0a8ff')
  await choose(panel.locator('.customOverlayClose'))
  await panel.waitFor({state:'hidden'})
}
