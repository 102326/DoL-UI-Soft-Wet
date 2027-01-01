// Isolated English 0.5.14.8 fixture with Loader 2.102.0. No live server.
import assert from 'node:assert/strict'
import {createHash} from 'node:crypto'
import {readFileSync,realpathSync} from 'node:fs'
import {resolve,sep} from 'node:path'
import {chromium} from 'playwright'
import {exerciseOverlay} from './review/layout/overlay-path.mts'
import {readInstalled} from './review/layout/installed.mts'
import {checkRoundFind} from './review/layout/round-plan.mts'

assert.ok(process.argv.includes('--isolated-adult-test') && process.env.DOL_NEXT_514_DIR)
const root=realpathSync(process.env.DOL_NEXT_514_DIR)
const hash=(bytes:Buffer)=>createHash('sha256').update(bytes).digest('hex')
const files=new Map<string,Buffer>()
for(const [name,digest] of Object.entries({
  'test.html':'9ec0fd7c0c27ccb5964005b6aa7e0479cb7cea25d4283db92495090dac40abf2',
  'engine2.js':'8654d2b998b8c0205e48484ac9f97848b28263cb53b5deb00eeb7cbd5138cd02',
  'thalia-before-sc2.js':'1b38ac88db89803ad9a7656d0b6285f5936dd1a0a1fba041da5b6e8f9686dae4',
  'thalia-p0-14d7c8d88418.js':'14d7c8d88418ca3ac1cfb99b3d36c25742aa3b8178155fec569a894db907ded7'
})){
  const bytes=readFileSync(resolve(root,name))
  assert.equal(hash(bytes),digest,name)
  files.set(name,bytes)
}
const mods=resolve(import.meta.dirname,'dist/mods')
const boot=(name:string)=>JSON.parse(readFileSync(resolve(mods,name,'boot.json'),'utf8'))
const ui='SoftWetNext',host='StoneFreeNext',version=boot(ui).version
const archive=resolve(mods,ui+'-'+version+'.mod.zip')
const digest=hash(readFileSync(archive))
const browser=await chromium.launch({channel:'chrome'})
try{
  const p=await browser.newPage({serviceWorkers:'block',hasTouch:true,viewport:{width:1280,height:800}})
  const errors:string[]=[]
  p.on('pageerror',e=>errors.push(e.message))
  p.setDefaultTimeout(6000)
  await p.route('**/*',async r=>{
    const u=new URL(r.request().url())
    if(u.origin!=='http://127.0.0.1')return r.abort()
    const name=decodeURIComponent(u.pathname.slice(1))
    if(name==='modList.json')return r.fulfill({json:[]})
    const body=files.get(name)
    if(body)return r.fulfill({body,contentType:name==='test.html'?'text/html; charset=utf-8':'application/javascript'})
    if(/^img\/[\w .\/-]+\.(png|svg|jpg|gif|webp)$/.test(name)&&!name.includes('..')){
      const path=realpathSyncSafe(resolve(root,name))
      if(path?.startsWith(root+sep))return r.fulfill({path})
    }
    await r.fulfill({status:404})
  })
  function realpathSyncSafe(file:string){try{return realpathSync(file)}catch{return undefined}}
  const gear=p.locator('#sw-next-settings'),modal=p.locator('dialog[open]')
  const slider=modal.getByRole('slider',{name:'正文字号'})
  async function start(enabled:boolean){
    await p.goto('http://127.0.0.1/test.html',{waitUntil:'domcontentloaded',timeout:45000})
    await p.locator('#passage-start').waitFor({timeout:45000})
    const box=p.locator('#ui-dialog #checkbox--verify')
    if(await box.isVisible()){
      await box.check()
      await p.locator('#ui-dialog button').filter({hasText:/^Enter$/i}).click()
    }
    const actual=await p.evaluate(readInstalled,[ui,host])
    assert.equal(actual.game,'0.5.14.8')
    assert.equal(actual.loader,'2.102.0')
    assert.deepEqual(actual.order,enabled?[ui]:[])
    assert.equal(actual.host,enabled?boot(host).version:undefined)
    if(enabled){
      assert.equal(actual.entries[0]!.zip,digest)
      assert.equal(actual.entries[0]!.version,version)
    }
    assert.equal(await gear.count(),Number(enabled))
    assert.equal(await p.locator('#passages[data-sw-next]').count(),Number(enabled))
    console.log(actual.game,actual.loader,actual.order,actual.host,actual.entries[0]?.zip)
  }
  async function change(add:boolean){
    await p.locator('#startBannerModLoaderGui').click()
    const gui=p.frameLocator('iframe#MyConfig')
    const list=gui.locator('#MyConfig_field_RemoveMod_s')
    if(add){
      await gui.locator('#MyConfig_field_AddMod_I').setInputFiles(archive)
      await gui.locator('#MyConfig_field_AddMod_b').click()
    }else{
      await list.selectOption(ui)
      await gui.locator('#MyConfig_field_RemoveMod_b').click()
    }
    await list.locator('option[value="SoftWetNext"]').waitFor({state:add?'attached':'detached'})
    await start(add)
  }
  await start(false)
  await change(true)
  await gear.click()
  await slider.fill('120')
  await modal.locator('.save').click()
  await p.waitForFunction(()=>document.activeElement?.id==='sw-next-settings')
  await change(false)
  await change(true)
  await gear.click()
  assert.equal(await slider.inputValue(),'120')
  await p.keyboard.press('Escape')
  await modal.waitFor({state:'hidden'})
  const active=p.locator('#passages > .passage:not(.passage-out)')
  await active.getByRole('button',{name:/Start Game!$/}).click()
  for(const dest of ['Orphanage Intro','Bedroom','Wardrobe','Shopping Centre Top','Clothing Shop']){
    if(dest==='Shopping Centre Top')await p.evaluate(n=>Reflect.get(window,'SugarCube').Engine.play(n),dest)
    else await active.locator('[data-passage="'+dest+'"]:visible').first().click()
    await p.waitForFunction(n=>Reflect.get(window,'SugarCube').State.passage===n,dest)
    if(dest==='Bedroom'){
      await p.waitForFunction(()=>Math.abs(parseFloat(getComputedStyle(
        document.querySelector('#passage-bedroom')!).fontSize)-19.2)<.01)
      for(const kind of ['journal','social'] as const)await exerciseOverlay(p,kind,'rail',async()=>{
        const find=p.locator('[data-swn-find]')
        await find.locator('button').first().click()
        await find.locator('input').fill('a')
        assert.match(await find.locator('output').innerText(),/^1\/[1-9]\d*$/)
        await find.locator('input').press('Escape')
      })
    }
    if(dest==='Wardrobe'){
      await p.locator('[data-swn-wardrobe=wide]').waitFor()
      await p.setViewportSize({width:390,height:800})
      await p.locator('[data-swn-wardrobe=compact]').waitFor()
      if(!await p.locator('#ui-bar.stowed').count())await p.locator('#ui-bar-toggle').tap()
      await p.locator('#ui-bar.stowed').waitFor()
      const tabs=p.locator('#wardrobeLinks .category-tab')
      const original=await tabs.first().elementHandle()
      const block=p.locator('.wardrobeTabsBlock')
      await block.evaluate(el=>el.setAttribute('data-sf-owner','fixture'))
      await p.locator('[data-swn-wardrobe-tools]').waitFor({state:'detached'})
      assert.equal(await original.evaluate(n=>n.isConnected),true)
      await block.evaluate(el=>el.removeAttribute('data-sf-owner'))
      await p.locator('[data-swn-wardrobe=compact]').waitFor()
      assert.ok(await block.evaluate(el=>el.scrollWidth<=el.clientWidth+1 &&
        document.documentElement.scrollWidth<=innerWidth))
      await tabs.first().tap()
      await p.locator('#wardrobeHeading').filter({hasText:/Clothing\s*-\s*All/}).waitFor()
      assert.equal(await p.locator('[data-swn-wardrobe-tools]').count(),1)
      await p.setViewportSize({width:1280,height:800})
    }
    assert.equal(await active.locator('.error').count(),0)
  }
  const shop=p.locator('[data-swn-store],[data-swn-shop]').first()
  await shop.waitFor()
  await p.evaluate(async()=>{
    const db=Reflect.get(window,'idb')
    if(!db.active || (await db.getSaveDetails()).length)throw Error('Expected empty QA storage')
    await db.saveState(1,'QA')
    if((await db.getSaveDetails()).length!==1)throw Error('Save not found')
    Reflect.get(window,'SugarCube').Engine.play('Bedroom')
  })
  await p.locator('#passage-bedroom').waitFor()
  await p.evaluate(async()=>{await Reflect.get(window,'idb').loadState(1)})
  await shop.waitFor()
  assert.equal(await p.evaluate(()=>Reflect.get(window,'SugarCube').State.passage),'Clothing Shop')
  await p.evaluate(()=>Reflect.get(window,'SugarCube').Engine.play('Possessed Fight Test'))
  await active.locator('a[data-passage="Possessed Fight"]').first().click()
  await p.locator('[data-swn-round-plan]').waitFor()
  await p.setViewportSize({width:360,height:640})
  if(!await p.locator('#ui-bar.stowed').count())await p.locator('#ui-bar-toggle').tap()
  await p.locator('#ui-bar.stowed').waitFor()
  await checkRoundFind(p)
  console.log('PASS narrow combat search and unchanged native selection')
  assert.deepEqual(errors,[])
  console.log('PASS removal, preferences, journal/social, native category, shop and reload')
}finally{await browser.close()}
