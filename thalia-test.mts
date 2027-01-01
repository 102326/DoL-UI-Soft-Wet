import assert from 'node:assert/strict'
import { execFileSync } from 'node:child_process'
import { createHash } from 'node:crypto'
import type { Page } from 'playwright'
import type { StoneFree } from './sdk/connect'

// An optional, pinned input exercises the real callback without shipping game code
// or substituting a successful digest. All other cases run on a neutral page.
export function originalThaliaScript(){
  const apk=process.env.DOL_NEXT_THALIA_APK
  if(apk){
    const code=execFileSync(process.platform==='win32'?'python':'python3',['-c',
      "import sys,zipfile; sys.stdout.buffer.write(zipfile.ZipFile(sys.argv[1]).read('assets/www/custom_cordova_additions.js'))",apk])
    assert.equal(createHash('sha256').update(code).digest('hex'),'85eedca8c2c81c7d06b59f328f7ff0fab154756f4606c9c21015e8b7d1cc24ef')
    return code.toString()
  }
}

export async function checkThaliaBack(page:Page,host:string){
  const url='https://thalia.invalid/'
  await page.route(url,r=>r.fulfill({contentType:'text/html',body:'<!doctype html><body></body>'}))
  await page.goto(url)
  await page.addScriptTag({content:host})
  const code=originalThaliaScript()
  if(code)await page.addScriptTag({content:code})
  await page.evaluate(async original=>{
    const api:StoneFree=Reflect.get(window,Symbol.for('stone-free.next.host'))
    const slots:Record<string,EventListener>={}
    const channel={type:'backbutton',handlers:slots}
    const config={version:'0.5.13.8'}
    const cordova={platformId:'android',version:'14.0.1',plugins:{rnk:{}},
      require:(id:string)=>id==='cordova/channel'?{backbutton:channel}:{}}
    let nativeCalls=0,handled=0
    Object.assign(window,{StartConfig:config,cordova,SugarCube:{Dialog:{isOpen:()=>true,close:()=>nativeCalls++}}})
    if(original){
      // Capture the registration made by the unmodified deviceready listener.
      const listen=document.addEventListener.bind(document)
      Object.assign(document,{addEventListener(type:string,fn:EventListener){
        if(type==='backbutton')slots.game=fn
        else listen(type,fn)
      }})
      try{document.dispatchEvent(new Event('deviceready'))}finally{Reflect.deleteProperty(document,'addEventListener')}
      if(!slots.game)throw Error('Missing Thalia registration')
    }
    const other=()=>{nativeCalls++}
    const native=slots.game??other
    const digest=crypto.subtle.digest.bind(crypto.subtle)
    let pending:Promise<ArrayBuffer>|undefined
    crypto.subtle.digest=(algorithm,data)=>pending=digest(algorithm,data)

    type Outcome='skip'|'retain'|'route'
    async function verify(name:string,game:string,version:string,outcome:Outcome,
      duringHash?:(release:()=>void)=>void,live:EventListener=native){
      config.version=game
      cordova.version=version
      slots.game=live
      delete slots.extra
      pending=undefined
      handled=nativeCalls=0
      const release=api.onBack!(()=>{handled++;return true})
      duringHash?.(release)
      await pending
      const routed=slots.game!==live
      const event=new Event('backbutton',{cancelable:true})
      slots.game(event)
      release()
      const take=outcome==='route'
      if(!!pending!==(outcome!=='skip') || routed!==take || handled!==Number(take) || nativeCalls!==Number(!take) ||
         (take&&!event.defaultPrevented) || slots.game!==live)throw Error('Back routing: '+name)
    }
    const expected=original?'route':'retain'
    await verify('baseline','0.5.13.8','14.0.1',expected)
    await verify('patch','0.5.13.9','14.0.2',expected)
    await verify('next','0.5.14.8','14.0.2',expected)
    await verify('future','0.5.15.0','14.0.2','skip')
    await verify('next-changed','0.5.14.8','14.0.2','retain',undefined,other)
    await verify('changed','0.5.13.9','14.0.1','retain',undefined,other)
    await verify('old','0.5.12.13','14.0.1','skip')
    await verify('next-base','0.5.14.0','14.0.1',expected)
    cordova.platformId='ios'
    await verify('platform','0.5.13.9','14.0.2','skip')
    cordova.platformId='android'
    await verify('cancelled','0.5.13.9','14.0.2','retain',release=>release())
    await verify('late','0.5.13.9','14.0.2','retain',()=>{slots.extra=other})
    await verify('read-only','0.5.13.9','14.0.2','retain',()=>{
      Object.defineProperty(slots,'game',{writable:false})
    })
    Object.defineProperty(slots,'game',{writable:true})
    slots.second=other
    await verify('multiple','0.5.13.9','14.0.2','skip')
  },!!code)
  console.log('PASS simulated Android channel: version, platform, SHA-256, cancellation, single owner and restoration')
  console.log(code?'PASS original Thalia callback in offline Chrome':'SKIP original handler (set DOL_NEXT_THALIA_APK)')
}
