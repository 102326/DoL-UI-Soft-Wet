// Called only by the opt-in home Loader run. Return geometry and the names of
// subscribed lifecycle events. No selectors from the page, HTML, text or pixels.
import assert from 'node:assert/strict'
import type {Page} from 'playwright'

export async function followPassage(page:Page) {
  const session=await page.evaluateHandle(()=>{
    const events:string[]=[]
    const lifecycle=[':passageinit',':passagestart',':passagerender',':passagedisplay',':passageend']
    const host: Window & { jQuery?: (doc:Document) => {
      on(name:string,run:()=>void):void; off(namespace:string):void
    }} = window
    const root=host.jQuery?.(document)
    if(!root) throw Error('No lifecycle event source')
    for (const event of lifecycle) root.on(event+'.sfSurvey',()=>events.push(event))
    const anchors=['#ui-bar','#ui-bar-body','#story-caption','#storyCaptionDiv','#storyCaptionContent',
      '#overlayButtons','#sw-next-settings','#story','#passages','#passages > .passage'] as const
    const original=anchors.map(s=>document.querySelector(s))
    return () => {
      root.off('.sfSurvey')
      const boxes=anchors.map((selector,index)=>{
        const el=document.querySelector<HTMLElement>(selector)
        if(!el)return {selector,present:false}
        const rect=el.getBoundingClientRect()
        const style=getComputedStyle(el)
        return {selector,same:original[index]===el,box:[rect.x,rect.y,rect.width,rect.height].map(Math.round),
          scroll:el.scrollHeight,overflow:style.overflowY}
      })
      const rootOfText=document.querySelector('#passages > .passage')
      const controls=rootOfText?.querySelectorAll('a,button,input,select,textarea') ?? []
      const tag=(e:Element|null)=>['A','BUTTON','INPUT','BR','SPAN','P','DIV','LABEL','SELECT','TEXTAREA'].find(t=>e?.tagName===t)??'-'
      const actions=Array.from(controls,el=>({
        tag:tag(el),direct:el.parentElement===rootOfText,parent:tag(el.parentElement),
        before:tag(el.previousElementSibling),after:tag(el.nextElementSibling),internal:el.classList.contains('link-internal')
      }))
      const count=(selector:string)=>document.querySelectorAll(selector).length
      const layers=Array.from(document.querySelectorAll<HTMLCanvasElement>('#story-caption canvas'),c=>{
        const r=c.getBoundingClientRect()
        return {insideScroll:!!c.closest('#storyCaptionContent'),size:[c.width,c.height],
          visible:[r.width,r.height].map(Math.round)}
      })
      return {events,viewport:[innerWidth,innerHeight],boxes,actions,layers,
        captionScroll:count('#story-caption #storyCaptionDiv #storyCaptionContent > #overlayButtons'),
        direct:count('#overlayButtons > button.link-internal.macro-button'),
        split:count('#overlayButtons > .sidebarButtonSplit > button.link-internal.macro-button')}
    }
  })
  return async()=>{
    try { return await session.evaluate(read=>read()) }
    finally { await session.dispose() }
  }
}

async function settleRail(p:Page) {
  await p.locator('#ui-bar').evaluate(async el=>{
    await Promise.allSettled(el.getAnimations().filter(a=>a.effect?.getTiming().iterations!==Infinity).map(a=>a.finished))
  })
}

export async function railHit(p:Page,source:'enhanced'|'native'){
  const toggle=p.locator('#ui-bar-toggle')
  await settleRail(p)
  const result=await toggle.evaluate(button=>{
    const r=button.getBoundingClientRect()
    const hits=[.2,.5,.8].flatMap(y=>[.2,.5,.8].map(x=>{
      const item=document.elementFromPoint(r.left+x*r.width,r.top+y*r.height)
      return button.contains(item)?'toggle':item?.id==='gameVersionDisplay'?'version':'other'
    }))
    const label=document.querySelector('#gameVersionDisplay')
    const box=label?.getBoundingClientRect()
    return {bounds:[r.left,r.top,r.width,r.height].map(Math.round),hits,
      label:box && [box.x,box.y,box.width,box.height].map(Math.round),
      stowed:button.closest('#ui-bar')!.classList.contains('stowed'),
      interactive:!!label?.querySelector('a,button,input,[tabindex],[role=button]')}
  })
  console.log('Rail hit test',source,result.bounds,result.label,result.hits.join(' '))
  return result
}

