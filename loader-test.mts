import {checkShelf} from './review/layout/shelf.mts'
import {appearanceNext,checkCompactStats} from './review/layout/appearance-next.mts'
import {checkSettingsSearch} from './review/layout/settings-search.mts'
import {checkLiveFeedback} from './review/layout/feedback.mts'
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
import { venues } from './review/layout/venues.mts'
import { appearance,simulateWeather,checkWeatherOpening,checkWeather,weatherSettings,assertWeatherOff } from './review/layout/weather.mts'
import { checkLiveShortcuts } from './review/layout/shortcuts.mts'
import { checkLayers } from './review/layout/layers.mts'
import { checkLiveImmersion } from './review/layout/immersion.mts'
import { checkJumps } from './review/layout/jumps.mts'
import { checkRoundPlan } from './review/layout/round-plan.mts'
import { checkCatalog } from './review/layout/shop-catalog.mts'
import { checkKitchen } from './review/layout/kitchen.mts'
import { checkTutorial } from './review/layout/tutorial.mts'
import { exerciseRound } from './review/layout/round-path.mts'
import { checkSaves, checkSessionSignals } from './review/layout/native-saves.mts'
import { checkShopTools } from './review/layout/market.mts'
import { checkSaveCards, checkTitleWarnings } from './review/layout/slot-cards.mts'
import { checkStability } from './review/layout/stability.mts'
import { checkTypeface } from './review/layout/typeface.mts'
import { mapleReading, moduleState, setAvatarModule } from './review/layout/maple.mts'
import { adapters,adapterInput,type Adapter } from './review/layout/compat-inputs.mts'
import { readInstalled } from './review/layout/installed.mts'
import { checkAvatars } from './review/layout/avatars.mts'
import { checkCheats, checkPatches } from './review/layout/cheats.mts'
import { checkDeadwood } from './review/layout/deadwood.mts'
import { mixedProfile, mixedWithdrawal } from './review/layout/ecology.mts'
import { checkModHubImport } from './review/layout/modhub-import.mts'
import { checkTitleAppearance } from './review/layout/visual-title.mts'
import { checkPlayAppearance } from './review/layout/visual-play.mts'
import { checkRoomAppearance } from './review/layout/visual-rooms.mts'
import { checkProgress } from './review/layout/visual-progress.mts'
import { checkGlassContrast,movingRain } from './review/layout/visual-glass.mts'
import { checkPartnerAppearance } from './review/layout/visual-partners.mts'
import { checkStartupLog } from './review/layout/visual-management.mts'
import { checkRetention } from './review/layout/retention.mts'
import { checkSocialFix,socialFix } from './review/layout/social-health.mts'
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
const scenarios=['--catalog','--owned','--page-find','--layout','--extensions','--reading','--clothes','--round','--round-plan','--jumps','--shortcuts','--weather','--layers','--immersive','--overlays','--saves','--sessions','--appearance','--wardrobe','--slot-cards','--market',
  '--visual','--visual-play','--visual-journey','--visual-rooms','--visual-progress','--visual-glass','--visual-partners','--stability','--retention','--retention-control',
  '--retention-stock','--retention-solo','--venues',
  '--modhub','--modhub-after-ui','--modhub-import','--maple','--avatars','--cheats','--deadwood','--ecology','--compat-matrix','--compat-first','--host-order','--native-partners','--upgrade','--rollback']
const withSocialFix=process.argv.includes('--with-social-fix')
const baseline300=process.argv.includes('--baseline-300')
const selected=process.argv.slice(2).filter(a=>a!=='--baseline-300'&&a!=='--isolated-adult-test'&&a!=='--with-social-fix')
for(const option of selected)assert.ok(scenarios.includes(option),'Unknown Loader scenario '+option)
assert.ok(selected.length<=1,'Choose a single Loader scenario')
const scenario=selected[0]?.slice(2)??'start'
const weatherTest=scenario==='weather'
const authorTest=scenario==='extensions'
const readingTest=scenario==='reading'
const clothingTest=scenario==='clothes'
const roundTest=scenario==='round'
const overlayTest=scenario==='overlays'
const sessionTest=scenario==='sessions'
const saveTest=scenario==='saves'
const hubAfterUI=scenario==='modhub-after-ui'
const importTest=scenario==='modhub-import'
const mapleTest=scenario==='maple'
const avatarTest=scenario==='avatars'
const cheatTest=scenario==='cheats'
const deadwoodTest=scenario==='deadwood'||scenario==='venues'
const matrixTest=scenario==='compat-matrix'
const firstTest=scenario==='compat-first'
const nativePartners=scenario==='native-partners'
const ecologyTest=scenario==='ecology'
const stabilityTest=scenario==='stability'
const bundledRetention=scenario==='retention-stock'||scenario==='retention-solo'
const retentionTest=scenario==='retention'||scenario==='retention-control'
const pageFindTest=scenario==='page-find'
assert.ok(!pageFindTest||withSocialFix,'Chinese page search requires --with-social-fix')
assert.ok(!withSocialFix||bundledRetention||retentionTest||stabilityTest||pageFindTest||scenario==='jumps','Unexpected social patch scenario')
const patchIds=withSocialFix?[socialFix.name]:[]
const profile=withSocialFix?'patched':bundledRetention?'bundled':'mixed'
const playAppearance=scenario==='visual-play'
const roomAppearance=scenario==='visual-rooms'
const glassAppearance=scenario==='visual-glass'
const partnerAppearance=scenario==='visual-partners'
const rollbackTest=scenario==='rollback'
const mixedVisual=playAppearance||roomAppearance||glassAppearance||partnerAppearance||scenario==='visual-journey'||scenario==='visual-progress'
const mixedTest=scenario==='layers'||rollbackTest||matrixTest||nativePartners||firstTest||ecologyTest||stabilityTest||retentionTest||mixedVisual
const visualTest=scenario==='visual'
const upgradeTest=rollbackTest||scenario==='upgrade'
const hubTest=hubAfterUI||importTest||scenario==='modhub'||mapleTest||avatarTest||cheatTest||deadwoodTest||mixedTest||upgradeTest
const layoutTest=scenario==='layout'
const framework='StoneFreeNext',ui='SoftWetNext',notes='SFTravelNotes',reader='SFPlainReader'
const stable20=['2.0.0','4c82c2aa73b5e33d8302401b3dcf85fb0b20391bd20e5aa7f7b52ca21d739e99',
  'f5133499d276083c2cb424ab807ce3fe285297b7d6a56927f0e413e398943055'] as const
