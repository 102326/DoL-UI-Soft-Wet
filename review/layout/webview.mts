import assert from 'node:assert/strict'
import type {Locator,Page} from 'playwright'

// The local runner checks the disposable APK, process, foreground task,
// input method and forwarded socket. This adapter never selects a device,
// installs a package or changes display settings. It requires a live WebView.
interface WindowDriver {
  assertForeground():void|Promise<void>
  resize(size:{width:number;height:number}):Promise<void>
}

export async function isolatedWebView(raw:Page,driver:WindowDriver){
  async function guard(){
    await driver.assertForeground()
    assert.equal(raw.url(),'file:///android_asset/www/index.html')
    assert.ok(await raw.evaluate(()=>document.hasFocus() && /Android/.test(navigator.userAgent) &&
      Reflect.get(window,'StartConfig')?.version==='0.5.13.8' &&
      Reflect.get(window,'modUtils')?.version==='2.102.0'),'Expected the isolated Thalia WebView')
  }
  await guard()
  const cdp=await raw.context().newCDPSession(raw)
  let touches=0
  async function contact(x:number,y:number){
    await guard()
    const inside=await raw.evaluate(({x,y})=>x>=0 && x<innerWidth && y>=0 && y<innerHeight &&
      window.visualViewport?.scale===1,{x,y})
    assert.ok(inside,'Outside the active WebView')
    await cdp.send('Input.dispatchTouchEvent',{type:'touchStart',touchPoints:[{x,y}]})
    try{await raw.waitForTimeout(56)}
    finally{await cdp.send('Input.dispatchTouchEvent',{type:'touchEnd',touchPoints:[]})}
    touches++
    await raw.waitForTimeout(210)
  }
  async function tap(loc:Locator,opts:{trial?:boolean}={}){
    assert.ok(Object.keys(opts).every(k=>k==='trial'),'Unsupported touch options')
    // Ask Playwright for actionability and stability without dispatching a
    // mouse click. A trial tap ends here, even on an enabled cheat action.
    await loc.click({trial:true})
    if(opts.trial)return
    const point=await loc.evaluate(n=>{
      const b=n.getBoundingClientRect(),x=b.x+b.width/2,y=b.y+b.height/2
      const hit=(n.getRootNode() as Document|ShadowRoot).elementFromPoint(x,y)
      return {x,y,hit:n.contains(hit),top:hit?.id||hit?.nodeName}
    })
    assert.ok(point.hit,'Obstructed '+loc+' '+JSON.stringify(point))
    await contact(point.x,point.y)
  }
  async function resize(size:{width:number;height:number}){
    await guard()
    await driver.resize(size)
    await guard()
    const actual=await raw.evaluate(()=>[innerWidth,innerHeight] as const)
    assert.ok(Math.abs(actual[0]-size.width)<=1 && Math.abs(actual[1]-size.height)<=1,
      'Unexpected WebView size '+actual.join(' × '))
  }
  // Existing WebViews cannot opt into hasTouch at context creation. Route
  // only the touch and sizing operations used by the shared player paths.
  // Keep evaluation, input, visibility, focus and session checks native.
  const locators=new Set(['locator','filter','first','last','nth','and','or','getByTitle','getByText',
    'getByLabel','getByRole','getByPlaceholder','getByTestId'])
  function wrap<T extends Page|Locator>(target:T):T{
    return new Proxy(target,{
      get(t,k){
        if(t===raw && k==='touchscreen')return {tap:contact}
        if(t===raw && k==='setViewportSize')return resize
        if(t!==raw && k==='page')return ()=>page
        if(t!==raw && k==='tap')return (opts?:{trial?:boolean})=>tap(t as Locator,opts)
        const fn=Reflect.get(t,k)
        if(typeof fn!=='function')return fn
        if(typeof k==='string' && locators.has(k))return (...args:unknown[])=>wrap(fn.apply(t,args))
        return fn.bind(t)
      }
    })
  }
  const page=wrap(raw)
  return {page,touches:()=>touches,detach:()=>cdp.detach()}
}
