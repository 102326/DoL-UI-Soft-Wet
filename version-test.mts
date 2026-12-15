// Contract negatives only. A synthetic version string never establishes game support.
import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { resolve } from 'node:path'
import { chromium } from 'playwright'

const folder=resolve(import.meta.dirname,'dist/mods')
const script=(id:string)=>{
  const boot=JSON.parse(readFileSync(resolve(folder,id,'boot.json'),'utf8'))
  return {code:readFileSync(resolve(folder,id,boot.scriptFileList[0]),'utf8'),version:String(boot.version)}
}
const host=script('StoneFreeHost'),ui=script('DoLGameUI')
const browser=await chromium.launch({channel:'chrome'})
try{
  const page=await browser.newPage({offline:true})
  const errors:string[]=[]
  page.on('pageerror',e=>errors.push(e.message))
  const shell='<div id="ui-bar"><button id="ui-bar-toggle"></button><div id="ui-bar-body"><div id="story-caption"></div></div></div><div id="story"><div id="passages"><div class="passage">test</div></div></div>'
  async function mount(version:string,order=['StoneFreeHost','DoLGameUI'],hostVersion=host.version){
    await page.goto('about:blank')
    await page.setContent(shell)
    await page.evaluate(({version,order,hostVersion,uiVersion})=>{
      Object.assign(window,{
        StartConfig:{version},
        modUtils:{getModListName:()=>order,getMod:(id:string)=>({version:id==='StoneFreeHost'?hostVersion:uiVersion})},
        jQuery:()=>({
          on:(_:string,f:()=>void)=>document.addEventListener('test:passage',f),
          off:(_:string,f:()=>void)=>document.removeEventListener('test:passage',f)
        })
      })
    },{version,order,hostVersion,uiVersion:ui.version})
    await page.addScriptTag({content:host.code})
    await page.addScriptTag({content:ui.code})
  }
  const empty=async()=>assert.equal(await page.locator('[data-sw-next],#sw-next-settings,.grip').count(),0)
  for(const version of ['0.5.13.0','0.5.14.0','0.5.12.130','']){await mount(version);await empty()}
  await mount('0.5.12.13',['DoLGameUI','StoneFreeHost']);await empty()
  await mount('0.5.12.13',undefined,'1.0.0');await empty()
  await mount('0.5.12.13')
  assert.equal(await page.locator('#sw-next-settings').count(),1)
  // Same root, same document height, new action under the old grip. ResizeObserver
  // cannot signal a position change if all observed boxes kept their sizes.
  const settle=()=>page.evaluate(()=>new Promise<void>(ok=>requestAnimationFrame(()=>requestAnimationFrame(()=>ok()))))
  await settle()
  const oldY=await page.locator('.grip').evaluate(el=>el.getBoundingClientRect().top+42)
  const height=await page.evaluate(()=>document.body.scrollHeight)
  await page.evaluate(y=>{
    const action=document.createElement('button')
    action.id='new-action'
    action.textContent='new action'
    action.style.cssText='position:fixed;right:0;width:100px;height:44px;top:'+(y-22)+'px'
    action.onclick=()=>{action.dataset.clicked='once'}
    document.querySelector('#passages')!.replaceChildren(action)
    document.dispatchEvent(new Event('test:passage'))
  },oldY)
  await settle()
  assert.equal(await page.evaluate(()=>document.body.scrollHeight),height)
  assert.equal(await page.evaluate(y=>document.elementFromPoint(innerWidth-16,y)?.id,oldY),
    'new-action','a same-height passage must remain clickable under the previous grip position')
  await page.mouse.click(page.viewportSize()!.width-16,oldY)
  assert.equal(await page.locator('#new-action').getAttribute('data-clicked'),'once')
  await page.evaluate(()=>{
    document.querySelector('#new-action')!.remove()
    document.dispatchEvent(new Event('test:passage'))
  })
  await settle()
  assert.ok(Math.abs(await page.locator('.grip').evaluate(el=>el.getBoundingClientRect().top+42)-oldY)<1,
    'unblocked grip should return to its saved position')
  await page.evaluate(()=>{
    document.querySelector('#story-caption')!.remove()
    document.dispatchEvent(new Event('test:passage'))
  })
  await empty()
  await page.evaluate(()=>{
    const caption=document.createElement('div')
    caption.id='story-caption'
    document.querySelector('#ui-bar-body')!.append(caption)
    for(let i=0;i<3;i++)document.dispatchEvent(new Event('test:passage'))
  })
  assert.equal(await page.locator('#sw-next-settings').count(),1)
  assert.equal(await page.locator('.grip').count(),1)
  assert.deepEqual(errors,[])
  console.log('PASS neutral only: unknown builds, load order, mismatch, missing caption, reattach once')
}finally{await browser.close()}
