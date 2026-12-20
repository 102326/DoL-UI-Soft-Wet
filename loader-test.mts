// Opt-in home test. No persistent profile, game data, foreign ports or network assets.
import { chromium } from 'playwright'
import { createHash } from 'node:crypto'
import { readFileSync, writeFileSync, readdirSync, realpathSync } from 'node:fs'
import { dirname, isAbsolute, relative, resolve } from 'node:path'
import { fileURLToPath, pathToFileURL } from 'node:url'
import assert from 'node:assert/strict'
import { followPassage, checkSettingsReturn, checkLiveReading, railHit } from './review/layout/survey.mts'
import { aperture, checkRail, withinFrame } from './review/layout/rail.mts'
import { bedroom, checkWardrobe, checkStore, enterStore } from './review/layout/native-clothes.mts'
import { exerciseRound } from './review/layout/round-path.mts'
import { checkSaves } from './review/layout/native-saves.mts'
import { checkTypeface } from './review/layout/typeface.mts'
import { mapleReading, moduleState, setAvatarModule } from './review/layout/maple.mts'
import { checkMapleBirch, checkModHub, checkModHubSwipe, checkTitleFooter, exerciseOverlay, surveyOverlays, switchTabbedOverlay } from './review/layout/overlay-path.mts'

const hash=(data:Uint8Array)=>createHash('sha256').update(data).digest('hex')
const input=process.env.DOL_NEXT_HTML
if(!input || !process.argv.includes('--isolated-adult-test'))throw Error('Specify the approved build and opt in to the isolated 18+ test.')
// The Chinese Thalia ZIP loads twelve Mod chunks alongside the HTML.
// Validate the complete boot input before opening a private file-origin page.
const gameFile=realpathSync(input)
const root=dirname(gameFile)
const source=hash(readFileSync(gameFile))
assert.equal(source,'f6659c9a6f93c252199d7e5793808d780a96ca62cec506031baa87ff1f17b9ec','Expected Thalia CHS 20261211')
const assets=readdirSync(root).filter(n=>/\.(js|css|json)$/.test(n)).sort()
const bootHash=hash(Buffer.from(assets.map(n=>hash(readFileSync(resolve(root,n)))+'  '+n+'\n').join('')))
assert.equal(bootHash,'65b501f1a6771fb9697978aa967c55f4f381c96246cda6048e008490f71d8fbf','Thalia sidecars missing or changed')
const folder=resolve(import.meta.dirname,'dist/mods')
const scenarios=['--layout','--extensions','--reading','--clothes','--round','--overlays','--saves','--modhub','--modhub-after-ui','--maple']
const selected=process.argv.filter(a=>scenarios.includes(a))
assert.ok(selected.length<=1,'Choose a single Loader scenario')
const scenario=selected[0]?.slice(2)??'start'
const authorTest=scenario==='extensions'
const readingTest=scenario==='reading'
const clothingTest=scenario==='clothes'
const roundTest=scenario==='round'
const overlayTest=scenario==='overlays'
const saveTest=scenario==='saves'
const hubAfterUI=scenario==='modhub-after-ui'
const mapleTest=scenario==='maple'
const hubTest=hubAfterUI||scenario==='modhub'||mapleTest
const layoutTest=scenario==='layout'
const framework='StoneFreeNext',ui='SoftWetNext',notes='SFTravelNotes',reader='SFPlainReader'
const names=[ui]
const files=new Map<string,string>()
function packages(dir:string,ids:string[]){
  const sums=readFileSync(resolve(dir,'SHA256SUMS.txt'),'utf8').trim().split('\n')
  assert.equal(sums.length,ids.length)
  return ids.map((name,i)=>{
    const boot=JSON.parse(readFileSync(resolve(dir,name,'boot.json'),'utf8'))
    const file=name+'-'+boot.version+'.mod.zip'
    const zip=hash(readFileSync(resolve(dir,file)))
    assert.equal(sums[i],zip+'  '+file)
    files.set(name,resolve(dir,file))
    const scripts=(boot.scriptFileList as string[]).map(file=>({file,sha256:hash(readFileSync(resolve(dir,name,file)))}))
    return {name,version:boot.version as string,zip,scripts}
  })
}
const expected=packages(folder,[framework,ui])
if(authorTest)expected.push(...packages(resolve(folder,'../examples'),[notes,reader]))
const hub='ModHub'
const hubZip='870c802e637252522c0d0f4498176eb521765bacbb60ca4d78f9229e5e3e7689'
if(hubTest){
  const mod=process.env.DOL_NEXT_MODHUB
  assert.ok(mod && hash(readFileSync(mod))===hubZip,'Expected the official ModHub-v2.0.4.zip')
  files.set(hub,realpathSync(mod))
}
const browser=await chromium.launch({channel:'chrome'})
const context=await browser.newContext({viewport:{width:1280,height:800},serviceWorkers:'block',hasTouch:hubTest||clothingTest||roundTest||overlayTest||saveTest||layoutTest})
let p=await context.newPage()
context.setDefaultTimeout(8000)
context.setDefaultNavigationTimeout(45000)
const url=pathToFileURL(gameFile).href
await context.route('**/*',r=>{
  const target=new URL(r.request().url())
  if(target.protocol==='file:'&&!target.host){
    const path=relative(root,fileURLToPath(target))
    if(path && !path.startsWith('..') && !isAbsolute(path))return r.continue()
  }
  return r.abort()
})
const events:string[]=[]
const failures:string[]=[]
let inactive=0, deps=0
context.on('weberror',e=>failures.push(e.error().message.slice(0,80)))
context.on('console',m=>{
  if(m.text().includes('[Stone Free] Inactive:'))inactive++
  if(m.text().startsWith('[Stone Free]'))console.log(m.text().slice(0,130))
  if(/DependenceChecker.*(SoftWetNext|StoneFreeNext|SFTravelNotes|SFPlainReader|ModHub)/.test(m.text()))deps++
})
let bundled:string[]|undefined
const check=(s:string)=>{events.push(s);console.log(s)}
function controls(){
  const opener=p.locator('#sw-next-settings')
  const grip=p.locator('.grip')
  const modal=p.locator('dialog[open]')
  const manager=p.locator('div#MyConfig')
  const removeList=manager.locator('#MyConfig_field_RemoveMod_s')
  return {opener,grip,modal,manager,removeList}
}
let {opener,grip,modal,manager,removeList}=controls()
const manage=async()=>{
  await p.locator('#startBannerModLoaderGui').click()
  await manager.locator('#MyConfig_field_AddMod_I').waitFor()
}
async function remove(name:string){
  await removeList.selectOption(name)
  await manager.locator('#MyConfig_field_RemoveMod_b').click()
  await removeList.locator('option[value="'+name+'"]').waitFor({state:'detached'})
}
type RecordOfMod={
  loaderBase:object
  zip:{file:(name:string)=>{async:(format:string)=>Promise<Uint8Array<ArrayBuffer>>}}
  modInfo:{version:string;bootJson:{scriptFileList:string[]};cache:{scriptFileItems:{items:{content:string}[]}}}
}
type Game=Window & {
  StartConfig:{version:string}
  modUtils:{version:string;getModListName():string[];getMod(name:string):{version:string};getModZip:(id:string)=>RecordOfMod}
}
async function install(ids:string[]){
  await manage()
  await manager.locator('#MyConfig_field_AddMod_I').setInputFiles(ids.map(id=>files.get(id)!))
  await manager.locator('#MyConfig_field_AddMod_b').click()
  for(const name of ids)await removeList.locator('option[value="'+name+'"]').waitFor({state:'attached'})
}
async function start(ids:string[],reload=true,primary=ids.includes(ui)?ui:'native',at='#passage-start'){
  const previousWarnings=inactive
  if(reload)await p.reload({waitUntil:'domcontentloaded'})
  else await p.goto(url,{waitUntil:'domcontentloaded'})
  await p.waitForSelector(at,{timeout:30000})
  // Only the two known first-run notices. Do not dismiss other dialogs.
  const gate=p.locator('#ui-dialog #checkbox--verify')
  if(await gate.isVisible()){
    await gate.check()
    await p.locator('#ui-dialog button').filter({hasText:/^进入游戏$/}).click()
    await gate.waitFor({state:'detached'})
  }
  const maple=p.locator('#ui-dialog #checkbox--maplebirch-notice-verify')
  if(await maple.isVisible()){
    await maple.check()
    await p.locator('#ui-dialog button').filter({hasText:/^我已知晓$/}).click()
  }
  await p.locator('#ui-overlay.open').waitFor({state:'hidden'})
  const result=await p.evaluate(async names=>{
    const {StartConfig,modUtils}=window as unknown as Game
    const order=modUtils.getModListName().filter(id=>names.includes(id))
    const digest=async(bytes:Uint8Array<ArrayBuffer>)=>Array.from(new Uint8Array(await crypto.subtle.digest('SHA-256',bytes)),
      n=>n.toString(16).padStart(2,'0')).join('')
    const entries=[]
    if(order.length){
      const db=await new Promise<IDBDatabase>((ok,no)=>{
        const r=indexedDB.open('ModLoader_IndexDBLoader')
        r.onsuccess=()=>ok(r.result); r.onerror=()=>no(r.error)
      })
      try {
        for(const name of order){
          const loaded=modUtils.getModZip(name)
          const bytes=await new Promise<Uint8Array<ArrayBuffer>>((ok,no)=>{
            const req=db.transaction(db.name).objectStore(db.name).get('modDataIndexDBZip:'+name)
            req.onsuccess=()=>ok(req.result); req.onerror=()=>no(req.error)
          })
          const info=loaded.modInfo
          const list=info.bootJson.scriptFileList
          const runtime=info.cache.scriptFileItems.items
          if(runtime.length!==list.length)throw Error('Script count differs: '+name)
          const scripts=[]
          for(const [i,file] of list.entries()){
            const member=await loaded.zip.file(file).async('uint8array')
            const sha256=await digest(member)
            if(await digest(new TextEncoder().encode(runtime[i]!.content))!==sha256)
              throw Error('Script cache differs: '+name+' / '+file)
            scripts.push({file,sha256})
          }
          entries.push({name,version:info.version,zip:await digest(bytes),scripts})
        }
      }finally{db.close()}
    }
    const api=Reflect.get(window,Symbol.for('stone-free.next.host'))
    const native=modUtils.getModListName().filter(id=>!names.includes(id)).map(id=>id+'@'+modUtils.getMod(id).version)
    return {game:StartConfig.version,loader:modUtils.version,order,entries,host:api?.version,native}
  },[framework,ui,notes,reader,hub])
  assert.equal(result.game,'0.5.13.8')
  assert.equal(result.loader,'2.102.0')
  assert.ok(result.native.includes('maplebirch@5.6.7'))
  bundled??=result.native
  assert.deepEqual(result.native,bundled,'Original Thalia mod versions or order changed')
  assert.deepEqual(result.order,ids)
  const owned=ids.filter(id=>id!==hub)
  assert.deepEqual(result.entries.filter(m=>m.name!==hub),owned.map(id=>expected.find(m=>m.name===id)))
  if(ids.includes(hub)){
    const mod=result.entries.find(m=>m.name===hub)
    assert.ok(mod && mod.version==='2.0.4' && mod.zip===hubZip)
    assert.equal(hash(Buffer.from(mod.scripts.map(m=>m.sha256+'  '+m.file+'\n').join(''))),
      'f6769fe3b543fb80fdda3c388db2ae4728ea04995ffd9ca4e69c8fde45ff4f54')
    check('ModHub '+mod.version+' · '+mod.zip+' · '+mod.scripts.length+' runtime scripts')
  }
  const provider=ids.includes(framework)||ids.includes(ui)
  const noHost=owned.length>0 && !provider
  assert.equal(result.host,provider?expected.find(m=>m.name===framework)!.version:undefined)
  assert.equal(inactive-previousWarnings,Number(noHost))
  assert.equal(await p.locator('#sf-dependency').count(),Number(noHost))
  assert.equal(deps,0)
  const active=primary===ui
  assert.equal(await p.locator('#sf-reader-mode').count(),primary===reader?1:0)
  assert.equal(await p.locator('[data-sf-paper]').count(),primary===reader?2:0)
  assert.equal(await p.locator('#sf-travel-notes').count(),ids.includes(notes)&&provider?1:0)
  assert.equal(await opener.count(),active?1:0)
  assert.equal(await grip.count(),active?1:0)
  assert.equal(await p.locator('[data-sw-next]').count(),active?2:0)
  assert.equal(await p.locator('#sf-choose').count(),Number(ids.includes(ui)||ids.includes(reader)))
  check('Loader '+result.loader+' / '+result.game+' · '+(ids.join(' → ')||'native'))
}
async function freshTab(){
  await p.close()
  p=await context.newPage()
  ;({opener,grip,modal,manager,removeList}=controls())
}
async function coldReading(){
  await install(names)
  for(const [i,current,next] of [[0,100,75],[1,75,50],[2,50,100]] as const) {
    if(i)await freshTab()
    await p.setViewportSize({width:390,height:700})
    await start(names,!i)
    await p.locator('#passages button').filter({hasText:/开始游戏[！!]$/}).click()
    await p.locator('#passage-start2').waitFor()
    await p.locator('#ui-bar.stowed[data-swn-overview=sheet]').waitFor()
    const header=p.locator('#ui-bar-toggle')
    assert.equal(await header.getAttribute('aria-expanded'),'false')
    assert.equal(await p.locator('[data-swn-shade], .passage[inert]').count(),0)
    if(i===0){
      await header.click()
      await p.locator('[data-swn-shade]').waitFor()
      await withinFrame(p)
      await p.keyboard.press('Escape')
      await p.locator('[data-swn-shade]').waitFor({state:'detached'})
      check('390 px cold start: native folded state, view and close character overview')
    }
    const applied=(n:number)=>p.waitForFunction(value=>
      Math.abs(parseFloat(getComputedStyle(document.querySelector('#passage-start2 > #passage-content')!).fontSize)-value*.16)<.01,n)
    await applied(current)
    await grip.click()
    await p.locator('#shortcuts button').filter({hasText:'界面设置'}).click()
    await modal.locator('.reading-sheet').waitFor()
    const slider=modal.getByRole('slider',{name:'正文字号'})
    assert.equal(await slider.inputValue(),String(current))
    if(next===100)await modal.getByRole('button',{name:'字号回到 100%'}).click()
    else await slider.fill(String(next))
    await applied(next)
    await modal.locator('.save').click()
    await modal.waitFor({state:'hidden'})
    await applied(next)
    assert.ok(await grip.evaluate(e=>e.matches(':focus')))
    assert.equal(await p.locator('[data-swn-trial]').count(),0)
    check('Start2 390 × 700 · opened at '+current+'%, saved '+next+'% and returned to the same grip')
  }
  const valid=await checkTypeface(p,()=>start(names,true,ui,'#passage-start2'))
  check('Reading: file cancel event and invalid file. '+(valid?
    'Local font preview, discard, save, reload and system restore':'SKIP valid file (set DOL_NEXT_TEST_TTF)'))
}
async function singlePackage(){
  await install(names)
  await start(names)
  await opener.click()
  await modal.waitFor()
  const font=modal.getByRole('slider',{name:'正文字号'})
  for(let i=0;i<4;i++)await font.press('ArrowRight')
  assert.equal(await font.inputValue(),'120')
  await modal.locator('.save').click()
  await p.waitForFunction("document.activeElement?.id==='sw-next-settings'")
  const fontSize=()=>p.locator('#passages > .passage > #passage-content').last().evaluate(el=>parseFloat(getComputedStyle(el).fontSize))
  // Native 0.2 s easing outlives the sheet's close. Wait for the actual computed target.
  const applied=()=>p.waitForFunction("Math.abs(parseFloat(getComputedStyle(document.querySelector('#passages > .passage > #passage-content')).fontSize)-19.2)<.01")
  await applied()
  assert.ok(Math.abs(await fontSize()-19.2)<.01)
  await grip.press('ArrowLeft')
  await p.locator('.edge[data-side=left] .grip').waitFor()
  await grip.click()
  await p.locator('#shortcuts button').filter({hasText:'界面设置'}).click()
  await modal.waitFor()
  await p.keyboard.press('Escape')
  await modal.waitFor({state:'hidden'})
  assert.equal(await grip.evaluate(e=>e.matches(':focus')),true)
  await start(names)
  await p.locator('.edge[data-side=left] .grip').waitFor()
  await applied()
  assert.ok(Math.abs(await fontSize()-19.2)<.01)
  check('120% saved; left grip hit, return focus and reload')
  if(layoutTest){
    await checkMapleBirch(p)
    check('MapleBirch: native disclosure, selector identity, mobile touch targets and focus')
  }
  const inspect=layoutTest ? await followPassage(p) : undefined
  await p.locator('#passages button').filter({hasText:/开始游戏[！!]$/}).click()
  await p.locator('#passage-start2').waitFor()
  if(inspect) {
    await p.locator('#storyCaptionContent > #overlayButtons + #sw-next-settings').waitFor({state:'attached'})
    const layout=await inspect()
    writeFileSync(resolve(folder,'../layout-'+source.slice(0,8)+'.json'),JSON.stringify(layout,null,2))
  }
  await opener.click()
  assert.equal(await font.inputValue(),'120')
  await modal.locator('.close').click()
  await modal.waitFor({state:'hidden'})
  const journal=p.locator('#overlayButtons button').filter({hasText:/^日志$/})
  const original=await journal.elementHandle()
  assert.ok(original)
  await journal.evaluate(el=>el.addEventListener('click',()=>el.dataset.testCalls=String(Number(el.dataset.testCalls||0)+1)))
  await grip.click()
  await p.locator('#shortcuts button').filter({hasText:'日志'}).click()
  await p.locator('#customOverlay[data-overlay=journal]').waitFor()
  await grip.waitFor({state:'hidden'})
  assert.equal(await journal.getAttribute('data-test-calls'),'1')
  await p.locator('#customOverlayContainer .customOverlayClose').click()
  await grip.waitFor()
  assert.ok(await journal.evaluate((el,before)=>el===before,original))
  check('Start → Start2; sidebar settings reachable, original journal once, overlay yields and restores grip')
  await p.setViewportSize({width:390,height:760})
  await grip.click()
  await p.locator('#shortcuts button').filter({hasText:'界面设置'}).click()
  await modal.waitFor()
  assert.ok(await modal.evaluate(e=>e.getBoundingClientRect().left>=0 && e.getBoundingClientRect().right<=innerWidth))
  await p.keyboard.press('Escape')
  await modal.waitFor({state:'hidden'})
  check('390 CSS px responsive settings')
  let frame:Awaited<ReturnType<typeof aperture>>|undefined
  if(inspect) {
    await checkLiveReading(p)
    check('Start2 live reading on the original text, independent link scale, draft discarded and focus restored')
    await checkSettingsReturn(p)
    check('320/390 px, 100/120/150%: toggle hit and clicked, hide grip, keyboard return and re-enable')
    frame=await checkRail(p)
    check('Native toggle, touch pull and cancel, journal once, live canvas identity across four viewports')
  }
  await p.setViewportSize({width:1280,height:800})
  // A fresh tab on the same isolated origin starts at the title without a session passage.
  await freshTab()
  await start(names,false)
  await manage()
  await remove(ui)
  await start([])
  assert.equal(await p.locator('[data-sw-next-tools]').count(),0)
  check('Single UI ZIP removed; native layout and no Host')
  if(inspect) {
    await p.locator('#passages button').filter({hasText:/开始游戏[！!]$/}).click()
    await p.locator('#passage-start2').waitFor()
    await p.setViewportSize({width:390,height:760})
    await railHit(p,'native')
    assert.deepEqual(frame,await aperture(p))
    console.log('Native apertures and anchors after removal',frame)
    check('Sky, character, status and hit targets match the unmodified page after removing the UI ZIP')
  }
  await freshTab()
  await start([],false)
  await install([framework,ui])
  await start([framework,ui])
  await opener.click()
  assert.equal(await modal.getByRole('slider',{name:'正文字号'}).inputValue(),'120')
  await p.keyboard.press('Escape')
  await modal.waitFor({state:'hidden'})
  await manage()
  await remove(framework)
  await start([ui])
  await p.locator('.edge[data-side=left] .grip').waitFor()
  await applied()
  check('Standalone first, then removed: one interface, saved size and grip survive embedded startup')
}
async function extensions(){
  const tools=[framework,notes]
  const both=[...tools,ui]
  const all=[...both,reader]
  const travel=()=>p.locator('#sf-travel-notes')
  const sheet=()=>p.locator('[data-sf-widget="sf-travel-notes"]')
  const trips=()=>p.evaluate(()=>Reflect.get(window,'sfTravelVisits')??0)
  const accent=()=>sheet().evaluate(el=>getComputedStyle(el).getPropertyValue('--sf-accent').trim())
  async function open(count:number,color:string) {
    await travel().click()
    await sheet().waitFor()
    assert.equal(await modal.count(),1)
    assert.equal(await sheet().locator('#sf-trip-count').textContent(),String(count))
    assert.equal(await trips(),count)
    assert.equal(await accent(),color)
  }
  async function back(){
    await p.keyboard.press('Escape')
    await modal.waitFor({state:'hidden'})
    await p.waitForFunction("document.activeElement?.id==='sf-travel-notes'")
    assert.equal(await sheet().count(),0)
  }
  async function toStart2(count=1,overview=false){
    const enter=p.locator('#passages button').filter({hasText:/开始游戏[！!]$/})
    // Simulate an external game action behind a modal, using the real button
    // and SugarCube passage events. A user cannot tap through the backdrop.
    await enter.evaluate(b=>(b as HTMLButtonElement).click())
    await p.locator('#passage-start2').waitFor()
    await modal.waitFor({state:'hidden'})
    assert.equal(await sheet().count(),0)
    assert.equal(await travel().count(),1)
    assert.equal(await trips(),count)
    await travel().waitFor()
    assert.equal(await p.locator('[data-swn-overview]').count(),Number(overview))
  }
  async function title(ids:string[],primary:string){
    await p.close()
    p=await context.newPage()
    ;({opener,grip,modal,manager,removeList}=controls())
    await start(ids,false,primary)
  }
  async function select(id:string) {
    await p.locator('#sf-choose').click()
    await modal.getByRole('combobox').selectOption(id)
    await modal.getByRole('button',{name:'下次启动生效'}).click()
    await modal.getByRole('button',{name:'已保留进度，立即重载'}).waitFor()
    await p.keyboard.press('Escape')
    await modal.waitFor({state:'hidden'})
  }

  await install([ui,notes])
  await start([ui,notes])
  await open(1,'#8fc9fc')
  await back()
  await manage()
  await remove(ui)
  await start([notes])
  await p.locator('#sf-dependency summary').click()
  assert.match(await p.locator('#sf-dependency').innerText(),/StoneFreeNext/)
  await manage()
  await remove(notes)
  await start([])
  check('Embedded Host: Widget once, focus returned; without a provider, tool inactive and one visible hint')
  await install(tools)
  await start(tools)
  assert.equal(await trips(),0)
  await open(1,'#aad0eb')
  await sheet().locator('input').fill('海岸')
  await p.setViewportSize({width:390,height:760})
  await sheet().getByRole('button',{name:'标记到访'}).click()
  assert.equal(await sheet().locator('#sf-trip-result').textContent(),'已到访')
  assert.equal(await sheet().locator('input').inputValue(),'海岸')
  assert.ok(await modal.evaluate(n=>n.getBoundingClientRect().left>=0 && n.getBoundingClientRect().right<=innerWidth
    && n.scrollWidth<=n.clientWidth+1))
  assert.equal(await trips(),1)
  await p.setViewportSize({width:1280,height:800})
  await toStart2()
  await open(2,'#aad0eb')
  await back()
  check('No product: Widget once, real replace, 390 px input, native Start2 while open, reopened and refocused')

  await title(tools,'native')
  await install([ui])
  await start(both)
  await open(1,'#8fc9fc')
  await back()
  await opener.click()
  await modal.getByRole('button',{name:'界面外观'}).click()
  await modal.getByRole('radio',{name:'松影'}).check()
  assert.equal(await travel().evaluate(el=>getComputedStyle(el).getPropertyValue('--sf-surface').trim()),'#20232a')
  await modal.locator('label').filter({hasText:'松绿'}).click()
  await modal.locator('.save').click()
  await modal.waitFor({state:'hidden'})
  await p.waitForFunction("document.activeElement?.id==='sw-next-settings'")
  await open(2,'#8dd5bd')
  assert.equal(await modal.evaluate(el=>getComputedStyle(el).backgroundColor),'rgb(29, 48, 44)')
  assert.equal(await sheet().evaluate(el=>getComputedStyle(el).getPropertyValue('--sf-text').trim()),'#e4f3eb')
  await back()
  assert.equal(await trips(),2)
  check('Soft & Wet: only saved palette and accent reached same tool, one Escape per sheet and original focus')

  await open(3,'#8dd5bd')
  await toStart2(3,true)
  const canvases=await p.locator('#story-caption canvas').elementHandles()
  assert.ok(canvases.length>=3)
  await p.setViewportSize({width:390,height:700})
  const shade=p.locator('[data-swn-shade]')
  await shade.waitFor()
  await open(4,'#8dd5bd')
  assert.equal(await modal.evaluate(el=>getComputedStyle(el).backgroundColor),'rgb(29, 48, 44)')
  await back()
  assert.equal(await shade.count(),1)
  await p.keyboard.press('Escape')
  await shade.waitFor({state:'detached'})
  await p.locator('#ui-bar-toggle').click()
  await shade.waitFor()
  assert.equal(await trips(),4)
  assert.ok(await p.locator('#story-caption canvas').evaluateAll((now,before)=>
    now.length===before.length && now.every((el,i)=>el===before[i]),canvases))
  for(const c of canvases)await c.dispose()
  check('Independent Widget in character sheet: refocus, dismiss one level, no macro replay or canvas replacement')
  await p.setViewportSize({width:1280,height:800})
  await title(both,ui)

  await install([reader])
  await start(all,true,'native')
  await select(reader)
  assert.equal(await p.locator('[data-sf-paper],[data-sw-next]').count(),0)
  await start(all,true,reader)
  const wide=p.locator('#sf-reader-mode')
  await wide.click()
  assert.equal(await p.locator('#passages').getAttribute('data-sf-paper'),'wide')
  await open(1,'#f6ca91')
  await toStart2()
  assert.equal(await wide.getAttribute('aria-pressed'),'true')
  await open(2,'#f6ca91')
  await back()
  check('Both installed: native until chosen, TS reader alone active, live Widget and passage cleanup')
  await title(all,reader)
  await select('native')
  await start(all,true,'native')
  await open(1,'#aad0eb')
  await back()
  await manage()
  await remove(ui)
  await start([...tools,reader],true,'native')
  await select(reader)
  await start([...tools,reader],true,reader)
  await open(1,'#f6ca91')
  await back()
  await manage()
  await remove(reader)
  await start(tools)
  await open(1,'#aad0eb')
  await back()
  assert.equal(await p.locator('#sf-choose').count(),0)
  check('Explicit native, no Soft & Wet, removed active product: travel tool remains usable')
  assert.equal(inactive,1,'only the deliberately orphaned tool should be inactive')
  assert.equal(deps,0)
}
async function singleAt120(){
  await install(names)
  await start(names)
  await opener.click()
  await modal.getByRole('slider',{name:'正文字号'}).fill('120')
  await modal.locator('.save').click()
  await modal.waitFor({state:'hidden'})
}
try{
  await start([],false)
  if(authorTest)await extensions()
  else if(readingTest)await coldReading()
  else if(saveTest){
    await checkSaves(p,async action=>{
      await freshTab()
      await start(action==='next'||action==='remove'?names:[],false)
      if(action==='install')await singleAt120()
      else if(action==='remove'){
        await manage()
        await remove(ui)
        await start([])
      }
      return p
    },check)
  }
  else if(mapleTest){
    const installed=[hub,ui]
    await install(installed)
    await start(installed)
    for(const enable of [false,true]){
      await setAvatarModule(p,enable)
      await freshTab()
      await start(installed,false)
      await moduleState(p,enable)
      check('MapleBirch module management at 320 px: 7 protected, '+(enable?'21 active':'20 active and one off')+' on next boot')
    }
    await opener.click()
    await modal.getByRole('slider',{name:'正文字号'}).fill('120')
    await modal.locator('.save').click()
    await modal.waitFor({state:'hidden'})
    await enterStore(p,'title')
    await mapleReading(p)
    check('MapleBirch: one change per label, real floating canvas across pages, 120% middle zone, restored preferences')
    await freshTab()
    await start(installed,false)
    await manage()
    await remove(ui)
    await start([hub])
    await moduleState(p,true)
    check('After UI removal: ModHub and all 28 MapleBirch modules retained')
  }
  else if(hubTest){
    const initial=hubAfterUI?[ui,hub]:[hub,ui]
    await install(initial)
    await start(initial)
    await checkModHub(p)
    await checkMapleBirch(p)
    check('MapleBirch native controls after closing ModHub')
    check('ModHub: Start and Start2, native management, help, descriptions, close and return focus')
    await enterStore(p,'start2')
    const management=await checkModHubSwipe(p)
    check('ModHub: horizontal tab swipes at 320×480, Help tap and return to the visible drawer entry')
    check('ModHub: installed mods '+management.count+' to one and back, '+management.swipes+' vertical swipes, last row visible, same order and no extra clicks')
    await freshTab()
    // With 2.0.4 the first run can differ from the persisted order.
    // Check both real sequences, never sort the observation to match.
    await start([hub,ui],false)
    await checkModHub(p,'reloaded')
    check('ModHub first on reopen: saved appearance, three native tabs and focus return at 320 px')
    await manage()
    await remove(ui)
    await start([hub])
    await p.locator('.modhub-sidebar-entry > button').click()
    await p.locator('#modHubModManageContainer').waitFor()
    assert.equal(await p.locator('[data-swn-window]').count(),0)
    check('ModHub remains native after removing the single package')
  }
  else if(clothingTest || roundTest || overlayTest){
    await singleAt120()
    if(overlayTest){
      await surveyOverlays(p,check,['saves','feats'])
      await checkTitleFooter(p)
      check('Title: name field fits, Loader and export reminder controls hit separately at 390 and 320 px')
      check('Title: original save and achievement entries returned focus without using any slot')
      await p.locator('#passages button').filter({hasText:/开始游戏[！!]$/}).click()
      await p.locator('#passage-start2').waitFor()
      await p.locator('#storyCaptionContent > #overlayButtons + #sw-next-settings').waitFor({state:'attached'})
      await surveyOverlays(p,check)
      await switchTabbedOverlay(p)
      check('Journal to social: same native panel, internal scroll to end, fixed title and focus on the latest caller')
      await surveyOverlays(p,check,['saves'])
      // Chromium can redirect a touch to the version link even when
      // elementFromPoint reports the top corner of the close control.
      for(const [width,height] of [[844,390],[320,480]] as const){
        await p.setViewportSize({width:844,height:390})
        if(await p.locator('#ui-bar.stowed').count())await p.locator('#ui-bar-toggle').tap()
        await exerciseOverlay(p,'saves','rail',async()=>{
          await p.setViewportSize({width,height})
          await p.locator('#gameVersionDisplay').tap()
          const exit=manager.locator('#MyConfig_field_Close_b')
          await exit.click()
          // Loader 2.102.0 removes the form but keeps its empty container.
          await exit.waitFor({state:'detached'})
          await manager.waitFor({state:'hidden'})
          assert.equal(await p.locator('#passages').getAttribute('data-swn-window'),'saves')
        },async close=>{
          await close.tap({position:{x:3,y:3}})
          await p.locator('#customOverlayContainer.hidden, #MyConfig:visible').first().waitFor({state:'attached'})
          assert.equal(await p.locator('#MyConfig:visible,#MyConfig:not(:empty)').count(),0,'Close corner reopened the ModLoader manager')
        })
        check(width+'×'+height+': version shortcut and top corner of the native close control have separate touch targets')
      }
    }else if(roundTest){
      // Controlled entry only. Let the native page create the round and
      // accept its own inputs. Never restore or edit a player's save.
      await bedroom(p)
      await p.evaluate(()=>{Reflect.get(window,'SugarCube').Engine.play('Possessed Fight Test')})
      const paths=p.locator('#passages > .passage:not(.passage-out) a[data-passage="Possessed Fight"]')
      await paths.first().waitFor()
      assert.equal(await paths.count(),2)
      await paths.first().click()
      await p.waitForFunction(()=>Reflect.get(window,'SugarCube').State.passage==='Possessed Fight')
      await exerciseRound(p)
      assert.ok(await p.evaluate(()=>Reflect.get(window,'SugarCube').State.passage==='Possessed Fight'))
      check('Controlled round at 120%: one selection, same input focused at 390 px, one Next and fresh controls')
    }else{
      await checkStore(p,check)
      await freshTab()
      await start(names,false)
      const controls=await checkWardrobe(p,()=>start(names,true,ui,'#passage-wardrobe'))
      check('Wardrobe: category text and center reachable during fold, list swipe revealed the shirt without shifting the portrait, category or page')
      check('Wardrobe: one native tooltip before and after zoom and after the shirt redraw. Inventory hits, live layers and crop retained at 1280 and 390 px')
      check('Wardrobe: folded portrait beside the part links at 1363×876 and 390×700. Fold and reopen at 764×429 without ResizeObserver errors')
      check('Wardrobe: selected category recovers focus after redraw. Reload retained worn shirt, selected category and outfit entry. '+controls+' original controls across open and return')
    }
    assert.equal(inactive+deps,0)
  }
  else await singlePackage()
  assert.deepEqual(failures,[])
  const report={source,bootHash,bundled,chrome:browser.version(),expected,events}
  console.log('Verified bundled modules:',bundled?.length,'Chrome',report.chrome)
  writeFileSync(resolve(folder,'../loader-single-'+scenario+'-'+source.slice(0,8)+'.json'),JSON.stringify(report,null,2))
} finally {
  await browser.close()
}
