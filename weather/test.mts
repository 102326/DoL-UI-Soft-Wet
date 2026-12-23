// Offline. The workbench supplies Stone Free and Next. The fixture supplies
// only the game signals and a read-only package reader. No game or saves.
import assert from 'node:assert/strict'
import {createHash} from 'node:crypto'
import {resolve} from 'node:path'
import {pathToFileURL} from 'node:url'
import {readFileSync} from 'node:fs'
import {chromium} from 'playwright'
import {condition,labels} from './conditions.ts'
import {weatherSettings} from '../review/layout/weather.mts'
import {settle} from '../review/layout/desk-settings.mts'

const dir=resolve(import.meta.dirname,'../dist/weather')
const product='SoftWetWeather'
const root=resolve(dir,product)
const boot=JSON.parse(readFileSync(resolve(root,'boot.json'),'utf8'))
const script=readFileSync(resolve(root,boot.scriptFileList[0]),'utf8')
const archive=product+'-'+boot.version+'.mod.zip'
const digest=createHash('sha256').update(readFileSync(resolve(dir,archive))).digest('hex')
assert.equal(readFileSync(resolve(dir,'SHA256SUMS.txt'),'utf8'),digest+'  '+archive+'\n')
assert.deepEqual(boot.scriptFileList,['soft-wet-weather.js'])
assert.deepEqual(boot.imgFileList,[])
assert.deepEqual(boot.additionFile,['README.md',...Object.keys(labels).map(name=>'ribbons/'+name+'.webp')])
const assets=Object.fromEntries(boot.additionFile.slice(1).map((name:string)=>{
  const bytes=readFileSync(resolve(root,name))
  assert.deepEqual(bytes,readFileSync(resolve(import.meta.dirname,name)))
  return [name,bytes.toString('base64')]
}))
const modules=JSON.parse(readFileSync(resolve(dir,product+'.modules.json'),'utf8')) as string[]
assert.ok(modules.every(m=>m==='sdk/connect.ts'||m.startsWith('weather/')&&!/test|bake/.test(m)))
assert.doesNotMatch(script,/setInterval|setTimeout|requestAnimationFrame|getContext\(|\.setTemperature|\.Engine\.|\.variables\s*=/)
const valid={combat:0,outside:1,precipitation:'rain',fog:.8,temperature:10,insideTemperature:18}
assert.equal(condition(valid),'rain')
assert.equal(condition({...valid,precipitation:'snow'}),'snow')
assert.equal(condition({...valid,precipitation:'none'}),'fog')
assert.equal(condition({...valid,outside:0}),'condensation')
for(const change of [{combat:1},{combat:null},{outside:'1'},{outside:undefined},{precipitation:null},
  {precipitation:'none',fog:.299},{precipitation:'none',fog:2},{outside:0,insideTemperature:17.99},
  {outside:0,temperature:NaN},{outside:0,precipitation:'none',fog:0}])
  assert.equal(condition({...valid,...change}),undefined)
const browser=await chromium.launch({channel:'chrome'})
const errors:string[]=[]
try{
  const p=await browser.newPage({offline:true,hasTouch:true,viewport:{width:1280,height:800}})
  p.setDefaultTimeout(4500)
  p.on('pageerror',e=>errors.push(e.message))
  const url=pathToFileURL(resolve(dir,'../desk.html')).href+'?rail'
  const inject=async(order:'early'|'missing'|'normal')=>{
    await p.goto(url)
    await p.locator('#sw-next-settings').waitFor()
    await p.evaluate(({assets,version,order})=>{
      const mod=Reflect.get(window,'modUtils'),base=mod.getModListName()
      const get=mod.getMod
      mod.getModListName=()=>order==='early'?['SoftWetWeather',...base]:
        order==='missing'?['SoftWetWeather']:[...base,'SoftWetWeather']
      mod.getMod=(key:string)=>key==='SoftWetWeather'?{version}:get(key)
      const page=document.querySelector<HTMLElement>('.passage')!
      page.dataset.passage='Harbour'
      const state={passage:'Harbour',variables:{outside:1,weatherObj:{},combat:0}}
      const sky={precipitation:'rain',fog:0,temperature:10,insideTemperature:20}
      Reflect.set(window,'SugarCube',{State:state})
      Reflect.set(window,'Weather',sky)
      const record={read:[] as string[],hooks:0,late:false,unblock:()=>{},corrupt:'',state,sky}
      Reflect.set(window,'fixture',record)
      const jquery=Reflect.get(window,'jQuery')
      Reflect.set(window,'jQuery',(node:Document)=>{
        const original=jquery(node)
        return {on(names:string,callback:()=>void){
          if(names.includes('.sww'))record.hooks+=names.split(' ').length
          original.on(names,callback)
        },off(names:string,callback:()=>void){
          if(names.includes('.sww'))record.hooks-=names.split(' ').length
          original.off(names,callback)
        }}
      })
      mod.getModZip=(id:string)=>id==='SoftWetWeather'?{getZipFile:async()=>({
        file(path:string){
          if(record.corrupt==='missing')return null
          return {async:async(format:string)=>{
            if(format!=='base64')throw Error('Unexpected format')
            record.read.push(path)
            if(record.late)await new Promise<void>(ok=>{record.unblock=ok})
            const data=assets[path]!
            return record.corrupt==='decode'?data.slice(0,48):data
          }}
        }
      })}:undefined
    },{assets,version:boot.version,order})
    await p.addScriptTag({content:script})
    await settle(p)
  }
  const control=p.locator('#sw-weather-settings')
  const layer=p.locator('#sw-weather-ribbons')
  const status=()=>p.evaluate(()=>{
    const r=Reflect.get(window,'fixture')
    const n=document.getElementById('sw-weather-ribbons')
    return {hooks:r.hooks,loads:r.read.length,layer:!!n,css:document.querySelectorAll('style[data-sww-rules]').length,
      animations:n?.getAnimations({subtree:true}).filter(a=>a instanceof CSSAnimation).length??0}
  })
  const off=async(loads:number)=>{
    await settle(p)
    assert.deepEqual(await status(),{hooks:0,loads,layer:false,css:0,animations:0})
  }
  for(const order of ['early','missing'] as const){
    await inject(order)
    assert.equal(await control.count(),0)
    await off(0)
  }
  await p.evaluate(()=>localStorage.setItem('soft-wet.weather.v1','{"mode":"light"'))
  await inject('normal')
  assert.equal(await control.count(),1)
  await off(0)
  await weatherSettings(p,'轻动态',70)
  await layer.waitFor()
  await settle(p)
  assert.deepEqual(await status(),{hooks:3,loads:1,layer:true,css:1,animations:2})
  await p.evaluate(()=>{for(let i=0;i<100;i++)document.dispatchEvent(new Event(':onWeatherChange'))})
  await settle(p)
  assert.equal((await status()).loads,1)
  await weatherSettings(p,'静态',90)
  assert.equal((await status()).animations,0)
  assert.equal((await status()).loads,1)
  await inject('normal')
  await layer.waitFor()
  await settle(p)
  assert.equal(await layer.getAttribute('data-mode'),'static')
  assert.equal(await layer.evaluate(n=>getComputedStyle(n).opacity),'0.9')
  const signal=async(outside:number,precipitation:string,fog:number,combat=0)=>{
    await p.evaluate(data=>{
      const f=Reflect.get(window,'fixture')
      f.state.variables.outside=data.outside
      f.state.variables.combat=data.combat
      f.sky.precipitation=data.precipitation
      f.sky.fog=data.fog
      document.dispatchEvent(new Event(':onWeatherChange'))
    },{outside,precipitation,fog,combat})
  }
  for(const [w,h] of [[1280,800],[320,480],[844,390]] as const){
    await p.setViewportSize({width:w,height:h})
    await settle(p)
    if(await p.locator('[data-swn-shade]').count())await p.locator('#ui-bar-toggle').tap()
    await settle(p)
    const geometry=await layer.evaluate(el=>{
      const r=el.getBoundingClientRect(),edge=[...el.children].map(n=>n.getBoundingClientRect())
      const text=document.getElementById('passages')!.getBoundingClientRect()
      return {width:innerWidth,height:innerHeight,usable:document.body.getBoundingClientRect().right,ribbon:[r.width,r.height],scrollWidth:document.documentElement.scrollWidth,
        left:edge[0]!.right-text.left,right:text.right-edge[1]!.left,
        through:edge.every(b=>!el.contains(document.elementFromPoint(b.x+b.width/2,b.y+b.height/2)))}
    })
    assert.ok(geometry.width===w && geometry.height===h && geometry.ribbon[0]===geometry.usable && geometry.ribbon[1]===h &&
      geometry.scrollWidth<=w && geometry.left<=11 && geometry.right<=11 && geometry.through,JSON.stringify(geometry))
  }
  await signal(1,'none',.6)
  await p.locator('[data-effect=fog]').waitFor()
  await signal(1,'snow',0)
  await p.locator('[data-effect=snow]').waitFor()
  await signal(0,'rain',0)
  await p.locator('[data-effect=condensation]').waitFor()
  await signal(0,'rain',0,1)
  await layer.waitFor({state:'detached'})
  await signal(1,'rain',0)
  await layer.waitFor()
  await p.evaluate(()=>document.getElementById('passages')!.removeAttribute('data-sw-next'))
  await layer.waitFor({state:'detached'})
  await p.evaluate(()=>document.getElementById('passages')!.setAttribute('data-sw-next',''))
  await layer.waitFor()
  const retired=await layer.elementHandle()
  assert.ok(retired)
  const loads=(await status()).loads
  await weatherSettings(p,'关闭')
  await off(loads)
  assert.ok(await retired.evaluate(n=>!n.isConnected && !n.getAttribute('style')?.includes('base64')))
  await retired.dispose()
  await signal(1,'snow',0)
  await off(loads)
  console.log('PASS weather: package isolation, missing or early, corrupt preference, three sizes, four signals, no replay on 100 events or intensity, static, reduced area, navigation and off')

  await p.setViewportSize({width:1280,height:800})
  await inject('normal')
  await off(0)
  await p.evaluate(()=>{Reflect.get(window,'fixture').late=true})
  await weatherSettings(p,'静态')
  await p.waitForFunction(()=>Reflect.get(window,'fixture').read.length===1)
  await weatherSettings(p,'关闭')
  await p.evaluate(()=>Reflect.get(window,'fixture').unblock())
  await off(1)
  await p.evaluate(()=>{Reflect.get(window,'fixture').late=false})
  let count=1
  for(const fault of ['missing','decode']){
    await p.evaluate(mode=>{Reflect.get(window,'fixture').corrupt=mode},fault)
    await weatherSettings(p,'轻动态')
    await p.waitForFunction(()=>JSON.parse(localStorage.getItem('soft-wet.weather.v1')!).mode==='off')
    if(fault==='decode')count++
    await off(count)
    await control.tap()
    const panel=p.getByRole('dialog',{name:'天气氛围'})
    await panel.getByText(/资源读取失败/).waitFor()
    await p.keyboard.press('Escape')
    await panel.waitFor({state:'hidden'})
  }
  await p.evaluate(()=>{Reflect.get(window,'fixture').corrupt=''})
  await weatherSettings(p,'静态')
  await layer.waitFor()
  await p.evaluate(()=>{Storage.prototype.setItem=()=>{throw new DOMException('Unavailable','QuotaExceededError')}})
  await control.tap()
  const form=p.getByRole('dialog',{name:'天气氛围'})
  await form.getByRole('radio',{name:'关闭'}).check()
  await form.getByRole('button',{name:'保存'}).tap()
  await form.getByText(/暂时无法保存/).waitFor()
  await off(count+1)
  assert.deepEqual(errors,[])
  console.log('PASS weather: off during decompression, missing and corrupt WebP, retry, full storage still releases effect')
}finally{await browser.close()}
