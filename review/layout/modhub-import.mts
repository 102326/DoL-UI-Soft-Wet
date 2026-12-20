import assert from 'node:assert/strict'
import type {Page} from 'playwright'
import {finishModHub} from './overlay-path.mts'
import {action,one} from './visual-style.mts'

// Isolated ModHub + Next profile. The caller pins this single ZIP and
// verifies its actual script and resources after a separate cold start.
export async function checkModHubImport(p:Page,file:string|{name:string,mimeType:string,buffer:Buffer},
    later?:()=>Promise<void>){
  await p.setViewportSize({width:320,height:480})
  const rail=p.locator('#ui-bar[data-swn-overview=sheet]')
  await rail.waitFor()
  if(await rail.evaluate(n=>n.classList.contains('stowed')))await p.locator('#ui-bar-toggle').tap()
  const entry=rail.locator('#overlayButtons span.modhub-sidebar-entry > button')
  await entry.tap()
  const panel=p.locator('#passages[data-swn-window=modloader] #customOverlay')
  const button=panel.locator('#modHubImportModBtn')
  const rows=panel.locator('#modHubModManageContainer .modhub-list > li.modhub-item:visible')
  await rows.filter({hasText:'SoftWetNext'}).waitFor()
  const names=()=>rows.evaluateAll(items=>items.map(n=>n.getAttribute('data-mod-name')))
  const before=await names()
  const name='NPC Avatars Mod'
  assert.ok(before.length===13 && !before.includes(name))
  const trigger=await button.elementHandle()
  const [picker]=await Promise.all([p.waitForEvent('filechooser'),button.tap()])
  assert.equal(await picker.element().getAttribute('id'),'modHubImportFileInput')
  await picker.setFiles(file)
  const prompt=p.locator('#modHubConfirmOverlay .modhub-modal-dialog[data-swn-reload]')
  await prompt.waitFor()
  assert.match(await prompt.innerText(),/模组【NPC Avatars Mod】已成功添加/)
  assert.ok(!await trigger.evaluate(n=>n.isConnected))
  await trigger.dispose()
  const controls=prompt.locator('button')
  assert.equal(await controls.count(),3)
  assert.ok(await controls.evaluateAll(items=>items.every(n=>{
    const r=n.getBoundingClientRect()
    return r.width>=44 && r.height>=44 && n.contains(document.elementFromPoint(r.x+r.width/2,r.y+r.height/2))
  })))
  await prompt.evaluate(async n=>{await Promise.allSettled(n.getAnimations().map(a=>a.finished))})
  const yes=await one(prompt.locator('button.modhub-modal-btn-confirm'))
  const laterButton=await one(prompt.locator('button.modhub-modal-btn-cancel'))
  const entryStyle=await one(panel.locator('#modHubImportModBtn'))
  for(const b of [yes,laterButton])action(b,entryStyle.size)
  assert.equal(yes.color,entryStyle.color)
  assert.notEqual(laterButton.color,yes.color)
  if(later)await later()
  else await prompt.getByRole('button',{name:'稍后重载',exact:true}).tap()
  await prompt.waitFor({state:'detached'})
  assert.deepEqual(await names(),[...before,name])
  // Do not position the new row through a locator action. Only the native
  // import should scroll it into view. Delete and update stay unfocused.
  const title=rows.last().locator('div.modhub-item-title')
  const current=await title.elementHandle()
  await p.waitForFunction(n=>{
    if(n!==document.activeElement || !n.closest('.modhub-item-highlight'))return false
    const b=n.getBoundingClientRect(),a=document.querySelector('#customOverlayContent')!.getBoundingClientRect()
    return b.top>=a.top-1 && b.bottom<=a.bottom+1 && n.contains(document.elementFromPoint(b.x+b.width/2,b.y+b.height/2))
  },current)
  assert.equal(await title.getAttribute('tabindex'),'-1')
  await panel.locator('button.customOverlayClose').tap()
  await finishModHub(p,entry)
  assert.ok(!await current.evaluate(n=>n.hasAttribute('tabindex')))
  await current.dispose()
  assert.ok(await entry.evaluate(n=>{
    const b=n.getBoundingClientRect()
    return n.contains(document.elementFromPoint(b.x+b.width/2,b.y+b.height/2))
  }))
  await p.setViewportSize({width:1280,height:800})
}
