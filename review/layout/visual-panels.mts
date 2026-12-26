import assert from 'node:assert/strict'
import type {Locator,Page} from 'playwright'
import {action,emptyPicker,field,one,paint} from './visual-style.mts'

// The visual route ends at Start2, with the sand palette and large
// controls. Inspect existing panels without entering notes, saves or cloud data.
export async function checkPanelAppearance(p:Page,choose:(l:Locator)=>Promise<void>,
  theme:{well:string;ink:string},record:(s:string)=>void,normal:string){
  const entries=[
    ['存档','saves',3],['日志','journal',2],['统计','statistics',3],['属性','characteristics',1],
    ['社交','social',1],['特质','traits',1],['成就','feats',1]
  ] as const
  const panel=p.locator('#customOverlayContainer:not(.hidden) #customOverlay')
  const body=panel.locator('#customOverlayContent')
  const tabs=panel.locator('#overlayTabs > button')
  const close=panel.locator('.customOverlayClose')
  const resize=async(width:number)=>{
    await p.setViewportSize({width,height:width===320?700:800})
    await p.waitForTimeout(420)
  }
  for(const [label,kind,count] of entries){
    const via=p.locator('#overlayButtons button').filter({hasText:new RegExp('^'+label+'$')})
    await choose(via)
    await panel.waitFor()
    await resize(320)
    assert.equal(await p.locator('#passages').getAttribute('data-swn-window'),kind,label)
    assert.equal(await tabs.count(),count,label)
    const gap=await panel.evaluate(n=>{
      const footer=n.parentElement!.parentElement!.querySelector(':scope > #gameVersionDisplay2')
      if(!footer?.getClientRects().length)return null
      return footer.getBoundingClientRect().top-n.getBoundingClientRect().bottom
    })
    assert.ok(gap!==null && gap>=1,label+' · version line clearance '+gap)
    for(let i=0;i<count;i++){
      if(!await tabs.nth(i).evaluate(n=>n.classList.contains('tab-selected'))){
        await choose(tabs.nth(i))
        await p.waitForTimeout(400)
      }
      if(kind==='saves'&&i===0){
        const card=body.locator('[data-swn-saves]')
        await card.locator('.swn-create').waitFor()
        for(const item of await paint(card.locator('input,select')))field(item,theme.well)
        for(const item of await paint(card.locator('button')))action(item,18.4)
        const heights=(await paint(card.locator('article.empty'))).map(s=>s.height)
        assert.ok(heights.length>=10 && heights.every(h=>h>=44&&h<=68),JSON.stringify(heights))
        assert.ok(await body.evaluate(n=>n.scrollWidth-n.clientWidth<=1),'narrow card panel')
        await choose(card.getByRole('button',{name:'原始布局'}))
        await body.locator('#saves-list-container .saveGroup').first().waitFor()
      }
      const row=await paint(tabs)
      assert.equal(row.length,count)
      for(const [index,n] of row.entries()){
        action(n,18.4)
        assert.equal(n.selected,i===index)
        if(n.selected)assert.equal(n.color,theme.ink)
        else assert.equal(n.fill,normal)
      }
      const x=await one(close)
      assert.ok(x.width>=44&&x.height>=44&&x.x+x.width<=320,kind+' close')
      const overflow=await body.evaluate(n=>n.scrollWidth-n.clientWidth)
      assert.ok(overflow<=1,kind+' '+i+' overflow '+overflow)
      const buttons=await paint(body.locator('button,input[type=button],summary.journal'))
      for(const item of buttons){
        action(item,18.4)
        if(item.color!=='ffb0a8ff')assert.equal(item.fill,normal,kind+' default fill')
      }
      const fields=await paint(body.locator('textarea,select,input:is([type=number],[type=text],[type=file],[type=password])'))
      for(const item of fields)field(item,theme.well)
      const checks=await paint(body.locator('input[type=radio],input[type=checkbox]'))
      for(const n of checks){
        assert.equal(n.accent,theme.ink)
        assert.ok(n.label>=44&&n.width>=18&&n.height>=18,kind+' label '+JSON.stringify(n))
      }
      if(kind==='saves'){
        if(i===0){
          const slots=body.locator('#saves-list-container > .savesListRow:has(> button.deleteButton:disabled)')
          assert.ok(await slots.count()>=10)
          assert.ok((await paint(slots)).every(s=>s.height>=44&&s.height<=68),'empty slot placeholders')
          assert.equal((await one(body.locator('.saves-clear'))).color,'ffb0a8ff')
          assert.ok(checks.length>=3&&fields.length>=2)
        }else if(i===1){
          assert.equal(await body.locator('#saveDataInput:visible').count(),1)
          const picker=body.locator('input#saveImport[type=file]:visible')
          if(await picker.count())await emptyPicker(picker)
          assert.ok(buttons.length>=5)
        }else assert.ok(buttons.length>=8&&fields.length>=4)
      }
      if(kind==='journal')assert.ok(i===0?buttons.length>=2:buttons.length===1&&fields.length===1&&checks.length===1)
      if(kind==='feats')assert.ok(fields.length===2&&checks.length>=3)
      if(kind==='statistics'&&i===1)assert.equal(checks.length,1)
    }
    await resize(1280)
    await choose(close)
    await panel.waitFor({state:'hidden'})
    await p.waitForTimeout(100)
    assert.ok(await via.evaluate(n=>n.matches(':focus')),kind+' focus')
    record('Start2 · '+label+' × '+count+' at 320px · tabs, controls, close and return')
  }
}