export async function checkSettingsReturn(p:Page){
  const opener=p.locator('#sw-next-settings'),grip=p.locator('.grip')
  const modal=p.locator('dialog[open]')
  const font=modal.getByRole('slider',{name:'正文字号'})
  const toggle=p.locator('#ui-bar-toggle')
  let previous=120
  for(const [width,scale] of [[390,120],[320,150],[390,100],[390,120]] as const) {
    await p.setViewportSize({width,height:760})
    if(scale!==previous) {
      await grip.click()
      await p.locator('#shortcuts button').filter({hasText:'界面设置'}).click()
      await font.fill(String(scale))
      await modal.locator('.save').click()
      await modal.waitFor({state:'hidden'})
      previous=scale
    }
    await p.waitForFunction(n=>Math.abs(parseFloat(getComputedStyle(document.querySelector('#passages > .passage > #passage-content')!).fontSize)-n)<.01,scale*.16)
    const hit=await railHit(p,'enhanced')
    assert.equal(hit.stowed,false)
    assert.ok(hit.label && !hit.interactive,'expected the native fixed label')
    assert.deepEqual(hit.hits,Array(9).fill('toggle'),width+' / '+scale)
  }
  await toggle.click()
  await p.waitForFunction(()=>document.querySelector('#ui-bar')?.classList.contains('stowed'))
  await settleRail(p)
  await grip.click()
  await p.locator('#shortcuts button').filter({hasText:'界面设置'}).click()
  await modal.getByRole('button',{name:'快捷工具'}).click()
  await modal.getByRole('switch',{name:'显示贴边工具柄'}).uncheck()
  await modal.locator('.save').click()
  await modal.waitFor({state:'hidden'})
  await grip.waitFor({state:'detached'})
  const focus=await p.evaluate(()=>{
    const toggle=document.querySelector('#ui-bar-toggle')!
    const opener=document.querySelector('#sw-next-settings')!
    const box=(node:Element)=>{
      const r=node.getBoundingClientRect()
      return [r.x,r.y,r.width,r.height].map(Math.round)
    }
    return {toggle:box(toggle),entry:box(opener),target:document.activeElement===toggle?'toggle':
      document.activeElement===opener?'entry':document.activeElement===document.body?'body':'other'}
  })
  console.log('Folded rail focus',focus)
  assert.equal(focus.target,'toggle')
  await p.keyboard.press('Enter')
  await p.waitForFunction(()=>!document.querySelector('#ui-bar')?.classList.contains('stowed'))
  await opener.click()
  await modal.getByRole('button',{name:'快捷工具'}).click()
  await modal.getByRole('switch',{name:'显示贴边工具柄'}).check()
  await modal.locator('.save').click()
  await modal.waitFor({state:'hidden'})
  await grip.waitFor()
}

// Only the approved standalone navigation shape on the real Start2 page.
// No click on the story link, no copying page text or save contents.
export async function checkLiveReading(p:Page) {
  const opener=p.locator('#sw-next-settings')
  const current=p.locator('#passages > .passage')
  const content=current.locator(':scope > #passage-content')
  const option=content.locator(':scope > a.link-internal.macro-link[data-passage]')
  assert.equal(await option.count(),1)
  assert.ok(await option.evaluate(a=>a.matches(
    'br + #beforeLinkZone:empty + [data-link-zone-position="-1"]:empty + [data-link-zone-position="0"]:empty + a:has(+ br)')))
  const outside=()=>current.locator(':scope > #passage-header, :scope > #passage-footer')
    .evaluateAll(nodes=>nodes.map(n=>getComputedStyle(n).fontSize))
  assert.deepEqual(await outside(),['16px','16px'])
  const original=await option.elementHandle()
  assert.ok(original)
  const modal=p.getByRole('dialog',{name:'界面设置'})
  const font=modal.getByRole('slider',{name:'正文字号'})
  const controls=modal.getByRole('slider',{name:'按钮大小'})
  const sample=()=>content.evaluate(root=>{
    const t=[...root.childNodes].find(n=>n instanceof Text && n.data.trim())
    if(!t)throw Error('Expected an unwrapped native text run')
    const r=document.createRange()
    const start=t.textContent!.search(/\S/)
    r.setStart(t,start); r.setEnd(t,start+1)
    return {y:r.getBoundingClientRect().y,font:parseFloat(getComputedStyle(root).fontSize)}
  })
  const link=()=>option.evaluate((a,initial)=>({
    same:a===initial, font:parseFloat(getComputedStyle(a).fontSize),height:a.getBoundingClientRect().height
  }),original)
  const stored=()=>p.evaluate(()=>localStorage.getItem('soft-wet.next.game.v1'))
  await p.setViewportSize({width:390,height:700})
  await settleRail(p)
  const saved=await stored()
  const initialLink=await link()
  await opener.click()
  await modal.locator('.reading-sheet').waitFor()
  const first=await sample()
  assert.ok(Math.abs(first.font-19.2)<.01)
  const box=await modal.boundingBox()
  assert.ok(box && box.y>first.y+32 && Math.abs(box.y+box.height-700)<1)
  const heights:number[]=[]
  for(const n of [50,75,100,120,150]){
    await font.fill(String(n))
    await p.waitForFunction(n=>Math.abs(parseFloat(getComputedStyle(document.querySelector('#passages > .passage > #passage-content')!).fontSize)-n*.16)<.01,n)
    const actual=await sample()
    const hit=await link()
    heights.push(hit.height)
    assert.ok(Math.abs(actual.y-first.y)<=2 && actual.y>=0)
    assert.ok(hit.same && hit.height>=44 && hit.font===16,JSON.stringify(hit))
    assert.deepEqual(await outside(),['16px','16px'])
  }
  await controls.fill('130')
  await p.waitForFunction(()=>Math.abs(parseFloat(getComputedStyle(document.querySelector('#passages > .passage > #passage-content > a[data-passage]')!).fontSize)-20.8)<.01)
  assert.equal((await sample()).font,24)
  await p.keyboard.press('Escape')
  await modal.waitFor({state:'hidden'})
  assert.equal(await current.getAttribute('data-swn-trial'),null)
  // A fading extra viewport of scroll space shifts the page during the next rail toggle.
  const shrinking=await current.evaluate(root=>[root,root.parentElement!].some(el=>
    el.getAnimations().some(a=>a instanceof CSSTransition && a.transitionProperty==='padding-bottom')))
  assert.equal(shrinking,false,'Trial space must be gone when the settings window closes')
  assert.deepEqual(await link(),initialLink,'The original option must regain its size on discard')
  assert.equal(await stored(),saved)
  assert.ok((await link()).same && await opener.evaluate(e=>e.matches(':focus')))
  assert.ok(Math.abs((await sample()).font-first.font)<.01)
  await original.dispose()
  console.log('Live reading: first glyph y, sheet y, five standalone target heights',first.y,box.y,heights)
}
