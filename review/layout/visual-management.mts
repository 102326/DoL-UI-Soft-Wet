import assert from 'node:assert/strict'
import {createHash} from 'node:crypto'
import type {Page,Locator} from 'playwright'
import {action,contrast,field,one,paint} from './visual-style.mts'
import {inspectSheet,rail,themes} from './visual-title.mts'
import {finishModHub} from './overlay-path.mts'

type Colors={normal:string;selected:string;ink:string;well:string}
const tap=(n:Locator)=>n.tap()
const narrow={width:320,height:700}
const desktop={width:1280,height:800}
const settle=(p:Page)=>p.waitForTimeout(420)

// Hit testing misses fixed, pointer-transparent labels. The exact same
// title strip must be painted whether those background labels draw or not.
export async function checkHubTop(p:Page){
  const labels='#gameVersionDisplay,#CE-cheatExtended-version'
  // Wait only for finite transitions on the two native frames. Comparing
  // different stages of the opening animation cannot isolate the labels.
  await p.locator('#customOverlayContainer:not(.hidden) > #customOverlay[data-overlay=modloader]').evaluate(async panel=>{
    await document.fonts.ready
    const animations=[panel,panel.parentElement!].flatMap(n=>n.getAnimations())
      .filter(a=>Number.isFinite(a.effect?.getComputedTiming().endTime))
    await Promise.allSettled(animations.map(a=>a.finished))
    await new Promise(resolve=>requestAnimationFrame(()=>requestAnimationFrame(resolve)))
  })
  const clip=await p.locator(labels).evaluateAll(nodes=>{
    const area=document.querySelector('#passages[data-sw-next] #customOverlayContainer:has(> #customOverlay[data-overlay=modloader])')!
    // The native narrow log starts to the left of its desktop-sized holder.
    const panel=area.querySelector('#customOverlay')!
    const x=Math.max(0,Math.ceil(Math.min(area.getBoundingClientRect().left,panel.getBoundingClientRect().left)))
    const boxes=nodes.map(n=>n.getBoundingClientRect())
    if(boxes.length!==2 || boxes.some(r=>r.width<=0 || r.height<=0 || r.right<=x))throw Error('Expected both version labels')
    return {x,y:0,width:innerWidth-x,height:Math.ceil(Math.max(...boxes.map(r=>r.bottom)))+3}
  })
  // The strip contains no text inputs. Don't restyle the whole document's
  // carets during capture. Only the two background labels should change.
  const take=(style?:string)=>p.screenshot({clip,caret:'initial',style})
  const reference=await take()
  const actual=await take()
  const masked=await take(labels+'{visibility:hidden!important}')
  const restored=await take()
  const stable=reference.equals(actual)&&actual.equals(restored)
  if(stable&&actual.equals(masked))return
  const frames=[reference,actual,masked,restored]
  // Keep the byte-for-byte requirement. Report the extent of a mismatch
  // even when the original screenshots aren't available after the run.
  const differences=await p.evaluate(async encoded=>{
    const pixels=async(data:string)=>{
      const bytes=Uint8Array.from(atob(data),v=>v.charCodeAt(0))
      const bmp=await createImageBitmap(new Blob([bytes],{type:'image/png'}))
      try{
        const ctx=new OffscreenCanvas(bmp.width,bmp.height).getContext('2d')!
        ctx.drawImage(bmp,0,0)
        return ctx.getImageData(0,0,bmp.width,bmp.height)
      }finally{bmp.close()}
    }
    const first=await pixels(encoded[0]!)
    return Promise.all(encoded.slice(1).map(async data=>{
      const {width,height,data:rgba}=await pixels(data)
      if(width!==first.width||height!==first.height)return {width,height}
      let count=0,max=0,left=width,top=height,right=-1,bottom=-1
      for(let i=0;i<rgba.length;i+=4){
        let delta=0
        for(let j=i;j<i+4;j++)delta=Math.max(delta,Math.abs(first.data[j]!-rgba[j]!))
        if(!delta)continue
        const x=i/4%width,y=Math.floor(i/4/width)
        count++;max=Math.max(max,delta)
        left=Math.min(left,x);top=Math.min(top,y);right=Math.max(right,x);bottom=Math.max(bottom,y)
      }
      return {count,max,box:count?[left,top,right,bottom]:null}
    }))
  },frames.map(f=>f.toString('base64'))).catch(()=>null)
  const hashes=frames.map(png=>createHash('sha256').update(png).digest('hex').slice(0,16))
  assert.fail((stable?'Version text crosses ModHub header at ':'Unstable ModHub header with labels visible ')+
    JSON.stringify({clip,frames:hashes,differences}))
}

