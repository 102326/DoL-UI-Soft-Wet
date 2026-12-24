import assert from 'node:assert/strict'
import type {Locator,Page} from 'playwright'
import type {StoneFree} from '../../sdk/connect'
import {originalThaliaScript} from '../../thalia-test.mts'
import {settle} from './desk-settings.mts'
import {enterReader} from './immersion.mts'
import {exerciseOverlay} from './overlay-path.mts'

// A separate author panel can open in response to a hotkey without
// dismissing a native window or the UI's own dialog underneath.
export async function checkLayers(p:Page,report:(s:string)=>void,back=()=>p.keyboard.press('Escape')){
  const tool=await p.evaluateHandle(()=>{
    const host:StoneFree=Reflect.get(window,Symbol.for('stone-free.next.host'))
    const counts={renders:0,releases:0}
    const handle=host.registerPanel({id:'sf-layer-check',title:'回焦检查',render({element,signal}){
      counts.renders++
      element.textContent='检查当前窗口'
      signal.addEventListener('abort',()=>counts.releases++,{once:true})
    }})
    return {counts,open:(button:HTMLElement)=>handle.open(button),dispose:handle.dispose}
  })
  const focus=(loc:Locator)=>loc.evaluate(n=>n.matches(':focus'))
  const locks=()=>p.evaluate(()=>[document.documentElement,document.body,document.querySelector('#story')!].map(el=>
    [el.hasAttribute('inert'),getComputedStyle(el).overflowY,getComputedStyle(el).pointerEvents]))
  const baseline=await locks()
  const top=p.getByRole('dialog',{name:'回焦检查'})
  let times=0
  async function above(from:Locator){
    await from.focus()
    assert.ok(await focus(from))
    const saved=await locks()
    await from.evaluate((el,panel)=>panel.open(el as HTMLElement),tool)
    await top.waitFor()
    await settle(p)
    assert.ok(await focus(top.getByRole('button',{name:'关闭'})))
    await back()
    await top.waitFor({state:'hidden'})
    await settle(p)
    times++
    assert.deepEqual(await tool.evaluate(api=>api.counts),{renders:times,releases:times})
    assert.deepEqual(await locks(),saved)
    assert.ok(await focus(from),'Expected focus on the underlying control')
  }
  try{
    await enterReader(p)
    const actions=p.locator('.reader-tools')
    const previous=actions.getByText('回看',{exact:true})
    await previous.tap()
    const book=p.getByRole('dialog',{name:'阅读回看'})
    const close=book.getByRole('button',{name:'关闭',exact:true})
    await book.waitFor()
    await above(close)
    await back()
    await book.waitFor({state:'hidden'})
    await settle(p)
    assert.ok(await focus(previous))
    assert.equal(await p.locator('[data-swn-immersive]').count(),1)
    const status=actions.getByText('状态',{exact:true})
    await status.tap()
    const peek=p.getByRole('dialog',{name:'角色状态'})
    await peek.waitFor()
    assert.equal(await p.locator('#story[inert]').count(),1)
    await back()
    await peek.waitFor({state:'hidden'})
    await settle(p)
    assert.ok(await focus(status))
    assert.equal(await p.locator('#story[inert]').count(),0)
    await back()
    await p.locator('.grip').waitFor()
    await settle(p)
    assert.ok(await focus(p.locator('.grip')))
    assert.deepEqual(await locks(),baseline)
    report('Reader and history under a separate panel, then status and reader: one layer per dismissal, original focus and scroll locks')
    await exerciseOverlay(p,'journal','rail',async()=>{
      const section=p.locator('#customOverlay > :last-child')
      const y=await section.evaluate(el=>{
        el.scrollTop=el.scrollHeight
        return el.scrollTop
      })
      assert.ok(y>0,'Expected a long native journal')
      const anchor=p.locator('#customOverlay [data-swn-jumps] button:enabled, #customOverlay > button.customOverlayClose').first()
      await above(anchor)
      assert.equal(await section.evaluate(el=>el.scrollTop),y)
      assert.equal(await p.locator('#passages[data-swn-window=journal]').count(),1)
    })
    assert.deepEqual(await locks(),baseline)
    await tool.evaluate(api=>{
      const entry=document.createElement('button')
      entry.textContent='临时入口'
      document.body.append(entry)
      entry.focus({preventScroll:true})
      api.open(entry)
      entry.remove()
    })
    await top.waitFor()
    await back()
    await top.waitFor({state:'hidden'})
    await settle(p)
    assert.deepEqual(await tool.evaluate(api=>api.counts),{renders:3,releases:3})
    assert.ok(await p.evaluate(()=>document.activeElement===document.body))
    assert.deepEqual(await locks(),baseline)
    report('Long journal kept its scroll position under another panel. A detached trigger did not redirect focus')
  }finally{
    await tool.evaluate(api=>api.dispose())
    await tool.dispose()
  }
}

export async function checkDeskLayers(p:Page,url:string){
  await p.goto(url+'?rail')
  await p.locator('template#duty-journal').evaluate(el=>{
    const entry=document.createElement('p')
    entry.textContent='值班员再次检查信号灯。'.repeat(600)
    ;(el as HTMLTemplateElement).content.append(entry)
  })
  const code=originalThaliaScript()
  const report=(s:string)=>console.log('PASS layers: '+s)
  if(!code)return checkLayers(p,report)
  // The optional capture is confined to this neutral desk. Never send
  // deviceready to the live game or call the real device from here.
  await p.addScriptTag({content:code})
  const bridge=await p.evaluateHandle(()=>{
    const handlers:Record<string,EventListener>={}
    const channel={type:'backbutton',handlers}
    const cordova={platformId:'android',version:'14.0.1',plugins:{rnk:{}},
      require:(name:string)=>name==='cordova/channel'?{backbutton:channel}:{}}
    if('cordova' in window || 'SugarCube' in window)throw Error('Expected a neutral desk')
    Object.assign(window,{cordova})
    const listen=document.addEventListener.bind(document)
    Object.assign(document,{addEventListener(type:string,fn:EventListener){
      if(type==='backbutton')handlers.game=fn
      else listen(type,fn)
    }})
    try{document.dispatchEvent(new Event('deviceready'))}finally{Reflect.deleteProperty(document,'addEventListener')}
    const native=handlers.game
    if(!native)throw Error('Missing Thalia back callback')
    const ready=()=>handlers.game!==native && Object.keys(handlers).length===1
    return {ready,back(){
      if(!ready())throw Error('Expected one active back subscriber')
      const event=new Event('backbutton',{cancelable:true})
      handlers.game!(event)
      return event.defaultPrevented
    },released:()=>handlers.game===native && Object.keys(handlers).length===1}
  })
  try{
    await checkLayers(p,report,async()=>{
      await p.waitForFunction(b=>b.ready(),bridge)
      assert.ok(await bridge.evaluate(b=>b.back()))
    })
    assert.ok(await bridge.evaluate(b=>b.released()))
    report('Original callback restored after simulated Android channel dismissals')
  }finally{await bridge.dispose()}
}
