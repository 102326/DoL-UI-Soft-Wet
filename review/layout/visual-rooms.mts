import assert from 'node:assert/strict'
import type {Locator,Page} from 'playwright'
import {bedroom} from './native-clothes.mts'
import {once} from './save-cycle.mts'
import {action,contrast,field,navigation,one,paint} from './visual-style.mts'
import {inspectSheet,rail,themes} from './visual-title.mts'
import {watchResizeErrors} from './resize-check.mts'
import {checkMeterPaint} from './status-meters.mts'

const tap=(l:Locator)=>l.tap()
const wait=(page:Page)=>page.waitForTimeout(420)
const root='#passages > .passage:not(.passage-out) > #passage-content'

async function fits(p:Page){
  const spills=await p.locator(root).evaluate(body=>{
    const errors:string[]=[]
    if(document.documentElement.scrollWidth>innerWidth+1)errors.push('document')
    for(const el of body.querySelectorAll('button,.settingsGrid,.settingsToggleItem,.settingsToggleItemWide,.gridItem,.traitCategory,.saveHair,.numberStepperGroup')){
      if(!el.getClientRects().length||getComputedStyle(el).visibility==='hidden')continue
      const r=el.getBoundingClientRect()
      if(r.left< -1||r.right>innerWidth+1||el.scrollWidth>el.clientWidth+1)errors.push(el.id||el.className)
    }
    for(const row of body.querySelectorAll('.settingsGrid .settingsToggleItemWide,#hairDescription > .no-numberify')){
      for(const node of row.childNodes){
        if(node.nodeType===3&&node.textContent?.trim()==='|'&&node.previousSibling instanceof Element&&
          node.nextSibling instanceof Element&&node.previousSibling.matches('label,a')&&node.nextSibling.matches('label,a'))
          errors.push('divider in '+row.className)
      }
    }
    return errors
  })
  assert.deepEqual(spills,[])
}

async function buttons(group:Locator,count:number,selected:number,ink:string,size:number){
  const list=await paint(group)
  assert.equal(list.length,count,String(group))
  for(const [i,s] of list.entries()){
    action(s,size)
    assert.equal(s.color===ink,i===selected,String(group)+' tab '+i)
    for(const previous of list.slice(0,i)){
      const dx=Math.min(previous.x+previous.width,s.x+s.width)-Math.max(previous.x,s.x)
      const dy=Math.min(previous.y+previous.height,s.y+s.height)-Math.max(previous.y,s.y)
      assert.ok(dx<=1||dy<=1,'tabs overlap')
    }
  }
}
async function hit(node:Locator){
  const status=await node.evaluate(n=>{
    n.scrollIntoView({block:'center',behavior:'instant'})
    const r=n.getBoundingClientRect()
    const el=document.elementFromPoint(r.left+r.width/2,r.top+r.height/2)
    return n.contains(el)?'ok':el?.tagName+'#'+el?.id
  })
  assert.equal(status,'ok',String(node)+' blocked by '+status)
}

async function checkNpc(p:Page,narrow:boolean,well:string){
  field(await one(p.locator('#listbox--npcid')),well)
  const box=p.locator('#maplebirchNPCHairStyleOptions')
  const selects=await paint(box.locator('select.macro-lanListbox'))
  assert.ok(selects.length>=2)
  for(const select of selects)field(select,well)
  const group=box.locator('.numberStepperGroup').first()
  const parts=group.locator('button.numberStepper:visible')
  const steps=await paint(parts)
  assert.equal(steps.length,narrow?4:6)
  for(const [i,s] of steps.entries()){
    assert.ok(s.width>=44&&s.height>=44&&s.overflow<=1)
    await hit(parts.nth(i))
  }
}

// A text node or a native tooltip can precede the marker in the DOM.
async function checkRadioGroup(p:Page,prefix:string,count:number,ink:string){
  const items=p.locator('#settingsDiv label:has(> input[type=radio][id^="'+prefix+'"])')
  const labels=await paint(items)
  const inputs=await paint(items.locator('input'))
  assert.equal(inputs.length,count,prefix)
  for(const [i,r] of inputs.entries()){
    const l=labels[i]!
    assert.ok(l.height>=44&&l.overflow<=1&&Math.abs(r.x-l.x-4)<1&&r.y>=l.y&&r.y-l.y<20,
      prefix+' '+JSON.stringify({height:l.height,overflow:l.overflow,dx:r.x-l.x,dy:r.y-l.y}))
    assert.equal(r.accent,ink)
  }
  if(prefix==='radiovar-namednpcpreset-'){
    assert.equal(await items.locator('input:checked').count(),1)
    assert.equal(new Set(labels.map(l=>l.fill)).size,2,'Distinct selected NPC preset')
  }
  await hit(items.last())
}