const stable21=['2.1.0','d9fb8e22b17c5cd3d4a96ecdbab3749036959f3a56fd643ccebb83b891e27ea8',
  'fc37ce04c2d37dc145c08b5d5c1bb480e922a761425341c0d8235343a2475879'] as const
const stable22=['2.2.0','9a4d245afbb7068fcd75c3a048ef8170e501b37f5cfec3cb67a228d1ddccfe2e',
  'dfbac741add282135967c5eda820fdbf8a7c15c9bfcc59f4a83af54116a2b79d'] as const
const stable30=['3.0.0','06eb474f0e1dda7f74a20909fe42c35c73879d8d054dd47af6cfe39f0463bb45',
  '5ee21c69d87a7ce0d5d6a4975982f212f250c2c49314754879e7386503f830a9'] as const
const host30='2f9053301dc2249a0d86570fc1509fd2d93b28cb374f90a2e35e02881dc4efa5'
const stable31=['3.1.0','5f8c9ec8a17213a332f497e06c27ff7096f3efe0e7ea2b5e996036317608840a',
  '9453112e169c7a93b3fbf0530c9697e7ad37fa967f10185c67b6fddac7a0d29d'] as const
const host31='1b80d7f951142b90af7582abf5b460430256d08327d2fa0be5806a203f76303e'
const paired=[stable20,stable21,stable22,stable30,stable31] as const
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
const embeddedVersion=baseline300?'0.1.11':expected[0]!.version
if(baseline300){
  assert.equal(scenario,'stability')
  const archive=resolve(folder,ui+'-'+stable30[0]+'.mod.zip')
  assert.equal(hash(readFileSync(archive)),stable30[1])
  files.set(ui,archive)
  expected[1]={name:ui,version:stable30[0],zip:stable30[1],scripts:[
    {file:'soft-wet-next.host.js',sha256:host30},{file:'soft-wet-next.js',sha256:stable30[2]}]}
}
if(scenario==='host-order'){
  const archive=process.env.DOL_NEXT_PREVIOUS_HOST
  assert.ok(archive,'Set DOL_NEXT_PREVIOUS_HOST to the standalone framework shipped with 2.2.0')
  const zip=hash(readFileSync(archive))
  assert.equal(zip,'b883f95ded6f0be2d44e79a465dda19f91f501012f2105f3ecdf348716905ecd')
  files.set(framework,archive)
  expected[0]={name:framework,version:'0.1.7',zip,scripts:[{file:'stone-free-next.js',
    sha256:'de48deed83573de763d29471cacd59c69bb604a8ee60296af49688797aed5402'}]}
}
if(authorTest)expected.push(...packages(resolve(folder,'../examples'),[notes,reader]))
const requested:readonly Adapter[]=nativePartners||scenario==='retention-control'?[]:mixedTest||upgradeTest&&process.env.DOL_NEXT_COMPAT_DIR?adapters:
  avatarTest?['NPCAvatars','MapleBirch']:cheatTest?['CheatExtended']:deadwoodTest?['DeadwoodReblooms']:
  mapleTest?['MapleBirch']:importTest?['ModHub','NPCAvatars','MapleBirch']:visualTest?['ModHub','MapleBirch','NPCAvatars','DeadwoodReblooms']:
  hubTest&&!upgradeTest?['ModHub','MapleBirch']:[]
