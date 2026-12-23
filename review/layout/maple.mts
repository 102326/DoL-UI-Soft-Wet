import assert from 'node:assert/strict'
import type {Page,Locator} from 'playwright'

// In an opted-in, throwaway Loader profile only. A preference change does
// not prove the old module has gone away. Check the registry on the next boot.
const avatar='MoreLoveInterestsAndNPCAvatars'
const group='maplebirch-control-component > #maplebirch'
const mobile={width:320,height:700}
const desktop={width:1280,height:800}
const settings='#passages[data-swn-window=options] #customOverlayContent > details:has(#checkbox-optionsmaplebirchpetlocked)'
const pet='#maplebirch-character-pet canvas'

export async function moduleState(page:Page,enabled:boolean){
  const state=await page.evaluate(name=>{
    const {gui,modules}=Reflect.get(window,'maplebirch').services
    return {count:gui.enabledModules.length,off:gui.disabledModules.map((m:{name:string})=>m.name),
      avatars:!!modules.get(name)?.avatars,sidebar:!!modules.get('NPCSidebarPortrait'),
      base:!!modules.get('DeadwoodReblooms'),clothes:!!modules.get('Equipment')}
  },avatar)
  assert.deepEqual(state,{count:enabled?28:27,off:enabled?[]:[avatar],avatars:enabled,
    sidebar:true,base:true,clothes:true})
}

async function tap(target:Locator){
  await target.scrollIntoViewIfNeeded()
  const hit=await target.evaluate(n=>{
    const r=n.getBoundingClientRect(),x=r.left+r.width/2,y=r.top+r.height/2
    return {x,y,width:r.width,height:r.height,inside:n.contains(document.elementFromPoint(x,y))}
  })
  assert.ok(hit.inside && hit.width>=44 && hit.height>=44,JSON.stringify(hit))
  await target.page().touchscreen.tap(hit.x,hit.y)
}

export async function setAvatarModule(page:Page,enable:boolean,next=true){
  await moduleState(page,!enable)
  await page.setViewportSize(desktop)
  await page.locator('#startBannerModLoaderGui').click()
  const manager=page.locator('#MyConfig')
  const frame=manager.locator(group)
  await frame.locator(':scope > .title-container').waitFor()
  if(next)await page.setViewportSize(mobile)
  const info=frame.locator('.content-container > input[readonly][type=text]')
  const themed=await info.evaluate(n=>{
    const s=getComputedStyle(n)
    return !!s.getPropertyValue('--swn-surface').trim() && s.fontFamily.startsWith('system-ui')
  })
  assert.equal(themed,next,'active adapter controls module editor theme')
  const list=frame.locator('textarea[readonly][ng-model="$ctrl.data.moduleText"]')
  const button=(verb:string)=>frame.locator('.gui-button-group > input[type=button][value="'+verb+'调试模式"]')
  const operate=async(item:Locator)=>next?tap(item):item.click()
  assert.match(await info.inputValue(),/已禁用/)
  assert.match(await list.inputValue(),/MoreLoveInterestsAndNPCAvatars/)
  await operate(button('启用'))
  const modules=frame.locator('.module-settings-container > .settings-panel').first()
  await modules.waitFor()
  try{
    assert.match(await info.inputValue(),/已启用/)
    if(next){
      const dimensions=await manager.evaluate(node=>{
        const area=node.getBoundingClientRect()
        const measured=node.querySelectorAll('#maplebirch .module-settings-container, #maplebirch .settings-panel, #maplebirch .module-list-enabled, #maplebirch textarea[readonly]')
        return {fits:area.left>=0 && area.top>=0 && area.right<=innerWidth && area.bottom<=innerHeight,
          spill:[node,...measured].map(n=>n.scrollWidth-n.clientWidth)}
      })
      assert.ok(dimensions.fits && dimensions.spill.every(v=>v<=1),JSON.stringify(dimensions))
    }
    const rows=(active:boolean)=>modules.locator((active?'.module-list-enabled':'.module-list-disabled')+' > div')
    const item=(active:boolean)=>rows(active).filter({hasText:avatar})
    assert.deepEqual([await rows(true).count(),await rows(false).count()],enable?[20,1]:[21,0])
    await operate(item(!enable))
    assert.ok(await item(!enable).evaluate(n=>n.classList.contains('selected')))
    await operate(modules.locator('input[type=button][value="'+(enable?'启用':'禁用')+'选中模块"]'))
    await item(enable).waitFor()
    assert.deepEqual([await rows(true).count(),await rows(false).count()],enable?[21,0]:[20,1])
    await page.waitForFunction(({name,enable})=>{
      const {gui}=Reflect.get(window,'maplebirch').services
      return gui.disabledModules.some((m:{name:string})=>m.name===name)!==enable
    },{name:avatar,enable})
  }finally{
    await operate(button('禁用'))
    await modules.waitFor({state:'detached'})
  }
  assert.match(await info.inputValue(),/已禁用/)
  await operate(manager.locator('#MyConfig_field_Close_b'))
  await manager.waitFor({state:'hidden'})
  await page.setViewportSize(desktop)
}