// In the pinned mixed profile a fresh title can present ModHub's native
// loader diagnostics without a click. Painting the header must not claim
// the entry's back/focus route. Dismiss only this recognised log.
export async function checkStartupLog(p:Page){
  const root=p.locator('#passage-start #customOverlay[data-overlay=modloader]:visible')
  const logs=root.locator('.modhub-log-row').first()
  // Automatic opening depends on upstream diagnostics and timing. Exercise
  // the very same no-click entry if startup did not produce an error.
  await settle(p)
  const automatic=await logs.count()>0
  if(!automatic){
    assert.equal(await p.locator('#customOverlay:visible,#ui-overlay.open').count(),0)
    assert.ok(await p.evaluate(()=>Reflect.get(window,'modHubOpenManager')('加载日志',{scrollToError:true})))
  }
  await logs.waitFor({state:'attached'})
  for(const size of [desktop,narrow]){
    await p.setViewportSize(size)
    await settle(p)
    assert.equal(await p.locator('#passages[data-swc-hub]').count(),0)
    await checkHubTop(p)
  }
  await p.setViewportSize(desktop)
  await settle(p)
  await tap(root.locator('button.customOverlayClose'))
  await root.waitFor({state:'hidden'})
  return automatic?'automatic startup log':'native log without entry click'
}

async function hub(p:Page,c:Colors){
  const entry=p.locator('#story-caption span.modhub-sidebar-entry > button')
  const panel=p.locator('#passages[data-swc-hub=modloader] #customOverlay')
  await tap(entry)
  await panel.locator('#modHubManagerControls').waitFor()
  for(const size of [desktop,narrow]){
    await p.setViewportSize(size)
    await settle(p)
    await checkHubTop(p)
    const tabs=await paint(panel.locator('#overlayTabs > .modhub-core-tab'))
    assert.equal(tabs.length,5)
    assert.equal(tabs.filter(t=>t.selected).length,1)
    for(const tab of tabs){
      action(tab,16)
      assert.equal(tab.fill,tab.selected?c.selected:c.normal)
      if(tab.selected){
        assert.equal(tab.color,c.ink)
        assert.match(tab.shadow,/inset/)
      }
    }
    const controls=panel.locator('#modHubManagerControls')
    const toggle=await one(controls.locator('#toggleSafeMode'))
    assert.ok(toggle.width>=18&&toggle.height>=18&&toggle.label>=44)
    assert.equal(toggle.accent,c.ink)
    const rows=controls.locator('.modhub-list > li.modhub-item:visible')
    assert.equal(await rows.count(),20)
    const actions=await paint(controls.locator('.modhub-sticky-toolbar button.macro-button, .modhub-list > li.modhub-item > .modhub-btn-group > button.macro-button'))
    assert.ok(actions.length>=80)
    for(const s of actions){
      action(s,15.64)
      assert.equal(s.fill,c.normal)
    }
    assert.ok(actions.some(s=>s.disabled&&s.opacity<1))
    assert.equal((await one(controls.locator('#modHubImportModBtn'))).color,c.ink)
    assert.equal((await one(rows.first().locator('button.modhub-btn-delete'))).color,'ffb0a8ff')
    const input=controls.locator('#modHubManagerSearch')
    field(await one(input),c.well)
    if(size===narrow){
      const more=controls.locator('#modHubManagerToolsBtn')
      const menu=p.locator('#modHubManagerToolsMenu[role=menu]')
      await tap(more)
      await menu.waitFor()
      await settle(p)
      const items=await paint(menu.locator('.modhub-manager-tool-row > button'))
      assert.equal(items.length,6)
      assert.ok(items.every(s=>s.height>=44&&s.width>=44&&s.font==='system-ui'))
      await p.keyboard.press('Escape')
      await menu.waitFor({state:'hidden'})
      assert.ok(await more.evaluate(n=>n.matches(':focus')))
      await input.fill('NoSuchNotebook')
      await controls.locator('#modHubManagerSearchEmpty').waitFor()
      assert.equal(await rows.count(),0)
      await input.fill('SoftWetNext')
      await rows.first().waitFor()
      assert.equal(await rows.count(),1)
      assert.equal(await rows.first().getAttribute('data-mod-name'),'SoftWetNext')
      const version=await p.evaluate(()=>Reflect.get(window,'modUtils').getMod('SoftWetNext').version)
      assert.ok(version&&(await rows.first().innerText()).includes(version))
      await input.fill('')
      await rows.nth(19).waitFor()
    }
  }
  await p.setViewportSize(desktop)
  await settle(p)
  await tap(panel.locator('.customOverlayClose'))
  await finishModHub(p,entry)
  assert.ok(await p.locator('#gameVersionDisplay,#CE-cheatExtended-version').evaluateAll(nodes=>
    nodes.length===2 && nodes.every(n=>getComputedStyle(n).visibility==='visible' && n.getClientRects().length>0)))
}