async function checkGeneralFields(p:Page,ink:string){
  await checkRadioGroup(p,'radiobutton-settingsskillcheckstyle-',3,ink)
  await checkRadioGroup(p,'radiobutton-settingsmultiplewardrobes-',2,ink)
  const skill=p.locator('#settingsDiv .settingsToggleItem:has(> label > #radiobutton-settingsskillcheckstyle-0)')
  const help=skill.locator(':scope > span.gold + mouse.tooltip.linkBlue')
  const hint=await one(help)
  const label=await one(skill.locator('label:has(> #checkbox-settingsblindstatsenabled) > mouse.tooltip.linkBlue'))
  assert.equal(hint.color,ink)
  assert.equal(label.color,ink)
  assert.ok(hint.width>=44 && hint.height>=44 && label.label>=44)
  await hit(help)
  const track=await one(p.locator('#numberslider-input-settingsalluremodifier'))
  const value=await one(p.locator('#numberslider-value-settingsalluremodifier'))
  assert.ok(track.width>=90 && track.height>=44 && value.x>=track.x+track.width)
  assert.ok(Math.abs(track.y+track.height/2-value.y-value.height/2)<1)
  assert.equal(value.color,ink)
}

async function checkGroupControls(p:Page,ink:string,size:number){
  const box=p.locator('#checkbox-settingsgranularbeastcontrol')
  const check=await one(box)
  assert.ok(check.width>=18 && check.height>=18 && check.label>=44)
  assert.equal(check.accent,ink)
  await hit(box)
  const actionButton=p.locator('#subsectionDiv .settingsToggleButton > button:visible')
  action(await one(actionButton),size)
  await hit(actionButton)
}

async function hair(p:Page,narrow:boolean,ink:string,well:string,size:number){
  const mirror=p.locator('#mirror')
  const tabs=mirror.locator('#hairContainer > .containerHeader button')
  const show=mirror.locator('a').filter({hasText:'显示人体模型'})
  const hide=mirror.locator('a').filter({hasText:'隐藏人体模型'})
  const originalText=await show.isVisible()
  async function mode(text:boolean,index:number){
    const switcher=text?hide:show
    if(await switcher.isVisible()){
      await once(switcher)
      await wait(p)
    }
    assert.ok(await (text?show:hide).isVisible())
    // The game returns to sides when the mannequin setting changes.
    if(index===1&&!await mirror.locator('.gridItem[id^=hairGrid-fringetype-]').count()){
      await once(tabs.filter({hasText:'刘海'}))
      await wait(p)
    }
    await buttons(tabs,4,index,ink,size)
    const links=mirror.locator('#hairDescription > .no-numberify')
    assert.equal((await links.innerText()).includes('|'),false)
  }
  for(const [index,tab] of ['侧发','刘海','存档','过滤'].entries()){
    if(index)await once(tabs.filter({hasText:tab}))
    await wait(p)
    await buttons(tabs,4,index,ink,size)
    await fits(p)
    if(index<2){
      // Thalia redraws the fringe entries inside the original #hairGridSides.
      const grid=mirror.locator('#hairContainerElements > .hairGrid')
      const cards=grid.locator('.gridItem[id^=hairGrid-'+(index?'fringetype':'hairtype')+'-]')
      await mode(true,index)
      assert.equal(await grid.locator('canvas').count(),0)
      const plain=await paint(cards)
      assert.ok(plain.length>14&&plain.every(s=>s.height>=44&&s.overflow<=1&&s.radius==='12px'))
      assert.equal((await one(grid.locator('.selectedHair'))).color,ink)
      await hit(cards.first())
      await hit(cards.last())
      await mode(false,index)
      assert.equal(await cards.locator('canvas.hairstyleMannequin').count(),await cards.count())
      const geometry=await cards.evaluateAll(nodes=>nodes.map(n=>{
        const r=n.getBoundingClientRect(),c=n.querySelector('canvas')!.getBoundingClientRect()
        return {x:r.left,ok:Math.abs(c.width-100)<1&&Math.abs(c.height-100)<1&&c.left>=r.left&&c.right<=r.right&&c.bottom<=r.bottom}
      }))
      assert.ok(geometry.length>=2&&geometry.every(g=>g.ok),'Hairstyle preview size or clipping')
      const columns=new Set(geometry.map(g=>Math.round(g.x))).size
      assert.ok(narrow?columns===2:columns>=4,'Hairstyle columns '+columns)
      await hit(cards.first())
      assert.equal((await one(grid.locator('.selectedHair'))).color,ink)
      await mode(originalText,index)
    }else if(index===2)field(await one(mirror.locator('#textbox--hairstylename')),well)
    else assert.ok(await mirror.locator('.traitCategory:visible').count()>1)
  }
}

