import assert from 'node:assert/strict'
import type {Page,Locator} from 'playwright'
import {bedroom} from './native-clothes.mts'
import {fitText} from './phone-fit.mts'
import {settings} from './desk-settings.mts'

type Game=Window & {
  SugarCube:{Engine:{play:(name:string)=>void};State:{
    passage:string;variables:Record<string,unknown>
    marshalForSave:()=>unknown;unmarshalForSave:(state:unknown)=>void
  }}
  Time:{days:number;weekDay:number;hour:number;minute:number;pass:(seconds:number)=>void}
  setup:{
    fishing:{lootTables:{fish:Record<string,{preferredLocation:string[];minigame?:unknown}>}}
    clothes:{handheld:{name:string}[]}
  }
  clone:(object:unknown)=>unknown
  fishingMinigameStart:(fish:string)=>void
  $:{wiki:(source:string)=>void}
}
type Log=(s:string)=>void
type Capture=(name:string,el:Locator)=>Promise<void>

// Disposable, newly created progress only. Jump to the approach to each
// activity, then use real controls. Never click the bounding box of a
// multi-fragment inline link. It can contain a different action.
export async function venues(p:Page,log:Log,capture?:Capture){
  const root=p.locator('#passages > .passage:not(.passage-out) > #passage-content')
  const to=(name:string)=>root.locator('a[data-passage="'+name+'"]:visible')
  const game=()=>p.evaluate(()=>{
    const {SugarCube:{State},Time}=window as unknown as Game
    return {name:State.passage,minutes:(Time.days*24+Time.hour)*60+Time.minute,money:Number(State.variables.money)}
  })
  const settle=async(name:string)=>{
    await p.waitForFunction(name=>(window as unknown as Game).SugarCube.State.passage===name,name)
    await root.waitFor()
    await p.waitForTimeout(410)
    assert.equal(await p.locator('.error').count(),0,name)
    assert.ok(!/未定义代词|\[错误[:：]/.test(await root.innerText()),'visible error in '+name)
    assert.equal(await root.evaluate(el=>el.scrollWidth<=el.clientWidth+1),true,'spill: '+name)
  }
  async function aim(el:Locator,min=44){
    await el.evaluate(n=>n.scrollIntoView({block:'center',behavior:'instant'}))
    // During the deal animation a button is already enabled while the
    // table still covers it. Require consecutive real hits before acting.
    let stable=0
    for(let attempt=0;attempt<22&&stable<2;attempt++){
      await p.waitForTimeout(55)
      stable=await el.evaluate(n=>{
        const r=n.getBoundingClientRect()
        return n.contains(document.elementFromPoint(r.x+r.width/2,r.y+r.height/2))
      })?stable+1:0
    }
    const bad=await el.evaluate((n,min)=>{
      const r=n.getBoundingClientRect()
      const hit=document.elementFromPoint(r.x+r.width/2,r.y+r.height/2)
      if(r.left>=-1&&r.right<=innerWidth+1&&r.width>=min&&r.height>=min&&
          n.getClientRects().length===1&&n.contains(hit))return null
      return [n.id||n.nodeName,r.x,r.y,r.width,r.height,n.getClientRects().length,hit?.id||hit?.nodeName]
    },min)
    assert.equal(bad,null,'obstructed or fragmented '+el+' '+JSON.stringify(bad))
    assert.equal(stable,2,'unstable hit '+el)
  }
  async function press(el:Locator,name?:string,min=44){
    await aim(el,min)
    const count=await el.evaluateHandle(n=>{
      let clicks=0
      const track=()=>clicks++
      n.addEventListener('click',track,true)
      return ()=>{n.removeEventListener('click',track,true);return clicks}
    })
    await el.tap()
    if(name)await settle(name)
    else await p.waitForTimeout(350)
    assert.equal(await count.evaluate(stop=>stop()),1,'clicks '+el)
    await count.dispose()
  }
  await bedroom(p)
  await p.waitForTimeout(450)
  const seed=await p.evaluateHandle(()=>(window as unknown as Game).SugarCube.State.marshalForSave())
  async function go(name:string,knownDrinks=false){
    assert.equal(await p.locator('#ui-overlay.open,dialog[open]').count(),0)
    await p.evaluate(({seed,name,knownDrinks})=>{
      const {SugarCube:{Engine,State},Time,$,setup,clone,fishingMinigameStart}=window as unknown as Game
      State.unmarshalForSave(JSON.parse(JSON.stringify(seed)))
      Time.pass(0)
      if(Time.days===0)Time.pass(((24+9-Time.hour)*60-Time.minute)*60)
      const v=State.variables
      v.money=220000;v.id=1
      // Both return links set this one-visit flag. A random encounter can
      // replace the library links or the entire lake storage menu.
      if(name==='Hallways'||name==='Lake Shore')v.eventskip=1
      if(name==='Forest'){
        // First visit, before the shopkeeper has been introduced.
        v.eventskip=1;v.gwylanSeen=[];v.enteringForestShop=0
        const shop=(v.gwylan??={}) as Record<string,unknown>
        shop.timer??={}
        ;(v.daily as Record<string,unknown>).gwylan??={}
        Time.pass(((1440+(9-Time.hour)*60-Time.minute)%1440)*60)
      }
      // The same studio shows an enquiry instead of a class on other days.
      // Advance disposable progress to the next morning with both lessons.
      if(name==='Dance Studio'){
        Time.pass(((1440+(9-Time.hour)*60-Time.minute)%1440)*60)
        for(let day=0;day<3&&![2,4,6].includes(Time.weekDay);day++)Time.pass(86400)
        if(![2,4,6].includes(Time.weekDay))throw Error('missing yoga class day')
      }
      if(name==='Museum Hopeless Cycle Story')v.hcEndings=['S']
      if(name==='Avery Cards Fetch'){
        $.wiki('<<avery_cards_init>>')
        v.avery_cards_drinks_known=knownDrinks?['avery','bailey','leighton','quinn']:[]
      }
      if(name==='Estate Cards Enter'){
        v.farm_stage=5
        $.wiki('<<estate_init "gate">><<initEstatePersistent>>')
      }
      if(name==='School Library Shop'){
        v.school_shop_intro=1;v.sydneySeen=['library']
        $.wiki('<<npc "Sydney">><<person1>>')
      }
      // classgrades reads the clock and school period, even on a direct
      // passage entry. Keep the teacher and the period in sync.
      const periods:Record<string,[number,string]>={
        'Science Lesson':[9,'Sirris'],'Maths Lesson':[10,'River'],
        'English Lesson':[11,'Doren'],'History Lesson':[13,'Winter']
      }
      const period=periods[name]
      if(period){
        Time.pass(((1440+(period[0]-Time.hour)*60-Time.minute)%1440)*60)
        $.wiki('<<npc "'+period[1]+'">><<person1>>')
      }
      if(name==='PillCollection'){
        const stock=(v.sexStats as {pills:{boughtOnce:boolean;pills:Record<string,{owned:number}>}}).pills
        stock.boughtOnce=true
        for(const item of Object.values(stock.pills).slice(0,4))item.owned=2
        v.pillsExitPassage='Bedroom'
      }
      if(name==='Fishing Beach Minigame Loop'){
        const fish=Object.entries(setup.fishing.lootTables.fish).find(([,a])=>
          a.minigame&&a.preferredLocation.includes('fishingBeach'))
        const rod=setup.clothes.handheld.find(a=>a.name==='fishing rod')
        if(!rod||!fish)throw Error('missing fishing fixture')
        v.bus='fishingBeach'
        const worn=v.worn as {handheld:unknown}
        worn.handheld=clone(rod)
        v.fishingHookedFish={type:fish[0],size:36}
        fishingMinigameStart(fish[0])
      }
      if(name==='Arcade')v.arcadeteenspresent=1
      Engine.play(name)
    },{seed,name,knownDrinks})
    await settle(name)
  }
  async function view(width:number){
    await p.setViewportSize({width,height:width<500?740:800})
    await p.waitForTimeout(500)
    if(width<500&&!await p.locator('#ui-bar.stowed').count()){
      await p.locator('#ui-bar-toggle').tap()
      await p.waitForTimeout(500)
    }
  }
  // These three extension buttons deliberately retain the author's 32px
  // size. Check the actual hit target independently of our 44px controls.
  await go('Museum')
  const carry=p.locator('button.deadwood-reblooms-carry-slot:visible')
  for(const width of [320,360,390,402,412]){
    await view(width)
    assert.equal(await carry.count(),3)
    log('Carry slots '+width+' enabled: '+await carry.evaluateAll(list=>list.map(n=>!n.matches(':disabled'))))
    for(const slot of await carry.all()){
      await aim(slot,32)
      if(await slot.isEnabled())await slot.tap({trial:true})
    }
  }
  log('Three carry buttons: centre hits (trial tap only if enabled) at 320/360/390/402/412')
  await view(360)
  await press(to('Museum Look around'),'Museum Look around')
  const gallery=root.locator('details.journal:has(> .itemCollectible)')
  const cells=gallery.locator('.itemCollectible > .item')
  const n=await cells.count()
  assert.ok(n>1)
  assert.ok(await cells.evaluateAll(list=>list.every(el=>el.clientWidth>=42&&el.clientHeight>=42)))
  await capture?.('museum',gallery)
  await press(gallery.locator('summary'))
  assert.ok(!await cells.first().isVisible())
  await press(gallery.locator('summary'))
  assert.ok(await cells.first().isVisible())
  assert.equal(await cells.count(),n)
  await press(to('Museum'),'Museum')
  log('Museum inventory: '+n+' cells, fold, restore, return')
  await go('Museum Hopeless Cycle Story')
  const challenge='Museum Hopeless Cycle Story Challenge'
  await press(to(challenge),challenge)
  const checks=root.locator('#challenges > label:has(> input[name="checkbox-hcchallenge-textkey"])')
  assert.equal(await checks.count(),30)
  assert.ok(await checks.evaluateAll(list=>list.every(n=>n.getClientRects().length===1&&n.getBoundingClientRect().height>=44)))
  const pick=checks.nth(2)
  const prior=await pick.locator('input').isChecked()
  await aim(pick)
  await pick.tap()
  assert.notEqual(await pick.locator('input').isChecked(),prior)
  await capture?.('challenge',pick)
  await pick.tap()
  assert.equal(await pick.locator('input').isChecked(),prior)
  log('Museum challenge: 30 checkboxes, one option selected then restored')
  await go('Hallways')
  await press(to('School Library'),'School Library')
  const study=to('Library Study')
  assert.equal(await study.count(),4)
  for(const w of [320,360,1280]){
    await view(w)
    for(const a of await study.all()){
      await aim(a)
      assert.ok(await a.evaluate(el=>{
        const r=el.getBoundingClientRect(),s=el.nextElementSibling
        if(!s?.hasAttribute('data-swn-choice-note'))return false
        const label=s.getBoundingClientRect(),star=s.nextElementSibling?.getBoundingClientRect()
        return !!star&&label.left>=r.right-1&&label.top>=r.top-1&&star.bottom<=r.bottom+1&&
          star.right<=el.parentElement!.getBoundingClientRect().right+1
      }),'study effect split at '+w)
    }
    if(w===360)await capture?.('study',study.nth(1))
  }
  const before=await game()
  await press(study.first(),'Library Study')
  assert.equal((await game()).minutes-before.minutes,20)
  log('School: hall to library, four grade rows at 320/360/1280, one study advances 20 min')
  await view(360)
  for(const [subject,grade] of [['Science','科学'],['Maths','数学'],['English','语文'],['History','历史']] as const){
    await go(subject+' Lesson')
    assert.ok((await root.innerText()).includes(grade+'成绩'),'wrong school period for '+subject)
    assert.ok(await root.locator('[data-swn-choice-note=stack]').count()>=4,subject)
  }
  const lessons=root.locator('a[data-passage^="History Lesson "]')
  assert.ok(await lessons.count()>=3)
  for(const a of await lessons.all())await aim(a)
  const notes=await root.locator('[data-swn-choice-note]').count()
  for(const open of [true,false]){
    await p.locator('#ui-bar-toggle').tap()
    await p.waitForFunction(({open,notes})=>{
      const b=document.querySelector('#passages > .passage:not(.passage-out) > #passage-content')
      return !!b && !!b.closest('[inert]')===open && b.hasAttribute('data-swn-commands')===!open &&
        b.querySelectorAll('[data-swn-choice-note]').length===(open?0:notes)
    },{open,notes},{timeout:5000})
  }
  await aim(lessons.first())
  log('School: four subjects at their scheduled hours, history drawer restores '+notes+' effects')
  await capture?.('lesson',lessons.first())
  await view(320)
  await settings(p,150,140)
  await go('School Library')
  assert.equal(await study.count(),4)
  await fitText(study,2)
  await go('Pub')
  const drink=root.locator('a[data-swn-choice]:has(+ span[data-swn-choice-note=long])')
  await fitText(drink,2)
  await go('Lake Shore')
  const storage=root.locator('select#listbox-storeactions')
  await aim(storage)
  await aim(root.locator('select#listbox-storeactions + a[data-passage="Lake Shore"]'))
  for(const destination of ['Lake Shore Mirror','Lake Waterfall','Lake Shallows'])await aim(to(destination))
  const waterIcons=root.locator('span.icon-container.infront:has(+ span[class^="water-"])')
  assert.equal(await waterIcons.count(),2)
  for(const icon of await waterIcons.all()){
    const offset=await icon.evaluate(el=>{
      const fg=el.querySelector('img')!,bg=el.nextElementSibling!.querySelector('img')!
      if(!fg.naturalWidth||!bg.naturalWidth)throw Error('lake layers missing')
      const front=fg.getBoundingClientRect(),back=bg.getBoundingClientRect()
      if(!front.width||!back.width)throw Error('lake layers hidden')
      return Math.max(Math.abs(front.left-back.left),Math.abs(front.top-back.top))
    })
    assert.ok(offset<1,'Lake icon layers separated by '+offset)
  }
  await go('Dance Studio')
  for(const destination of ['Dancing Lesson','Yoga Classes Change Room']){
    const lesson=to(destination)
    await aim(lesson)
    assert.ok(await lesson.evaluate(n=>n.nextElementSibling?.matches('span[data-swn-choice-note=stack]')))
  }
  await aim(to('Dance Studio Changing Room'))
  await go('Forest')
  await press(to('Forest Shop Entrance'),'Forest Shop Entrance')
  const story=root.locator(':scope > div[id="passage-content"][data-swn-prose]')
  assert.equal(await story.count(),1)
  assert.equal(await story.evaluate(n=>getComputedStyle(n).fontSize),'24px')
  assert.equal(await root.evaluate(n=>getComputedStyle(n).fontSize),'16px')
  const more=story.locator('a[data-passage="Forest Shop Entrance"]')
  await aim(more)
  assert.equal(await more.evaluate(n=>getComputedStyle(n).fontSize),'22.4px')
  log('Forest to shop: nested prose scaled once, outer slots unchanged and native link reachable')
  await go('Ocean Breeze')
  const bun=to('Cafe Cream Bun')
  await fitText(bun,3)
  for(const action of [bun,...await root.locator('a[data-swn-choice]:has(+ span[data-swn-choice-note=short])').all()]){
    assert.ok(await action.evaluate(el=>{
      const area=el.getBoundingClientRect(),note=el.nextElementSibling!.getBoundingClientRect()
      return note.left>=area.right-1 && note.right<=el.parentElement!.getBoundingClientRect().right+1 &&
        note.top>=area.top-1 && note.bottom<=area.bottom+1
    }),'café effect obscured or detached')
  }
  await aim(bun)
  await capture?.('cafe',bun)
  const bill=await game()
  await press(bun,'Cafe Cream Bun')
  const after=await game()
  assert.equal(after.minutes-bill.minutes,20)
  assert.equal(bill.money-after.money,5000)
  await settings(p,100,100)
  await view(360)
  log('Classroom feedback, café row and single £50/20-minute native order')
  await go('Fishing Beach Minigame Loop')
  const fish=to('Fishing Beach Minigame Loop')
  assert.equal(await fish.count(),3)
  const images=root.locator('.fishing-minigame-container > img')
  assert.ok(await images.count()>2)
  assert.ok(await images.evaluateAll(ns=>ns.every(n=>(n as HTMLImageElement).naturalWidth>0)))
  for(const a of await fish.all())await aim(a)
  await capture?.('fishing',fish.first())
  await press(fish.nth(1),'Fishing Beach Minigame Loop')
  assert.equal(await p.evaluate(()=>((window as unknown as Game).SugarCube.State.variables.fishingMinigame as
    {lastPlayerAction:string}).lastPlayerAction),'hold')
  log('Fishing: original frames, three distinct actions and one confirmed hold')
  await go('School Library Shop')
  const browse=root.locator('#clothingShop-div > img.icon + a.link-internal')
  assert.ok(await browse.count()>6)
  for(const a of await browse.all())await aim(a)
  await capture?.('counter',browse.nth(4))
  await press(browse.first())
  await root.locator('#clothes-list').waitFor()
  log('Uniform counter: native department links and product list')
  await go('School Pool Wardrobe')
  const parts=root.locator('#wardrobeLinks a[id^=dynamic-]')
  const outfits=root.locator('#listoutfits > label.no-numberify > a')
  assert.equal(await outfits.count(),2)
  for(const a of await outfits.all())await aim(a)
  const sets=root.locator('#listoutfits > .outfitContainer > button.link-internal.macro-button')
  assert.equal(await sets.count(),4)
  for(const button of await sets.all())await aim(button)
  assert.equal(await parts.count(),11)
  const partNames=await parts.allTextContents()
  // Dynamic ids and optional attributes change after a native redraw.
  // Re-resolve every target and verify the actual selected part.
  for(const index of [10,0,1,2,3,4,5,6,7,8,9]){
    await press(parts.nth(index))
    await settle('School Pool Wardrobe')
    assert.deepEqual(await parts.allTextContents(),partNames)
    assert.deepEqual(await root.locator('#wardrobeLinks a.selected').allTextContents(),[partNames[index]])
  }
  await aim(parts.last())
  const actions=root.locator('#wardrobeList > label:has(> :is([name=radiobutton-wardrobeoption],#checkbox-wardroberepeat))')
  assert.equal(await actions.count(),4)
  await fitText(actions,1)
  for(const label of await actions.all())await aim(label)
  const search=root.locator('#wardrobeList > input#textbox-deadwoodrebloomswardrobe-search')
  const confirm=root.locator('#wardrobeList > input#textbox-deadwoodrebloomswardrobe-search + button')
  await aim(search)
  await aim(confirm)
  assert.ok(Math.abs((await search.boundingBox())!.width-(await confirm.boundingBox())!.width)<=1)
  assert.equal(await root.locator('[data-swn-wardrobe-tools]').count(),0)
  log('Pool wardrobe: all eleven slots tapped and selected through redraws')
  await go('Cosmetics Store')
  await press(to('Cosmetics Dyes'),'Cosmetics Dyes')
  const colors=root.locator('label:has(input[name=radiobutton-cosmeticschoice])')
  assert.ok(await colors.count()>12)
  await fitText(colors.locator('.colour-hair > span[style]'),1)
  const price=await game()
  await capture?.('swatches',colors.nth(2))
  await aim(colors.nth(1))
  await colors.nth(1).tap()
  await p.waitForTimeout(300)
  assert.ok(await colors.nth(1).locator('input').isChecked())
  assert.deepEqual(await game(),price)
  log('Dyes: selectable by label, no purchase')
  for(const [from,target] of [
    ['Police Station','Deadwood Reblooms Street Detective'],
    ['Hospital Foyer','Deadwood Reblooms Body Growth Clinic']
  ] as const){
    await go(from)
    await aim(to(target))
    assert.ok(await to(target).getAttribute('data-swc-dw-row'))
  }
  await go('PillCollection')
  const cabinet=root.locator('#homeMainPillContainer')
  const rows=cabinet.locator('.hpi_item')
  const remaining=async()=>cabinet.locator('.hpi_count').allTextContents()
  const stock=await remaining()
  assert.equal(stock.length,4)
  await press(rows.first())
  const details=root.locator('#homeDescPillContainer')
  await details.waitFor()
  for(const w of [360,320]){
    await view(w)
    await settle('PillCollection')
    assert.ok(await rows.evaluateAll(els=>els.every(row=>{
      const counter=row.querySelector('.hpi_count')!.getBoundingClientRect()
      const name=row.querySelector('.hpi_name')!.getBoundingClientRect()
      return name.right<=counter.left+1&&counter.right<=row.getBoundingClientRect().right+1
    })))
    await aim(details.locator('#hpi_take_pills'))
    await aim(details.locator('#hpi_take_every_morning'))
    if(w===360)await capture?.('cabinet',details)
  }
  await press(details.locator('#hpi_closeContainer1'))
  assert.ok(!await details.isVisible())
  assert.deepEqual(await remaining(),stock)
  await press(to('Bedroom'),'Bedroom')
  log('Police and hospital links, four cabinet rows at 320/360, open and close with unchanged inventory')
  await view(360)
  await go('Pharmacy')
  const sale=to('Pharmacy Sale')
  assert.ok(await sale.count()>=5)
  assert.equal(await root.locator('a[data-passage="Pharmacy Sale"][data-translation-key]').count(),5)
  const tinted=root.locator(':scope > span[class^="clothes-"]:has(> img.icon:only-child) + a[data-passage="Pharmacy Sale"]')
  for(const a of await tinted.all()){
    assert.equal(await a.evaluate(el=>getComputedStyle(el).display),'inline-flex','tinted pharmacy icon')
  }
  for(const a of await sale.all())await aim(a)
  await capture?.('pharmacy',sale.nth(1))
  await view(320)
  await settings(p,150,140)
  const translated=root.locator('a[data-passage="Pharmacy Sale"][data-translation-key]')
  await fitText(translated,2)
  for(const a of await translated.all())await aim(a)
  await settings(p,100,100)
  await view(360)
  log('Pharmacy: '+await sale.count()+' unfragmented native and extension links')
  await press(to('Pharmacy Lenses'),'Pharmacy Lenses')
  const lenses=root.locator('label:has(input[name="radiobutton--lenschoice"])')
  assert.equal(await lenses.count(),14)
  await fitText(lenses.locator('span[class^="eye-"] > span[style]'),1)
  const black=lenses.last()
  await aim(black)
  await black.tap()
  assert.ok(await black.locator('input').isChecked())
  await capture?.('lenses',lenses.nth(4))
  // The store switch must also restore the original separators without
  // replacing the labels, dropping the current selection or buying a pair.
  const pair=await lenses.first().evaluateHandle(a=>({a,b:a.nextElementSibling}))
  const separator=()=>pair.evaluate(({a,b})=>{
    if(!a.isConnected || !b?.isConnected || a.nextElementSibling!==b)return null
    const range=document.createRange()
    range.setStartAfter(a)
    range.setEndBefore(b)
    return range.toString().trim()
  })
  const beforeSwitch=await game()
  assert.equal(await separator(),'')
  for(const enabled of [false,true]){
    await p.locator('.grip').tap()
    await p.locator('#shortcuts').getByText('界面设置',{exact:true}).tap()
    const dialog=p.getByRole('dialog',{name:'界面设置'})
    await dialog.getByRole('button',{name:'快捷工具',exact:true}).tap()
    await dialog.getByText('页面增强',{exact:true}).tap()
    const shop=dialog.getByRole('switch',{name:'商店',exact:true})
    assert.equal(await shop.isChecked(),!enabled)
    await shop.setChecked(enabled)
    await dialog.getByRole('button',{name:'保存',exact:true}).tap()
    await dialog.waitFor({state:'hidden'})
    assert.equal(await separator(),enabled?'':'|')
    assert.ok(await black.locator('input').isChecked())
    assert.deepEqual(await game(),beforeSwitch)
  }
  await pair.dispose()
  log('Contacts: shop off and back on, original labels and checked colour retained')
  await press(to('Pharmacy Ask Custom Lenses'),'Pharmacy Ask Custom Lenses')
  await press(to('Pharmacy Select Custom Lenses').first(),'Pharmacy Select Custom Lenses')
  const wheel=root.locator('#picker .IroColorPicker > .IroBox')
  const bar=root.locator('#picker')
  const funds=await game()
  await view(320)
  await bar.evaluate(n=>{n.scrollIntoView({block:'center',behavior:'instant'});n.scrollLeft=n.scrollWidth})
  await p.waitForTimeout(200)
  assert.ok(await bar.evaluate(n=>n.scrollLeft>0&&n.clientWidth<=n.parentElement!.clientWidth))
  const b=await wheel.boundingBox()
  assert.ok(b&&b.width===300)
  const x=b.x+b.width*.9,y=b.y+b.height*.33
  await p.touchscreen.tap(x,y)
  await p.waitForTimeout(250)
  const dot=await wheel.locator(':scope > svg').first().boundingBox()
  assert.ok(dot&&Math.abs(dot.x+dot.width/2-x)<2&&Math.abs(dot.y+dot.height/2-y)<2,'colour handle moved away from contact')
  assert.deepEqual(await game(),funds)
  await press(to('Pharmacy'),'Pharmacy')
  log('Contacts: dark swatch, right-side touch accuracy at 320, no order')
  await view(360)
  await go('Hairdressers')
  await press(to('Hairdressers Seat'),'Hairdressers Seat')
  const salon=root.locator('#hairDresserDiv')
  const figure=salon.locator('#mannequin')
  const cost=figure.locator('#currentCost')
  const tip=await cost.textContent()
  const cash=await game()
  for(const width of [1280,320,360]){
    await view(width)
    assert.ok(await figure.evaluate(n=>{
      const b=n.getBoundingClientRect()
      const layers=Array.from(n.querySelectorAll('canvas'),c=>c.getBoundingClientRect())
      return layers.length>=2&&layers.every(r=>r.width>=200&&r.height===r.width&&r.x===layers[0]!.x&&r.y===layers[0]!.y&&
        r.left>=b.left-1&&r.right<=b.right+1&&r.top>=b.top-1&&r.bottom<=b.bottom+1)
    }),'cropped salon canvas at '+width)
  }
  for(const select of await salon.locator('select:visible').all())await aim(select)
  await capture?.('salon',figure)
  // This uses the original select. The purchase link is deliberately not used.
  await salon.locator('#listbox-hairoption').selectOption({index:1})
  await to('Hairdressers Session').waitFor()
  assert.notEqual(await cost.textContent(),tip)
  assert.equal((await game()).money,cash.money)
  await press(to('Hairdressers'),'Hairdressers')
  log('Salon: both canvas layers fit, change and preview cost without paying, exit')

  // A radio may be hittable while its caption straddles two lines.
  // Check the whole label, including unlocked hints, before tapping.
  for(const known of [false,true]){
    await go('Avery Cards Fetch',known)
    const labels=root.locator(':scope > label:has(input)')
    assert.equal(await labels.count(),20)
    assert.equal(await labels.locator('span.sub').count(),known?4:0)
    for(const w of [320,360,1280]){
      await view(w)
      const faults=await labels.evaluateAll(rows=>rows.filter(n=>{
        const r=n.getBoundingClientRect()
        return n.getClientRects().length!==1||r.height<44||r.left<0||r.right>innerWidth+1||n.scrollWidth>n.clientWidth+1
      }).length)
      assert.equal(faults,0,'split drink labels at '+w)
      for(const n of await labels.all())await aim(n)
    }
    await view(360)
    const first=labels.first(),second=labels.nth(1)
    const opening=await game()
    if(!known)await capture?.('drinks',first)
    // The browser forwards a label tap to its own input. Count the
    // input's change, not both of the bubbling click events.
    const changes=await second.evaluateHandle(el=>{
      let count=0
      const onChange=()=>count++
      el.addEventListener('change',onChange)
      return ()=>{el.removeEventListener('change',onChange);return count}
    })
    assert.ok(await first.locator('input').isChecked())
    await second.tap()
    assert.ok(await second.locator('input').isChecked())
    assert.equal(await changes.evaluate(stop=>stop()),1)
    await changes.dispose()
    await first.tap()
    assert.ok(await first.locator('input').isChecked())
    assert.deepEqual(await game(),opening)
  }
  log('Cards: 20 labels at three widths, four unlocked hints, single radio change and restore without submitting')

  const panel=root.locator('#blackjackChoicesDiv')
  const choices=panel.locator(':scope > a')
  // A natural 21 can finish a hand before the choice panel is shown.
  // Start a new fixture in that case. Never skip a malformed panel.
  for(let attempt=1;attempt<=5;attempt++){
    await go('Estate Cards Enter')
    for(const name of ['Estate Cards Intro','Estate Cards Intro 2','Estate Blackjack'])await press(to(name),name)
    if(await choices.count()===4)break
    const natural=await p.evaluate(()=>{
      const b=(window as unknown as Game).SugarCube.State.variables.blackjack as {playersScore:number;dealerScore:number}
      return b.playersScore===21||b.dealerScore===21
    })
    assert.ok(natural,'Missing choice panel in a playable hand')
    log('Natural 21, new fixture after hand '+attempt)
  }
  async function table(){
    assert.equal(await choices.count(),4)
    assert.ok(await panel.evaluate(n=>n.hasAttribute('data-swn-card-actions')))
    for(const a of await choices.all())await aim(a)
  }
  for(const w of [320,360,1280]){
    await view(w)
    await table()
    if(w===360)await capture?.('cards',panel)
  }
  await press(choices.last())
  const close=p.locator('#customOverlay:visible .customOverlayClose:visible').first()
  await close.waitFor()
  await close.tap()
  await close.waitFor({state:'hidden'})
  await view(320)
  await press(choices.nth(2))
  await panel.locator('#blackjackCheatingPeekingChoice').waitFor({state:'attached'})
  assert.ok(!await panel.evaluate(n=>n.hasAttribute('data-swn-card-actions')))
  await press(choices.first(),undefined,16)
  await table()
  // Stand hands control to the dealer. A tie immediately replaces the
  // round, so retain the played object as well as checking the new state.
  const played=await p.evaluateHandle(()=>{
    const read=()=>(window as unknown as Game).SugarCube.State.variables as {
      blackjack:{turn:string|null;playersState:string|null;isFirstTurn:boolean;winner:string|null}
      estatePersistent:{totalRoundsTied:number}
      estate:{cards:{gameResults?:{result:string}[]}}
    }
    const {blackjack:hand,estatePersistent:{totalRoundsTied:ties}}=read()
    if(hand.turn!=='players')throw Error('Not a playable hand')
    return ()=>{
      const {blackjack,estatePersistent,estate}=read()
      return {sent:[hand.turn,hand.playersState],turn:blackjack.turn,winner:blackjack.winner,
        fresh:blackjack.isFirstTurn,ties:estatePersistent.totalRoundsTied-ties,
        last:estate.cards.gameResults?.at(-1)?.result}
    }
  })
  await press(choices.nth(1),'Estate Blackjack')
  const outcome=await played.evaluate(read=>read())
  await played.dispose()
  assert.deepEqual(outcome.sent,['dealer','stand'])
  if(outcome.ties===1){
    assert.equal(outcome.last,'tie')
    assert.equal(outcome.turn,null)
    assert.equal(outcome.winner,null)
    assert.equal(outcome.fresh,true)
    await aim(to('Estate Blackjack'))
  }else{
    assert.equal(outcome.ties,0)
    assert.equal(outcome.turn,'dealer')
    assert.ok(outcome.winner==='dealer'||outcome.winner==='player')
    await aim(to('Estate Blackjack '+(outcome.winner==='player'?'Win':'Lose')))
  }
  log('Estate table: four separate hits, Help, secondary panel, restore, Stand')
  const dw='Deadwood Reblooms ',life=dw+'Life Simulation '
  await view(360)
  await go('Arcade')
  await press(to(life+'Blackjack'),life+'Blackjack')
  await press(to(life+'Blackjack Rules'),life+'Blackjack Rules')
  await press(to(life+'Blackjack'),life+'Blackjack')
  const controls=root.locator('#deadwood-reblooms-blackjack .blackjack-controls')
  const bets=controls.locator('button[data-action=bet]')
  assert.ok(await bets.count()>=3)
  const balance=await game()
  for(const b of await bets.all())await aim(b)
  await capture?.('bets',controls)
  await press(bets.nth(1))
  assert.equal(await bets.nth(1).getAttribute('aria-pressed'),'true')
  await press(bets.first())
  assert.equal(await bets.first().getAttribute('aria-pressed'),'true')
  assert.deepEqual(await game(),balance)
  await press(controls.locator('button[data-action=start]'))
  await controls.locator('button:is([data-action=stand],[data-action=start])[data-disabled=false]').waitFor()
  const deal=await game()
  assert.equal(deal.minutes-balance.minutes,2,'one native deal')
  const playing=controls.locator('button[data-action=stand]')
  if(await playing.isVisible()){
    assert.equal(balance.money-deal.money,1000,'one stake')
    const hit=controls.locator('button[data-action=hit]')
    if(await hit.getAttribute('data-disabled')==='false')await aim(hit)
    await press(playing)
    await controls.locator('button[data-action=start]').waitFor()
  }
  await press(to('Arcade'),'Arcade')
  await press(to(life+'Slot Machine'),life+'Slot Machine')
  await aim(root.locator('#deadwood-reblooms-slot-machine > button.slot-spin'))
  await press(to('Arcade'),'Arcade')
  log('Arcade: native bet state, one deal, slot control reachable and return')
  for(const dest of [life+'School Board',dw+'School Council']){
    await go('Hallways')
    assert.ok(await to(dest).getAttribute('data-swc-dw-row'))
    await press(to(dest),dest)
    if(dest===dw+'School Council'){
      const work=to(dest+' Work')
      await aim(work)
      assert.ok(await work.getAttribute('data-swc-dw-row'))
      assert.equal(await root.locator('[data-swc-dw-row=note]').count(),1)
    }
    await press(to('Hallways'),'Hallways')
  }
  log('School: board and council, both return paths')
  await seed.dispose()
  await view(1280)
}