const compat=requested.map(id=>{
  const {archive,entry}=adapterInput(id)
  files.set(entry.name,archive)
  expected.push(entry)
  return entry.name
})
const hub='ModHub',npc='NPC Avatars Mod',ce='cheat extended'
const partners=new Map([
  // Preload-only ZIP. The normal script list is empty. checkSocialFix
  // verifies its additional entry and order against the running Loader.
  [socialFix.name,{file:process.env.DOL_NEXT_SOCIAL_FIX,version:socialFix.version,
    zip:socialFix.zip,scripts:hash(Buffer.alloc(0))}],
  [hub,{file:process.env.DOL_NEXT_MODHUB,version:'2.0.4',
    zip:'870c802e637252522c0d0f4498176eb521765bacbb60ca4d78f9229e5e3e7689',
    scripts:'f6769fe3b543fb80fdda3c388db2ae4728ea04995ffd9ca4e69c8fde45ff4f54'}],
  [npc,{file:process.env.DOL_NEXT_NPC,version:'2.0.0',
    zip:'077b4ceb1f12ec8afcc6b728318d5cebfd11f67bb02a70ebabeadd95847843d2',
    scripts:'c0d6ac1ae22cf7d69e42f4ccad8dfcd34a20ba5868b3ce4bbd908c2837fefc5d'}],
  [ce,{file:process.env.DOL_NEXT_CE,version:'1.20.3.1-rebuild.30',
    zip:'92db93acb221731334d72ef0922adf5c5f777550f621f09cc51b609236b91e89',
    scripts:'5424a27c61677faee30e2ac8b761fb13e864d35b59b00254e8e0fd28a3a1b501'}]
])
const partnerInputs=[]
for(const name of [...patchIds,...(hubTest||visualTest?[hub]:[]),...(importTest||avatarTest||mixedTest?[npc]:[]),...(cheatTest||mixedTest?[ce]:[])]){
  const {file,...pin}=partners.get(name)!
  assert.ok(file && hash(readFileSync(file))===pin.zip,'Expected the pinned '+name+' '+pin.version)
  files.set(name,realpathSync(file))
  partnerInputs.push({name,...pin})
}
const browser=await chromium.launch({channel:'chrome'})
const context=await browser.newContext({viewport:{width:1280,height:800},serviceWorkers:'block',hasTouch:scenario==='catalog'||scenario==='owned'||pageFindTest||bundledRetention||weatherTest||scenario==='host-order'||scenario==='appearance'||scenario==='shortcuts'||scenario==='immersive'||scenario==='jumps'||scenario==='round-plan'||scenario==='market'||scenario==='slot-cards'||scenario==='wardrobe'||sessionTest||hubTest||clothingTest||roundTest||overlayTest||saveTest||layoutTest})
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
let inactive=0, deps=0, ceCompatible=0
context.on('weberror',e=>failures.push(e.error().message.slice(0,80)))
context.on('console',m=>{
  if(withSocialFix && m.text().includes('SocialAlias05138: migration signature mismatch'))
    failures.push('SocialAlias05138 skipped migration')
  if(m.text().includes('[Stone Free] Inactive:'))inactive++
  if(m.text().startsWith('[Stone Free]'))console.log(m.text().slice(0,130))
  if(m.text()==='DependenceChecker.checkGameVersion() satisfies [cheat extended, >=0.5.12.13, 0.5.13.8]')ceCompatible++
  else if(/DependenceChecker.*(SoftWetNext|SoftWetWeather|StoneFreeNext|SFTravelNotes|SFPlainReader|SoftWetCompat-|ModHub|NPC Avatars Mod|cheat extended)/.test(m.text()))deps++
  if(/getByNameOneWithAlias\(\) cannot find name\/alias\. (cheat extended|ModHub|NPC Avatars Mod|CombatBody|deadwood-reblooms|maplebirch),/.test(m.text()))
    failures.push('Missing optional Mod lookup: '+m.text().split('name/alias. ')[1]?.split(',')[0])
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
async function install(ids:string[]){
  await manage()
  await manager.locator('#MyConfig_field_AddMod_I').setInputFiles(ids.map(id=>files.get(id)!))
  await manager.locator('#MyConfig_field_AddMod_b').click()
  for(const name of ids)await removeList.locator('option[value="'+name+'"]').waitFor({state:'attached'})
}
async function start(ids:string[],reload=true,primary=ids.includes(ui)?ui:'native',at='#passage-start',product=expected[1]!,hiddenGrip=false){
  const previousWarnings=inactive
  const previousCheck=ceCompatible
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
  const result=await p.evaluate(readInstalled,[framework,ui,notes,reader,hub,npc,ce,...compat,...patchIds])
  assert.equal(result.game,'0.5.13.8')
  assert.equal(result.loader,'2.102.0')
  assert.ok(result.native.includes('maplebirch@5.6.7'))
  for(const suffix of ['','-audio','-fem-goose','-mysterious'])
    assert.ok(result.native.includes('deadwood-reblooms'+suffix+'@3.1.6'))
  bundled??=result.native
  assert.deepEqual(result.native,bundled,'Original Thalia mod versions or order changed')
  assert.deepEqual(result.order,ids)
  if(ids.includes(socialFix.name)){
    await checkSocialFix(p)
    check('Social fix preload after ModI18N 1.0.0 · '+socialFix.preload)
  }
  const owned=ids.filter(id=>!partners.has(id))
  assert.deepEqual(result.entries.filter(m=>!partners.has(m.name)),owned.map(id=>id===ui?product:expected.find(m=>m.name===id)))
  for(const mod of result.entries){
    const pin=partners.get(mod.name)
    if(!pin)continue
    assert.equal(mod.version,pin.version)
    assert.equal(mod.zip,pin.zip)
    assert.equal(hash(Buffer.from(mod.scripts.map(m=>m.sha256+'  '+m.file+'\n').join(''))),pin.scripts)
    const scripts=mod.name===socialFix.name?'1 verified preload':mod.scripts.length+' runtime scripts'
    check(mod.name+' '+mod.version+' · '+mod.zip+' · '+scripts)
  }
  const provider=ids.includes(framework)||ids.includes(ui)
  const noHost=owned.some(name=>!compat.includes(name)) && !provider
  // Each release pins its embedded Host. The first provider to
  // load owns the Host, independently of the selected interface.
  const firstProvider=ids.find(id=>id===framework||id===ui)
  const hostVersion=firstProvider===ui?(product===expected[1]?embeddedVersion:
    product.zip===stable31[1]?'0.1.12':product.zip===stable30[1]?'0.1.11':'0.1.7'):expected[0]!.version
  assert.equal(result.host,firstProvider?hostVersion:undefined)
  const lateProvider=scenario==='host-order' && firstProvider===ui && ids.includes(framework)
  assert.equal(inactive-previousWarnings,Number(noHost || lateProvider))
  assert.equal(ceCompatible-previousCheck,Number(ids.includes(ce)))
  assert.equal(await p.locator('#sf-dependency').count(),Number(noHost || lateProvider))
  assert.equal(deps,0)
  const active=primary===ui
  assert.equal(await p.locator('#sf-reader-mode').count(),primary===reader?1:0)
  assert.equal(await p.locator('[data-sf-paper]').count(),primary===reader?2:0)
  assert.equal(await p.locator('#sf-travel-notes').count(),ids.includes(notes)&&provider?1:0)
  assert.equal(await p.locator('#sw-weather-settings').count(),0)
  assert.equal(await opener.count(),active?1:0)
  assert.equal(await grip.count(),active&&!hiddenGrip?1:0)
  assert.equal(await p.locator('[data-sw-next]').count(),active?2:0)
  assert.equal(await p.locator('#sf-choose').count(),Number((ids.includes(ui)&&!lateProvider)||ids.includes(reader)))
  const targets=['ModHub','maplebirch','NPC Avatars Mod','cheat extended','deadwood-reblooms']
  const enabled=compat.filter(id=>{
    const target=targets[adapters.findIndex(label=>id==='SoftWetCompat-'+label)]!
    return active && (product===expected[1] || paired.some(s=>product.zip===s[1])) &&
      ids.includes(id) && (ids.includes(target)||result.native.some(value=>value.startsWith(target+'@')))
  })
  assert.deepEqual((await p.locator('style[data-swc-package]').evaluateAll(nodes=>
    nodes.map(n=>n.getAttribute('data-swc-package')))).sort(),enabled.sort(),'active compatibility styles')
  check('Loader '+result.loader+' / '+result.game+' · '+(ids.join(' → ')||'native'))
  if(ids.includes(ce))await checkPatches(p,check)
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
// A player can keep the released 0.1.7 standalone framework while replacing
// only the interface. Check the actual provider and the opt-in drawing path.
async function hostOrder(){
  for(const order of [[framework,ui],[ui,framework]]){
    await install(order)
    if(order[0]===ui){
      await start(order,true,'native')
      await assertWeatherOff(p)
      assert.equal(await p.locator('#sf-dependency summary').innerText(),'部分界面未启用')
      assert.equal(await p.locator('#passages button').filter({hasText:/开始游戏[！!]$/}).isEnabled(),true)
      await manage()
      await remove(framework)
      order.pop()
      check('Standalone loaded too late: one dependency notice, native entry available. Removed only the late provider')
    }
    await start(order)
    await assertWeatherOff(p)
    await bedroom(p)
    assert.equal((await simulateWeather(p,'heavyPrecipitation',22.5,0))[0],'rain')
    await weatherSettings(p,'静态',100)
    const dialog=await appearance(p)
    await movingRain(p,order[0]===ui?embeddedVersion:expected[0]!.version,check)
    await dialog.getByRole('button',{name:'取消',exact:true}).tap()
    await dialog.waitFor({state:'hidden'})
    await assertWeatherOff(p)
    await weatherSettings(p,'关闭')
    await assertWeatherOff(p)
    await reboot(order)
    await manage()
    for(const id of [...order].reverse())await remove(id)
    await start([])
    check(order.join(' → ')+' · one provider, two active rain edges, removal and native return')
  }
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
  const preference='stone-free.next.interface'
  assert.equal(await p.evaluate(k=>localStorage.getItem(k),preference),null)
  const picker=p.locator('#sf-choose')
  const toolsTab=modal.getByRole('button',{name:'快捷工具'})
  const showGrip=modal.getByRole('switch',{name:'显示贴边工具柄'})
  const saveSettings=modal.getByRole('button',{name:'保存',exact:true})
  assert.ok(await picker.isHidden())
  await opener.click()
  await toolsTab.click()
  assert.equal(await modal.locator('details[open]').count(),0)
  await showGrip.uncheck()
  await saveSettings.click()
  await modal.waitFor({state:'hidden'})
  await grip.waitFor({state:'hidden'})
  await opener.click()
  const about=modal.getByRole('button',{name:'版本与兼容'})
  await about.click()
  await modal.getByRole('button',{name:'在侧栏显示「选择主界面」'}).click()
  await p.keyboard.press('Escape')
  assert.ok(await about.evaluate(n=>n.matches(':focus')))
  await p.keyboard.press('Escape')
  await modal.waitFor({state:'hidden'})
  assert.ok(await opener.evaluate(n=>n.matches(':focus')))
  assert.ok(await picker.isVisible())
  await select('native')
  await start([ui,notes],true,'native')
  assert.ok(await picker.isVisible())
  await select(ui)
  await start([ui,notes],true,ui,'#passage-start',expected[1]!,true)
  assert.ok(await picker.isHidden())
  await opener.click()
  await toolsTab.click()
  await showGrip.check()
  await saveSettings.click()
  await modal.waitFor({state:'hidden'})
  await grip.waitFor()
  check('Sole UI with hidden grip: reveal in version report, native reload, reselect Next, recover grip')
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

  // Check the explicit selection first, then restore this test's initially
  // absent key so the original first-install scenario still has no preference.
  assert.equal(await p.evaluate(k=>localStorage.getItem(k),preference),ui)
  await p.evaluate(k=>localStorage.removeItem(k),preference)
  assert.equal(await p.evaluate(k=>localStorage.getItem(k),preference),null)
  await install([reader])
  await start(all,true,'native')
  assert.ok(await p.locator('#sf-choose').isVisible())
  await select(reader)
  assert.equal(await p.locator('[data-sf-paper],[data-sw-next]').count(),0)
  await start(all,true,reader)
  assert.ok(await p.locator('#sf-choose').isVisible())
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
async function largeText(){
  await opener.click()
  await modal.getByRole('slider',{name:'正文字号'}).fill('120')
  await modal.locator('.save').click()
  await modal.waitFor({state:'hidden'})
}
async function singleAt120(){
  await install(names)
  await start(names)
  await largeText()
}
async function reboot(ids:string[]){
  await freshTab()
  await start(ids,false)
}
async function upgrade(){
  const previous=process.env.DOL_NEXT_UPGRADE_FROM
  assert.ok(previous,'Set DOL_NEXT_UPGRADE_FROM to a pinned single ZIP')
  const digest=hash(readFileSync(previous))
  const records=[
    ...paired,
    ['1.0.0','46afb33f89ec7c23d9ea3a550822a1c9e9fcc8274f722c038ebfd94edb374c58',
      '6a1dc09e6458158d1fc7efa0133b386baa4b4546023ab115d5ee6039bbc0295e'],
    ['0.0.27','88d62858e4fcdddd80014951991a6dfa540fdf3fbab9cf8c09297add3f2deccc',
      '3620ec2995d426507a57bee944824056dc9eed1cbc66f895051641a80b89f3d3'],
    ['0.0.40','902793094556fa7cb5372e881d7252c4f5ad40a07a58ef4698e0cfdcb9b64c95',
      'd6b26e61aa8782ee5670aad221c52833bb53ed564b148ae9be78e91fc27ec92e']
  ] as const
  const saved=records.find(row=>row[1]===digest)
  assert.ok(saved,'Unknown baseline ZIP')
  const separateAdapters=paired.some(s=>s===saved)
  const old={name:ui,version:saved[0],zip:digest,scripts:[
    {file:'soft-wet-next.host.js',sha256:saved===stable31?host31:saved===stable30?host30:separateAdapters||saved[0]==='1.0.0'?
      'de48deed83573de763d29471cacd59c69bb604a8ee60296af49688797aed5402':'ec21bc15869e2b2092520d45533e8402014d2b2f711b91994f5894baed4f5d09'},
    {file:'soft-wet-next.js',sha256:saved[2]}]}
  const target=expected[1]!
  const incoming=files.get(ui)!
  // All 2.x builds support the same five adapters. Exercise solo upgrades
  // and a mixed round trip that replaces only the main ZIP. The 1.0 route
  // still checks withdrawal before returning to built-in integrations.
  const retained=separateAdapters?(rollbackTest?[hub,npc,ce,...compat]:[]):rollbackTest?[hub,npc,ce]:[hub,...compat]
  const extras=rollbackTest&&!separateAdapters?[...compat]:[]
  if(rollbackTest&&!separateAdapters)assert.equal(saved[0],'1.0.0')
  const inventory=()=>removeList.locator('option').evaluateAll(nodes=>nodes.map(n=>(n as HTMLOptionElement).value))
  let prefs:string|undefined,step=0
  for(const next of [old,target,old,target]){
    const add=next===target?extras:[]
    const order=[...retained,ui,...add]
    const archivePath:string=next===old?previous:incoming
    assert.equal(hash(readFileSync(archivePath)),next.zip)
    if(!prefs){
      files.set(ui,archivePath)
      await install(order)
      files.set(ui,incoming)
    }else{
      await manage()
      if(rollbackTest && !separateAdapters && next===old){
        for(const name of [...extras].reverse())await remove(name)
        assert.deepEqual(await inventory(),[...retained,ui])
        check('Removed five adapters before switching to 1.0. All target Mods still installed')
      }
      await remove(ui)
      assert.deepEqual(await inventory(),retained)
      await manager.locator('#MyConfig_field_AddMod_I').setInputFiles([archivePath,...add.map(id=>files.get(id)!)])
      await manager.locator('#MyConfig_field_AddMod_b').click()
      for(const id of [ui,...add])await removeList.locator('option[value="'+id+'"]').waitFor({state:'attached'})
      assert.deepEqual(await inventory(),order)
    }
    await start(order,true,ui,'#passage-start',next)
    if(saved===stable30 || saved===stable31){
      assert.deepEqual(await p.evaluate(async()=>[
        Reflect.get(window,'SugarCube').Save.slots.count(),(await Reflect.get(window,'idb').getSaveDetails()).length,
        document.querySelectorAll('dialog[open],[data-swn-shade],#passages[inert]').length
      ]),[0,0,0],'No unrelated slot or surviving overlay across reload')
    }
    if(separateAdapters)await assertWeatherOff(p)
    else if(rollbackTest){
      if(step===1){
        await weatherSettings(p,'静态',45)
        prefs=JSON.stringify({...JSON.parse(prefs!),next2:{weatherMode:'static',weatherStrength:45}})
      }
      assert.equal(await p.evaluate(()=>localStorage.getItem('soft-wet.weather.v1')),null)
      await assertWeatherOff(p) // title never decodes, even on upgrade
      if(step===3){
        await weatherSettings(p,'关闭')
        const record=JSON.parse(prefs!)
        assert.equal(record.next2.weatherMode,'static')
        record.next2.weatherMode='off'
        prefs=JSON.stringify(record)
        await assertWeatherOff(p)
        check('Embedded weather preference preserved through a 1.0 edit. Disabled without a separate ZIP or listener')
      }
    }
    if(!prefs){
      await largeText()
      await grip.press('ArrowLeft')
    }
    await p.locator('.edge[data-side=left] .grip').waitFor()
    const current=await p.evaluate(()=>localStorage.getItem('soft-wet.next.game.v1'))
    assert.ok(current)
    prefs??=current
    assert.equal(current,prefs)
    await p.waitForFunction(()=>Math.abs(parseFloat(getComputedStyle(
      document.querySelector('#passage-start > #passage-content')!).fontSize)-19.2)<.01)
    await opener.click()
    assert.equal(await modal.getByRole('slider',{name:'正文字号'}).inputValue(),'120')
    if(separateAdapters)assert.equal(await modal.getByRole('button',{name:'查找设置'}).count(),Number(next.zip!==stable20[1]))
    if((separateAdapters||saved[0]==='1.0.0') && step>0){
      if(saved===stable22){
        await modal.getByRole('button',{name:'界面外观',exact:true}).click()
        const light=modal.getByRole('radio',{name:'轻动态',exact:true})
        assert.equal(await light.isChecked(),step>1)
        if(step===1)await light.check()
        for(const name of ['雨滴汇流','表冠动效','返回正文时提示原处']){
          const control=modal.getByRole('switch',{name,exact:true})
          if(step===2)assert.equal(await control.count(),0)
          else{
            assert.equal(await control.isChecked(),step===3)
            if(step===1)await control.check()
          }
        }
      }
      await modal.getByRole('button',{name:'快捷工具'}).click()
      for(const group of ['页面增强','手势与停靠']){
        const summary=modal.locator('summary').filter({hasText:group})
        if(await summary.count())await summary.click()
      }
      const compact=modal.getByRole('switch',{name:'侧栏紧凑状态条'})
      if(step===1)await compact.check()
      if(step===2){
        if(separateAdapters)assert.ok(await compact.isChecked())
        else assert.equal(await compact.count(),0)
        await modal.getByRole('switch',{name:'向内轻扫开合'}).uncheck()
      }
      if(step===3){
        assert.equal(await compact.isChecked(),true)
        assert.equal(await modal.getByRole('switch',{name:'向内轻扫开合'}).isChecked(),false)
      }
      if(step<3){
        await modal.getByRole('button',{name:'保存',exact:true}).click()
        const record=JSON.parse(prefs)
        if(step===1)record.next2={...record.next2,compactStats:true,
          ...saved===stable22?{weatherMode:'light',rainFlow:true,prismMotion:true,readingCue:true}:{}}
        else record.edgeSwipe=false
        const written=await p.evaluate(()=>localStorage.getItem('soft-wet.next.game.v1'))
        assert.ok(written)
        assert.deepEqual(JSON.parse(written),record)
        prefs=written
      }else await p.keyboard.press('Escape')
    }else await p.keyboard.press('Escape')
    step++
    await modal.waitFor({state:'hidden'})
    assert.ok(await opener.evaluate(n=>n.matches(':focus')))
    check(next.version+' · '+next.zip+' · '+(retained.length?retained.length+' extra ZIPs retained':'main only')+
      ', same saved data, 120%, left grip and settings focus')
  }
}
async function adaptersFirst(){
  await install(compat)
  await start(compat)
  assert.equal(await p.locator('[data-swc-package],#sf-dependency').count(),0)
  check('Adapters without a host and with missing targets: no UI or dependency warning')
  await install([ui])
  const partial=[...compat,ui]
  await start(partial)
  await moduleState(p,true)
  check('Only the two preinstalled targets can activate their adapters')
  await install([hub,npc,ce])
  const all=[...partial,hub,npc,ce]
  await start(all)
  await checkModHub(p)
  await checkMapleBirch(p)
  await enterStore(p,'start2')
  await checkAvatars(p,true,true,false)
  check('Adapters before the main package and user-installed targets: native manager, settings and social')
}
async function partnersAlone(){
  const all=[hub,npc,ce,ui]
  await install(all)
  await start(all)
  await p.locator('.modhub-sidebar-entry > button').click()
  const list=p.locator('#modHubModManageContainer')
  await list.waitFor()
  await p.locator('#customOverlay .customOverlayClose').click()
  await list.waitFor({state:'hidden'})
  await setAvatarModule(p,false,false)
  await reboot(all)
  await moduleState(p,false)
  await setAvatarModule(p,true,false)
  await reboot(all)
  await checkAvatars(p,false,true)
  await reboot(all)
  await checkCheats(p,false,check)
  await reboot(all)
  await checkDeadwood(p,false,check)
  check('Main with no adapters: all five original providers retained their actions')
}
async function compatibilityMatrix(){
  const base=[hub,npc,ce,ui]
  await install(base)
  await start(base)
  await checkAvatars(p,false,true)
  check('Main UI alone with all providers leaves both avatar sources untouched')
  await reboot(base)
  await install(compat)
  const all=[...base,...compat]
  await start(all)
  await checkAvatars(p,true,true)
  await reboot(all)
  const name='SoftWetCompat-NPCAvatars'
  await manage()
  await remove(name)
  const remaining=all.filter(id=>id!==name)
  await start(remaining)
  await checkAvatars(p,false,true)
  await reboot(remaining)
  await checkModHub(p)
  check('Removed only the avatar adapter, retained both sources and the working manager')
}

async function ecology(){
  const base=[hub,npc,ce],all=[...base,ui,...compat]
  await install(base)
  await start(base)
  await checkAvatars(p,false,true)
  check('Mixed baseline: both original avatar providers active without Next')
  await reboot(base)
  await install([ui,...compat])
  await start(all)
  await mixedProfile(p,async()=>{await reboot(all);return p},check)
  await reboot(all)
  await manage()
  await remove(ui)
  base.push(...compat)
  await start(base)
  await mixedWithdrawal(p,async()=>{await reboot(base);return p},check)
}
async function deadwood(){
  const base=[hub],all=[hub,ui,...compat]
  await install(base)
  await start(base)
  await checkDeadwood(p,false,check)
  await reboot(base)
  await install([ui,...compat])
  await start(all)
  await largeText()
  await checkDeadwood(p,true,check)
  await reboot(all)
  await manage()
  await remove(ui)
  base.push(...compat)
  await start(base)
  await checkDeadwood(p,false,check)
  check('Deadwood and ModHub retained; guide, equipment and native outcomes after removing Next')
}
async function cheats(){
  const base=[hub,ce],all=[...base,ui,...compat]
  await install(base)
  await start(base)
  await checkCheats(p,false,check)
  await reboot(base)
  await install([ui,...compat])
  await start(all)
  await largeText()
  await checkCheats(p,true,check)
  await reboot(all)
  await manage()
  await remove(ui)
  base.push(...compat)
  await start(base)
  await checkCheats(p,false,check)
  check('CE and ModHub still active after withdrawing Next; original controls and results restored')
}
async function avatars(){
  const base=[hub,npc],all=[...base,ui,...compat]
  await install(base)
  await start(base)
  await checkAvatars(p,false,true)
  check('Late avatar installation: upstream duplicates persist without Next')
  await reboot(base)
  await install([ui,...compat])
  await start(all)
  await largeText()
  await checkAvatars(p,true,true)
  check('Both sources: one visible portrait per character, style, expression, scrolling, fallback and rebuild')
  await reboot(all)
  await setAvatarModule(p,false)
  await reboot(all)
  await checkAvatars(p,true,false)
  check('Standalone portraits after disabling the overlapping module: same style, expression and ratios')
  await reboot(all)
  await setAvatarModule(p,true)
  await reboot(all)
  await moduleState(p,true)
  await manage()
  await remove(ui)
  base.push(...compat)
  await start(base)
  await checkAvatars(p,false,true)
  check('Removing Next restores original dual output; module and upstream preferences restored')
}
try{
  await start([],false)
  if(authorTest)await extensions()
  else if(scenario==='host-order')await hostOrder()
  else if(readingTest)await coldReading()
  else if(weatherTest){
    await install([ui])
    await start([ui])
    await assertWeatherOff(p)
    check('Only the main ZIP added. No separate weather entry or plugin')
    await checkWeatherOpening(p,check)
    await checkWeather(p,check)
  }
  else if(scenario==='shortcuts'){
    await singleAt120()
    await bedroom(p)
    await checkLiveShortcuts(p,check)
  }
  else if(scenario==='layers'){
    const all=[hub,npc,ce,ui,...compat]
    await install(all)
    await start(all)
    await largeText()
    await bedroom(p)
    await checkLayers(p,check)
  }
  else if(scenario==='immersive'){
    await singleAt120()
    const {checkReadingTrip}=await import('./review/layout/immersion.mts')
    await checkReadingTrip(p,check)
    await checkLiveImmersion(p,check)
  }
  else if(pageFindTest){
    const all=[...patchIds,ui]
    await install(all)
    await start(all)
    const {checkPageFind}=await import('./review/layout/page-find.mts')
    await checkPageFind(p,check)
  }
  else if(scenario==='jumps'){
    const all=[...patchIds,ui]
    await install(all)
    await start(all)
    await largeText()
    await bedroom(p)
    await checkJumps(p,check)
  }
  else if(scenario==='round-plan'){
    await singleAt120()
    await bedroom(p)
    await checkRoundPlan(p,check)
  }
  else if(scenario==='catalog'){
    await install(names)
    await start(names)
    await bedroom(p)
    await checkCatalog(p,check)
  }
  else if(scenario==='owned'){
    await install(names)
    await start(names)
    const {checkOwned}=await import('./review/layout/shop-owned.mts')
    await checkOwned(p,check)
  }
  else if(scenario==='market'){
    await install(names)
    await start(names)
    await checkShopTools(p,check)
  }
  else if(scenario==='slot-cards'){
    await install(names)
    await start(names)
    await exerciseOverlay(p,'saves','rail',async()=>{
      check('Title save warnings and controls '+JSON.stringify(await checkTitleWarnings(p)))
    })
    await checkSaveCards(p,check)
  }
  else if(scenario==='wardrobe'){
    await install(names)
    await start(names)
    await checkShelf(p,check)
  }
  else if(scenario==='appearance'){
    await install(names)
    await start(names)
    await bedroom(p)
    await checkSettingsSearch(p)
    await checkLiveFeedback(p,[])
    await appearanceNext(p)
    check('Reading column, centered standalone links, font name, reset, color contrast in all 3 themes and both glass states')
    await checkCompactStats(p)
    check('Compact stat meters retain all ten native values and the last sidebar action at narrow high text size')
  }
  else if(sessionTest){
    await install(names)
    await start(names)
    await checkSessionSignals(p,check)
  }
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
  else if(upgradeTest)await upgrade()
  else if(visualTest){
    await install([hub,ui,...compat])
    await start([hub,ui,...compat])
    await checkTitleAppearance(p,check)
  }
  else if(importTest){
    await install([hub,ui,...compat])
    await start([hub,ui,...compat])
    await largeText()
    await enterStore(p,'title')
    await checkModHubImport(p,files.get(npc)!)
    check('ModHub imported a single ZIP, 16 → 17 items, deferred reload, focused the new title then the drawer entry')
    await reboot([hub,ui,...compat,npc])
    await checkAvatars(p,true,true)
    check('Imported avatar script and images verified after cold start')
  }
  else if(bundledRetention){
    const active=scenario==='retention-solo'
    const all=active?[...patchIds,ui]:patchIds
    if(all.length){
      await install(all)
      await start(all)
    }
    await checkRetention(p,active,check,profile)
  }
  else if(retentionTest){
    const active=scenario==='retention'
    const all=[...patchIds,hub,npc,ce,...(active?[ui,...compat]:[])]
    await install(all)
    await start(all)
    await checkRetention(p,active,check,profile)
  }
  else if(stabilityTest||mixedVisual){
    const all=[...patchIds,hub,npc,ce,ui,...compat]
    await install(all)
    await start(all)
    if(stabilityTest)await checkStability(p,p,check,20,'empty',profile)
    else if(scenario==='visual-progress')await checkProgress(p,check)
    else if(scenario==='visual-journey'){
      await bedroom(p)
      await checkLiveFeedback(p,compat)
      for(const visit of [checkCatalog,checkKitchen]){
        await visit(p,check)
        await p.evaluate(()=>{Reflect.get(window,'SugarCube').Engine.play('Bedroom')})
        await p.locator('#passage-bedroom').waitFor()
      }
      await checkTutorial(p,check)
    }
    else if(roomAppearance)await checkRoomAppearance(p,check)
    else if(glassAppearance)await checkGlassContrast(p,check)
    else if(partnerAppearance){
      await checkPartnerAppearance(p,check,[540,640,900])
      await freshTab()
      await start(all,false)
      const log=await checkStartupLog(p)
      check('ModHub · '+log+' masks both version labels at 1280 and 320 px, native close retained')
    }
    else await checkPlayAppearance(p,check)
  }
  else if(firstTest)await adaptersFirst()
  else if(nativePartners)await partnersAlone()
  else if(matrixTest)await compatibilityMatrix()
  else if(ecologyTest)await ecology()
  else if(scenario==='venues'){
    const ids=[hub,ui,...compat]
    await install(ids)
    await start(ids)
    await largeText()
    await venues(p,check)
  }
  else if(deadwoodTest)await deadwood()
  else if(cheatTest)await cheats()
  else if(avatarTest)await avatars()
  else if(mapleTest){
    const installed=[hub,ui,...compat]
    await install(installed)
    await start(installed)
    for(const enable of [false,true]){
      await setAvatarModule(p,enable)
      await freshTab()
      await start(installed,false)
      await moduleState(p,enable)
      check('MapleBirch module management at 320 px: 7 protected, '+(enable?'21 active':'20 active and one off')+' on next boot')
    }
    await largeText()
    await enterStore(p,'title')
    await mapleReading(p)
    check('MapleBirch: one change per label, real floating canvas across pages, 120% middle zone, restored preferences')
    await freshTab()
    await start(installed,false)
    await manage()
    await remove(ui)
    await start([hub,...compat])
    await moduleState(p,true)
    check('After UI removal: ModHub and all 28 MapleBirch modules retained')
  }
  else if(hubTest){
    const initial=hubAfterUI?[ui,hub,...compat]:[hub,ui,...compat]
    await install(initial)
    await start(initial)
    await checkLiveFeedback(p,compat)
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
    await start([hub,ui,...compat],false)
    await checkModHub(p,'reloaded')
    check('ModHub first on reopen: saved appearance, three native tabs and focus return at 320 px')
    await manage()
    await remove(ui)
    await start([hub,...compat])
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
      check('Wardrobe: folded portrait below the wide strip and above the narrow one. Fold and reopen at 764×429 without ResizeObserver errors')
      check('Wardrobe: selected category recovers focus after redraw. Reload retained worn shirt, selected category and outfit entry. '+controls+' original controls across open and return')
    }
    assert.equal(inactive+deps,0)
  }
  else await singlePackage()
  assert.deepEqual(failures,[])
  const report={source,bootHash,bundled,chrome:browser.version(),expected,partnerInputs,events}
  console.log('Verified bundled modules:',bundled?.length,'Chrome',report.chrome)
  const variant=withSocialFix?'-with-social-fix':''
  writeFileSync(resolve(folder,'../loader-'+expected[1]!.version+'-'+scenario+variant+'-'+source.slice(0,8)+'.json'),JSON.stringify(report,null,2))
} finally {
  await browser.close()
}
