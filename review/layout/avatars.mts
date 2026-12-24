import assert from 'node:assert/strict'
import type {Page} from 'playwright'
import {enterStore} from './native-clothes.mts'
import {dragUp} from './input-check.mts'
import {moduleState} from './maple.mts'

// A disposable relationship list with known adult characters. Remy is
// intentionally absent: visibility also depends on other story conditions.
const cast=['Avery','Bailey','Briar','Darryl','Doren','Eden','Harper','Landry','Leighton','Mason','Morgan','River','Wren']
const mobile={width:320,height:700}
const desktop={width:1280,height:800}
const scope='#customOverlayContent > .relation-display'
const avery='img.icon[ml-src*="/avery/"]'
const input='input[data-char=Avery][name=avatar_radio_Avery]'
type Face='default'|'infuriated'|'limbo'
const art={
  default:'default/avery/avery_default_f.png',
  infuriated:'default/avery/avery_infuriated_f.png',
  limbo:'limbo/avery/avery_default_f_l.png'
}

async function expose(page:Page,label:string){
  if(await page.locator('#ui-bar.stowed').count())await page.locator('#ui-bar-toggle').tap()
  await page.locator('#overlayButtons button').filter({hasText:new RegExp('^'+label+'$')}).tap()
  await page.locator('#customOverlayContainer:not(.hidden) #customOverlayContent').waitFor()
}
async function close(page:Page){
  await page.locator('#customOverlayTitle > .customOverlayClose').tap()
  await page.locator('#customOverlayContent').waitFor({state:'hidden'})
}
async function style(page:Page,value:'default'|'limbo'){
  await expose(page,'选项')
  await page.locator('#overlayTabs button').filter({hasText:'性能'}).tap()
  const form=page.locator('details.journal').filter({has:page.locator(input)})
  const summary=form.locator(':scope > summary')
  if(!await form.evaluate(n=>n.hasAttribute('open')))await summary.tap()
  const radio=form.locator(input+'[value='+value+']')
  const label=radio.locator('..')
  for(const target of [summary,label]){
    // CDP subtracts rounded screen coordinates. At 2.5x a 44 CSS px
    // label below the fold came back as 43.999939. Read the box directly.
    const size=await target.evaluate(n=>{
      const {width,height}=n.getBoundingClientRect()
      return {width,height}
    })
    assert.ok(await target.isVisible() && size.width>=44 && size.height>=44,JSON.stringify(size))
  }
  await label.tap()
  assert.ok(await radio.isChecked())
  assert.equal(await page.evaluate(()=>Reflect.get(window,'CharStyleConfig').getStyle('Avery')),value)
  await close(page)
}