// The title form, sidebar Options overlay and the in-game Settings passage
// have separate lifecycles. Cover the two passage forms here, without
// applying game settings or saving a character's appearance.
export async function checkRoomAppearance(p:Page,record:(msg:string)=>void,fixedTablet=false){
  const resizes=await watchResizeErrors(p)
  const live=p.locator(root)
  async function act(node:Locator){await once(node);await wait(p)}
  async function view(narrow:boolean){
    if(fixedTablet)assert.ok(await p.evaluate(()=>innerWidth>=1000&&visualViewport?.scale===1))
    else await p.setViewportSize({width:narrow?320:1280,height:narrow?700:800})
    await wait(p)
    await rail(p,!narrow,tap)
  }
  async function home(){
    await p.evaluate(()=>{Reflect.get(window,'SugarCube').Engine.play('Bedroom')})
    await p.locator('#passage-bedroom:not(.passage-out)').waitFor()
    await wait(p)
  }
  await view(false)
  const start=p.locator('#startOptions > .containerStart button')
  await act(start.filter({hasText:'自定义'}))
  await act(start.filter({hasText:'游戏设置'}))
  // The size-limits subsection is available only after starting the game.
  await buttons(p.locator('#startTabSettings #containerStart button'),6,0,themes[0].ink,16)
  await fits(p)
  await act(start.filter({hasText:/^基础$/}))
  await bedroom(p)
  await wait(p)
  record('Custom start · native settings tabs and return to Basic')
  const navigationItems=p.locator('#overlayButtons button,#CE_Toggle > button,#sw-next-settings,#sf-choose:visible')
  const entries=await paint(navigationItems)
  assert.equal(entries.length,await p.locator('#sw-next-settings[data-sf-sole-interface]').count()?12:13)
  for(const [i,s] of entries.entries()){
    navigation(s,16)
    await hit(navigationItems.nth(i))
  }
  record('Bedroom · '+entries.length+' visible navigation entries, all centre hits')
  for(const [index,theme] of themes.entries()){
    const compact=!fixedTablet&&index!==0
    await view(compact)
    await rail(p,true,tap)
    await inspectSheet(p,theme,index!==2,tap,compact)
    await checkMeterPaint(p)
    await rail(p,!compact,tap)
    const size=compact?18.4:16
    await act(live.locator('a[data-passage=Settings]'))
    const top=live.locator('#settingsOptions > .containerStart button')
    await buttons(top,4,0,theme.ink,size)
    await fits(p)
    await checkRadioGroup(p,'radiobutton-gamemode-',2,theme.ink)
    await checkRadioGroup(p,'radiovar-namednpcpreset-',3,theme.ink)
    await act(top.filter({hasText:'游戏设置'}))
    const tabs=live.locator('#startTabSettings #containerStart button')
    for(let i=0;i<7;i++){
      if(i)await act(tabs.nth(i))
      await buttons(top,4,1,theme.ink,size)
      await buttons(tabs,7,i,theme.ink,size)
      assert.equal(await tabs.nth(i).evaluate(n=>!!n.closest('.buttonSettingsSelected')),true)
      await fits(p)
      if(i===0)await checkGeneralFields(p,theme.ink)
      if(i===1)await checkNpc(p,compact,theme.well)
      if(i===2)await checkGroupControls(p,theme.ink,size)
      if(i===4){
        const sliders=await paint(live.locator('#subsectionDiv input[type=range]'))
        assert.ok(sliders.length>=5&&sliders.every(s=>s.height>=44&&s.accent===theme.ink))
      }
    }
    await act(top.filter({hasText:'画廊'}))
    await buttons(top,4,2,theme.ink,size)
    await fits(p)
    await act(top.filter({hasText:'导出'}))
    await buttons(top,4,3,theme.ink,size)
    field(await one(live.locator('#settingsDataInput')),theme.well)
    await fits(p)
    await home()
    await act(live.locator('a[data-passage=Attitudes]'))
    assert.ok(await live.locator('.settingsGrid:visible').count()>0)
    await fits(p)
    record('Game settings · '+theme.name+' · rail contrast, quick, seven sections, radios, slider value, group controls, NPC controls, gallery entry, transfer and attitudes')
    await home()
    await act(live.locator('a[data-passage=Mirror]'))
    const links=live.locator('#mirror > a')
    for(const name of ['化妆','他人眼中','检视你的身体','改变发型']){
      const link=links.filter({hasText:name})
      const s=await one(link)
      assert.ok(s.height>=44&&s.radius==='12px'&&s.overflow<=1)
      contrast(s)
      await hit(link)
      await act(link)
      await fits(p)
      if(name==='改变发型')await hair(p,compact,theme.ink,theme.well,size)
      await act(links.filter({hasText:/返回$/}).first())
    }
    record('Mirror · '+theme.name+' · four entries, text and canvas grids, styles and filters, return via original controls')
    await home()
  }
  assert.equal(await p.locator('.error').count(),0)
  await view(false)
  await resizes()
}