async function showFramework(page:Page){
  const entry=page.locator('#overlayButtons button').filter({hasText:/^选项$/})
  await entry.tap()
  const tab=page.locator('#overlayTabs > button[data-translation-key="mods settings"]')
  await tab.tap()
  const form=page.locator(settings)
  const lock=form.locator('#checkbox-optionsmaplebirchpetlocked')
  const enable=form.locator('#checkbox-optionsmaplebirchcharacterpetenabled')
  const label=form.locator(':scope > summary')
  await tap(label)
  await lock.waitFor({state:'hidden'})
  await label.press('Enter')
  await lock.waitFor()
  const before=await form.evaluateHandle(n=>{
    const updates:string[]=[]
    n.addEventListener('change',e=>updates.push((e.target as Element).id))
    return updates
  })
  const close=async()=>{
    assert.deepEqual(await before.jsonValue(),[await lock.getAttribute('id'),await enable.getAttribute('id')])
    await before.dispose()
    await tap(page.locator('#customOverlayTitle > .customOverlayClose'))
    await form.waitFor({state:'hidden'})
    await page.waitForFunction(()=>[...document.querySelectorAll('#overlayButtons button:focus')].some(n=>{
      const r=n.getBoundingClientRect()
      return n.textContent?.trim()==='选项' && n.contains(document.elementFromPoint(r.left+r.width/2,r.top+r.height/2))
    }))
  }
  return {lock,enable,close}
}

async function checkPet(page:Page){
  // Count opaque pixels in the actual two canvases. An empty bitmap, an
  // unloaded resource or a leftover canvas from the last page is a failure.
  await page.waitForFunction(selector=>{
    const nodes=document.querySelectorAll<HTMLCanvasElement>(selector)
    const copy=nodes[0],main=document.querySelector<HTMLCanvasElement>('#ui-bar canvas.mainCanvas')
    if(nodes.length!==1 || !copy || !main || !copy.isConnected || copy===main ||
       copy.width!==main.width || copy.height!==main.height || copy.width!==256 || copy.height!==256)return false
    const r=copy.getBoundingClientRect()
    if(!r.width||r.width!==r.height||getComputedStyle(copy).visibility!=='visible')return false
    const pixels=(canvas:HTMLCanvasElement)=>{
      const bytes=canvas.getContext('2d')!.getImageData(0,0,canvas.width,canvas.height).data
      let count=0
      for(let i=3;i<bytes.length;i+=4)if(bytes[i])count++
      return count
    }
    const drawn=pixels(copy)
    return drawn>1000 && drawn===pixels(main)
  },pet,{polling:100})
}

export async function mapleReading(page:Page){
  await page.setViewportSize(mobile)
  const rail=page.locator('#ui-bar')
  const drawer=async(open:boolean)=>{
    if(await rail.evaluate(n=>n.classList.contains('stowed'))===open)
      await page.locator('#ui-bar-toggle').tap()
    await page.locator(open?'#ui-bar:not(.stowed)':'#ui-bar.stowed').waitFor()
  }
  await drawer(true)
  const original=await page.evaluate(()=>{
    const v=Reflect.get(window,'SugarCube').State.variables.options.maplebirch
    return [v.petLocked,v.character.pet.enabled]
  })
  assert.deepEqual(original,[false,false])
  const first=await showFramework(page)
  await tap(first.lock.locator('..'))
  await tap(first.enable.locator('..'))
  await checkPet(page)
  await first.close()
  await drawer(false)
  const old=await page.locator(pet).evaluateHandle(n=>n)
  await page.locator('#clothingShop-div a').filter({hasText:/查看头饰$/}).tap()
  await page.locator('#clothes-list[data-swn-shop=browse]').waitFor()
  await checkPet(page)
  await page.evaluate(()=>{Reflect.get(window,'SugarCube').Engine.play('Shopping Centre Top')})
  await page.locator('#passage-shopping-centre-top').waitFor()
  await page.waitForFunction(n=>!n.isConnected,old)
  await old.dispose()
  await checkPet(page)
  await page.locator('#passage-shopping-centre-top a[data-passage="Clothing Shop"]').tap()
  await page.locator('#passage-clothing-shop').waitFor()
  await checkPet(page)
  await page.waitForFunction(()=>{
    const [head,body,foot]=[...document.querySelectorAll('#passage-clothing-shop > div[id]')]
    const px=(n:Element)=>parseFloat(getComputedStyle(n).fontSize)
    return head?.id==='passage-header' && body?.id==='passage-content' && foot?.id==='passage-footer' &&
      px(head)===px(foot) && Math.abs(px(body)/px(foot)-1.2)<.01
  })
  await drawer(true)
  const again=await showFramework(page)
  assert.ok(await again.lock.isChecked() && await again.enable.isChecked())
  await tap(again.lock.locator('..'))
  await tap(again.enable.locator('..'))
  await again.close()
  await page.locator(pet).waitFor({state:'detached'})
  assert.deepEqual(await page.evaluate(()=>{
    const v=Reflect.get(window,'SugarCube').State.variables.options.maplebirch
    return [v.petLocked,v.character.pet.enabled]
  }),original)
  await page.setViewportSize(desktop)
}