async function modules(p:Page,c:Colors){
  await tap(p.locator('#startBannerModLoaderGui'))
  const manager=p.locator('#MyConfig')
  const frame=manager.locator('maplebirch-control-component > #maplebirch')
  const button=(verb:string)=>frame.locator('.gui-button-group > input[type=button][value="'+verb+'调试模式"]')
  const status=frame.locator('.content-container > input[readonly][type=text]')
  const section=frame.locator('.module-settings-container > .settings-panel').first()
  const rows=section.locator('.module-list-enabled > div[ng-click]')
  await frame.locator(':scope > .title-container').waitFor()
  assert.match(await status.inputValue(),/已禁用/)
  await p.setViewportSize(narrow)
  await settle(p)
  const binding=await status.evaluate(el=>{
    const panel=el.closest('#maplebirch')!
    const portal=el.closest<HTMLElement>('#MyConfig')!
    const css=getComputedStyle(el)
    return {font:css.fontFamily,action:css.getPropertyValue('--swn-action'),surface:css.getPropertyValue('--swn-surface'),
      visible:!!portal.getClientRects().length,hidden:portal.matches('[hidden],.hidden,[aria-hidden=true]'),
      targets:portal.querySelectorAll(':scope > #MyConfig_wrapper maplebirch-control-component > #maplebirch').length,
      signature:panel.querySelectorAll(':scope > .content-container > textarea[ng-model="$ctrl.data.moduleText"][readonly]').length,
      marked:panel.getAttributeNames().filter(k=>k.startsWith('data-'))}
  })
  assert.ok(binding.surface && binding.action && binding.font.startsWith('system-ui'),JSON.stringify(binding))
  field(await one(status),c.well)
  action(await one(button('启用')),18.4)
  await tap(button('启用'))
  await section.waitFor()
  try{
    const original=await rows.allTextContents()
    assert.equal(original.length,21)
    for(const s of await paint(section.locator(':scope > input[type=button].theme-button'))){
      action(s,18.4)
      assert.equal(s.fill,c.normal)
    }
    const row=rows.first()
    for(const selecting of [true,false]){
      await tap(row)
      await settle(p)
      const result=await one(row)
      assert.equal(result.font,'system-ui')
      assert.equal(result.fill,selecting?c.selected:c.well)
      if(selecting)assert.equal(result.color,c.ink)
      assert.ok(result.overflow<=1&&result.height>=44)
      contrast(result)
      assert.equal(await section.locator('.module-list-enabled > .selected').count(),Number(selecting))
    }
    assert.deepEqual(await rows.allTextContents(),original)
  }finally{
    await tap(button('禁用'))
    await section.waitFor({state:'detached'})
  }
  assert.match(await status.inputValue(),/已禁用/)
  await tap(manager.locator('#MyConfig_field_Close_b'))
  await manager.waitFor({state:'hidden'})
  assert.equal(await p.locator('body > #MyConfig [data-swn-theme]').count(),0)
  await p.setViewportSize(desktop)
  await settle(p)
}

export async function checkManagementAppearance(p:Page,record:(event:string)=>void){
  await p.setViewportSize(narrow)
  await settle(p)
  await rail(p,true,tap)
  const theme=themes[2]
  const c={...theme,...await inspectSheet(p,theme,false,tap,true)}
  await p.setViewportSize(desktop)
  await settle(p)
  const game=await p.evaluate(()=>Reflect.get(window,'StartConfig').version)
  assert.ok(game&&(await p.locator('#gameVersionDisplay').innerText()).includes(game))
  await hub(p,c)
  record('ModHub · wide and narrow title masks, tabs, toolbar, 20 rows, delete, menu, empty results and UI/game versions')
  await modules(p,c)
  record('MapleBirch · read-only status, select and deselect without changing active modules, exit debug mode')
  return c
}