async function visit(page:Page,face:Face,next:boolean,both:boolean){
  await page.evaluate(({cast,angry})=>{
    const state=Reflect.get(window,'SugarCube').State.variables
    for(const name of cast){
      const person=state.NPCName.find((n:{nam:string})=>n.nam===name)
      if(person?.adult!==1 || person.teen!==0)throw Error('Unexpected test character '+name)
      person.init=person.intro=1
      if(name==='Avery'){
        person.gender=person.pronoun='f'
        person.love=person.rage=angry?65:0
      }
    }
  },{cast,angry:face==='infuriated'})
  await expose(page,'社交')
  const view=page.locator(scope)
  await view.locator(avery).waitFor()
  await page.waitForFunction(selector=>{
    const icons=document.querySelectorAll<HTMLImageElement>(selector+' .relation-description img')
    return !!icons.length && [...icons].every(n=>n.complete && n.naturalHeight)
  },scope)
  const report=await view.evaluate(async(node,{next,both})=>{
    const w=Reflect.get(window,'modUtils')
    const zip=w.getModZip('NPC Avatars Mod').zip
    const rows=node.querySelectorAll('.relation-box-list > .relation-box > .relation-description')
    const records=[]
    for(const row of rows){
      const images=[...row.querySelectorAll<HTMLImageElement>('img')]
      const provider=images.filter(n=>n.getAttribute('ml-src')?.startsWith('img/misc/icon/social/'))
      if(!provider.length)continue
      const pic=provider[0]!,path=pic.getAttribute('ml-src')!
      const r=pic.getBoundingClientRect()
      const visible=images.filter(n=>n.getClientRects().length && getComputedStyle(n).visibility==='visible')
      const hidden=images.filter(n=>n.hasAttribute('data-swn-duplicate'))
      if(provider.length!==1 || !visible.includes(pic) || visible.length!==(both&&!next?2:1) ||
        images.length!==(both?2:1) || hidden.length!==Number(both&&next))throw Error('Provider count mismatch '+path)
      const bytes=await zip.file(path).async('base64')
      if(!bytes || pic.currentSrc.split(',')[1]!==bytes)throw Error('Unexpected avatar source '+path)
      if(!r.width || !r.height || Math.abs(r.width/r.height-pic.naturalWidth/pic.naturalHeight)>.01)
        throw Error('Avatar aspect ratio changed '+path)
      records.push({person:path.split('/')[5]!,path:path.slice('img/misc/icon/social/'.length),width:r.width})
    }
    const area=node.parentElement!
    return {records,errors:node.querySelectorAll('.error').length,
      spill:[area,...node.querySelectorAll('.relation-box-list')].map(n=>n.scrollWidth-n.clientWidth)}
  },{next,both})
  assert.equal(report.errors,0)
  assert.deepEqual(report.records.map(n=>n.person).sort(),cast.map(c=>c.toLowerCase()).sort())
  const portrait=report.records.find(n=>n.person==='avery')!
  assert.equal(portrait.path,art[face])
  assert.equal(portrait.width,face==='limbo'?60:30)
  if(next)assert.ok(report.spill.every(n=>n<=1),JSON.stringify(report.spill))
  return view
}

// Unknown content and a temporarily unavailable primary must leave the
// original decoration usable. Verify withdrawal on the actual DOM pair.
async function fallback(page:Page){
  const selected=page.locator(scope).locator(avery)
  const companion=selected.locator('../..').locator(':scope > img.icon')
  await companion.waitFor({state:'hidden'})
  await companion.evaluate(n=>n.setAttribute('alt','Named content'))
  await companion.waitFor()
  await companion.evaluate(n=>n.setAttribute('alt',''))
  await companion.waitFor({state:'hidden'})
  await selected.evaluate(n=>n.setAttribute('hidden',''))
  await companion.waitFor()
  await selected.evaluate(n=>n.removeAttribute('hidden'))
  await companion.waitFor({state:'hidden'})
}

export async function checkAvatars(page:Page,next:boolean,both:boolean,fromTitle=true){
  await moduleState(page,both)
  if(fromTitle)await enterStore(page,'title')
  await page.setViewportSize(mobile)
  const view=await visit(page,'default',next,both)
  if(next){
    const area=page.locator('#customOverlayContent')
    const pane=await area.boundingBox()
    assert.ok(pane)
    const start=await area.evaluate(n=>n.scrollTop)
    await dragUp(area,{x:pane.x+6,y:pane.y+pane.height*.85})
    assert.ok(await area.evaluate(n=>n.scrollTop)>start)
    const last=view.locator('img[ml-src^="img/misc/icon/social/"]').last()
    await last.scrollIntoViewIfNeeded()
    assert.ok(await last.evaluate(n=>{
      const r=n.getBoundingClientRect()
      return n.contains(document.elementFromPoint(r.left+r.width/2,r.top+r.height/2))
    }))
    if(both)await fallback(page)
  }
  const old=await view.locator(avery).evaluateHandle(n=>n)
  await close(page)
  await visit(page,'infuriated',next,both)
  assert.equal(await old.evaluate(n=>n.isConnected),false)
  await old.dispose()
  await close(page)
  if(next){
    await style(page,'limbo')
    await visit(page,'limbo',true,both)
    await page.setViewportSize(desktop)
    await close(page)
    await visit(page,'limbo',true,both)
    await close(page)
    await style(page,'default')
    await visit(page,'default',true,both)
    await close(page)
  }
  assert.equal(await page.locator('[data-swn-duplicate]').count(),0)
  await page.setViewportSize(desktop)
}
