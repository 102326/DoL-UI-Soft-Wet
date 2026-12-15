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
    await p.waitForFunction(n=>Math.abs(parseFloat(getComputedStyle(document.querySelector('#passages > .passage')!).fontSize)-n)<.01,scale*.16)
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
