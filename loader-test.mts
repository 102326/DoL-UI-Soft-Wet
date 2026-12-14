// Opt-in home test. No persistent profile, game data, foreign ports or network assets.
import { chromium } from 'playwright'
import { createHash } from 'node:crypto'
import { createServer } from 'node:http'
import { once } from 'node:events'
import { readFileSync, writeFileSync } from 'node:fs'
import { resolve } from 'node:path'
import assert from 'node:assert/strict'

const hash=(data:Uint8Array)=>createHash('sha256').update(data).digest('hex')
const input=process.env.DOL_NEXT_HTML
if(!input || !process.argv.includes('--isolated-adult-test'))throw Error('Specify the approved build and opt in to the isolated 18+ test.')
const html=readFileSync(input)
const source=hash(html)
const builds=['9ecc02d91e481054bed564a4fe1975dd5c2e38edc051e9fac350ae5bebe282a5',
  'b2d2dc5902ed6009f574024ba5d1d0484a91d501d75263d91ae7815e5d8f6b02']
assert.ok(builds.includes(source),'Unexpected HTML input')
const folder=resolve(import.meta.dirname,'dist/mods')
const sums=readFileSync(resolve(folder,'SHA256SUMS.txt'),'utf8').trim().split('\n')
const names=['StoneFreeHost','DoLGameUI']
const expected=names.map((name,i)=>{
  const boot=JSON.parse(readFileSync(resolve(folder,name,'boot.json'),'utf8'))
  const file=name+'-'+boot.version+'.mod.zip'
  const zip=hash(readFileSync(resolve(folder,file)))
  assert.equal(sums[i],zip+'  '+file)
  return {name,version:boot.version as string,zip,script:hash(readFileSync(resolve(folder,name,boot.scriptFileList[0])))}
})
assert.equal(sums.length,2)
const browser=await chromium.launch({channel:'chrome'})
const context=await browser.newContext({viewport:{width:1280,height:800},serviceWorkers:'block'})
let p=await context.newPage()
context.setDefaultTimeout(8000)
context.setDefaultNavigationTimeout(45000)
const server=createServer((req,res)=>{
  if(req.url!=='/index.html'){res.writeHead(404);res.end();return}
  res.setHeader('Content-Type','text/html;charset=utf-8')
  res.end(html)
})
server.listen(0,'127.0.0.1');await once(server,'listening')
const addr=server.address()
if(!addr || typeof addr==='string')throw Error('Missing loopback binding')
const url='http://127.0.0.1:'+addr.port+'/index.html'
await context.route('**/*',r=>r.request().url()===url?r.continue():r.abort())
const events:string[]=[]
const failures:string[]=[]
let inactive=0, deps=0
context.on('weberror',e=>failures.push(e.error().message.slice(0,80)))
context.on('console',m=>{
  if(m.text().includes('[Soft & Wet Next] Inactive:'))inactive++
  if(/DependenceChecker.*DoLGameUI/.test(m.text()))deps++
})
await context.addInitScript(()=>{
  window.addEventListener('unhandledrejection',e=>{
    const target=e.reason?.target
    if(target instanceof HTMLImageElement && target.getAttribute('src')==='img/ui/weather/thermometer.png'){
      console.info('test: missing thermometer')
    }
  })
})
let thermometer=0
context.on('console',m=>{if(m.text()==='test: missing thermometer')thermometer++})
const check=(s:string)=>{events.push(s);console.log(s)}
function controls(){
  const opener=p.locator('#sw-next-settings')
  const grip=p.locator('.grip')
  const modal=p.locator('dialog[open]')
  const manager=p.frameLocator('#MyConfig')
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
  modUtils:{version:string;getModListName():string[];getModZip:(id:string)=>RecordOfMod}
}
async function start(ids:string[],reload=true){
  if(reload)await p.reload({waitUntil:'domcontentloaded'})
  else await p.goto(url,{waitUntil:'domcontentloaded'})
  await p.waitForSelector('#passage-start',{timeout:30000})
  const gate=p.locator('#ui-dialog input[type=checkbox]')
  if(await gate.isVisible()){
    await gate.check()
    await p.locator('#ui-dialog button').filter({hasText:/^Enter$/i}).click()
    await p.locator('#ui-overlay.open').waitFor({state:'hidden'})
  }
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
          const member=await loaded.zip.file(info.bootJson.scriptFileList[0]!).async('uint8array')
          const runtime=info.cache.scriptFileItems.items
          if (runtime.length!==1 || await digest(new TextEncoder().encode(runtime[0]!.content))!==await digest(member))
            throw Error('Script cache differs: '+name)
          entries.push({name,version:info.version,zip:await digest(bytes),script:await digest(member)})
        }
      }finally{db.close()}
    }
    return {game:StartConfig.version,loader:modUtils.version,order,entries}
  },names)
  assert.equal(result.game,'0.5.12.13')
  assert.equal(result.loader,'2.101.1')
  assert.deepEqual(result.order,ids)
  assert.deepEqual(result.entries,expected.filter(m=>ids.includes(m.name)))
  const paired=ids.length===2
  assert.equal(await opener.count(),paired?1:0)
  assert.equal(await grip.count(),paired?1:0)
  assert.equal(await p.locator('[data-sw-next]').count(),paired?2:0)
  check('Loader '+result.loader+' / '+result.game+' · '+(ids.join(' → ')||'native'))
}
try {
  await start([],false)
  await manage()
  await manager.locator('#MyConfig_field_AddMod_I').setInputFiles(sums.map(line=>resolve(folder,line.split('  ')[1]!)))
  await manager.locator('#MyConfig_field_AddMod_b').click()
  for(const name of names)await removeList.locator('option[value="'+name+'"]').waitFor({state:'attached'})
  await start(names)
  await opener.click()
  await modal.waitFor()
  const font=modal.getByRole('slider',{name:'正文字号'})
  for(let i=0;i<4;i++)await font.press('ArrowRight')
  assert.equal(await font.inputValue(),'120')
  await modal.locator('.save').click()
  await p.waitForFunction("document.activeElement?.id==='sw-next-settings'")
  const fontSize=()=>p.locator('#passages > .passage').last().evaluate(el=>parseFloat(getComputedStyle(el).fontSize))
  // Native 0.2 s easing outlives the sheet's close. Wait for the actual computed target.
  const applied=()=>p.waitForFunction("Math.abs(parseFloat(getComputedStyle(document.querySelector('#passages > .passage')).fontSize)-19.2)<.01")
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
  await p.locator('#passages button').filter({hasText:/Start Game!/i}).click()
  await p.locator('#passage-start2').waitFor()
  await opener.click()
  assert.equal(await font.inputValue(),'120')
  await modal.locator('.close').click()
  await modal.waitFor({state:'hidden'})
  const journal=p.locator('#overlayButtons button').filter({hasText:/^JOURNAL$/i})
  const original=await journal.elementHandle()
  assert.ok(original)
  await journal.evaluate(el=>el.addEventListener('click',()=>el.dataset.testCalls=String(Number(el.dataset.testCalls||0)+1)))
  await grip.click()
  await p.locator('#shortcuts button').filter({hasText:'日志'}).click()
  await p.locator('#customOverlay[data-overlay=journal]').waitFor()
  await grip.waitFor({state:'hidden'})
  assert.equal(await journal.getAttribute('data-test-calls'),'1')
  await p.locator('.customOverlayClose').click()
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
  await p.setViewportSize({width:1280,height:800})
  // A fresh tab on the same isolated origin starts at the title without a session passage.
  await p.close()
  p=await context.newPage()
  ;({opener,grip,modal,manager,removeList}=controls())
  await start(names,false)
  await manage()
  await remove('StoneFreeHost')
  await start(['DoLGameUI'])
  assert.ok(inactive && deps)
  check('UI alone: dependency warning and no UI mount')
  await manage()
  await remove('DoLGameUI')
  await start([])
  assert.equal(await p.locator('[data-sw-next-tools]').count(),0)
  check('Pair removed; native layout')
  assert.ok(failures.every(e=>e==='Event') && failures.length===thermometer,JSON.stringify(failures))
  const report={source,chrome:browser.version(),expected,events,thermometer}
  console.log(report)
  writeFileSync(resolve(folder,'../loader-'+source.slice(0,8)+'.json'),JSON.stringify(report,null,2))
} finally {
  await browser.close()
  server.close()
}
