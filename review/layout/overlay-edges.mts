import {adapterInput,compatDir} from './compat-inputs.mts'
import assert from 'node:assert/strict'
import type {Page} from 'playwright'
import {settle} from './desk-settings.mts'
import {exerciseOverlay,surveyOverlays,switchTabbedOverlay} from './overlay-path.mts'

// The live test exercises native scrolling. This fixture also checks the
// document's touch stream where the tab strip must yield to other handlers.
async function checkTabGestures(p:Page){
  const observed=await p.evaluate(async()=>{
    const loader=Reflect.get(window,'modUtils'),get=loader.getMod,list=loader.getModListName
    const holder=document.createElement('span')
    holder.className='modhub-sidebar-entry'
    holder.innerHTML='<button class="link-internal macro-button">ModHub</button>'
    const entry=holder.querySelector('button')!
    const shell=document.querySelector<HTMLElement>('#customOverlayContainer')!
    const panel=document.querySelector<HTMLElement>('#customOverlay')!
    const title=panel.firstElementChild!
    const frame=()=>new Promise<void>(ok=>requestAnimationFrame(()=>ok()))
    // ModHub replaces its toolbar during some imports. Only the unique,
    // newly highlighted name can receive focus after a reload question.
    async function importReturn(mode:string){
      const area=panel.querySelector<HTMLElement>('#customOverlayContent')!
      area.innerHTML='<button id="modHubImportModBtn">Import</button><input hidden type="file" multiple id="modHubImportFileInput">'+
        '<div id="modHubModManageContainer"><ul class="modhub-list"></ul></div>'
      const trigger=area.querySelector('button')!
      const input=area.querySelector('input')!
      const list=area.querySelector('ul')!
      const item='<li class="modhub-item modhub-item-highlight" data-mod-name="Notes"><div class="modhub-item-info">'+
        '<div class="modhub-item-main"><div class="modhub-item-title">Notes</div></div></div></li>'
      if(mode==='existing')list.innerHTML=item
      const files=new DataTransfer()
      files.items.add(new File([],'notes.zip'))
      if(mode==='batch')files.items.add(new File([],'guide.zip'))
      input.files=files.files
      trigger.focus()
      input.dispatchEvent(new Event('change',{bubbles:true}))
      if(mode!=='retained')trigger.replaceWith(trigger.cloneNode(true))
      const mask=document.createElement('div')
      mask.id='modHubConfirmOverlay'
      mask.className='modhub-modal-backdrop'
      mask.innerHTML='<div class="modhub-modal-dialog" role="dialog" aria-modal="true">'+
        '<div class="modhub-modal-header"><div class="modhub-modal-title" data-modhub-i18n-key="重新载入游戏"></div>'+
        '<button class="modhub-modal-close">Close</button></div><p class="modhub-modal-message">Added Notes</p>'+
        '<div class="modhub-modal-footer"><button>Reload</button><button class="modhub-modal-btn-cancel">Later</button></div></div>'
      const dialog=mask.firstElementChild!
      if(mode==='other')dialog.querySelector('.modhub-modal-title')!.setAttribute('data-modhub-i18n-key','其他问题')
      if(mode==='foreign')dialog.setAttribute('data-sf-owner','peer')
      if(mode==='different')dialog.querySelector('p')!.textContent='Added Guide'
      document.body.append(mask)
      try{
        mask.querySelector('button')!.focus()
        const recognized=dialog.hasAttribute('data-swn-reload')
        list.innerHTML=mode==='ambiguous'?item+item:item
        const name=list.querySelector<HTMLElement>('.modhub-item-title')!
        if(mode==='interactive')name.innerHTML='<button>Remove</button>'
        const caller=area.querySelector('button')!
        mask.remove()
        if(mode==='moved')caller.focus()
        await frame()
        const focus=document.activeElement===name?'name':document.activeElement===caller?'caller':
          document.activeElement===document.body?'body':'unexpected'
        const marked=name.getAttribute('tabindex')
        caller.focus()
        if(name.hasAttribute('tabindex') || dialog.hasAttribute('data-swn-reload'))throw Error('Temporary import state retained')
        return {recognized,focus,marked}
      }finally{mask.remove();area.replaceChildren()}
    }
    function gesture(target:Element,dy=0,multi=false){
      let reached=0,local=0
      const move=()=>reached++
      const inside=()=>local++
      document.addEventListener('touchmove',move)
      target.addEventListener('touchmove',inside)
      const send=(type:string,x:number,y:number)=>{
        const touches=type==='touchend'?[]:(multi?[1,2]:[1]).map(identifier=>
          new Touch({identifier,target,clientX:x,clientY:y}))
        const e=new TouchEvent(type,{touches,bubbles:true,cancelable:true})
        if(!target.dispatchEvent(e))throw Error('Tab gesture blocked native scrolling')
      }
      send('touchstart',180,20)
      send('touchmove',40,20+dy)
      send('touchend',40,20+dy)
      document.removeEventListener('touchmove',move)
      target.removeEventListener('touchmove',inside)
      if(local!==1)throw Error('Tab gesture did not reach its original target')
      return reached
    }
    try{
      loader.getMod=(id:string)=>id==='ModHub'?{version:'2.0.4'}:get(id)
      loader.getModListName=()=>[...list(),'ModHub']
      document.dispatchEvent(new Event(':storyready'))
      document.querySelector('#overlayButtons')!.append(holder)
      entry.onclick=()=>{
        shell.classList.remove('hidden')
        panel.classList.remove('hidden')
        panel.dataset.overlay='modloader'
        title.innerHTML='<div class="modhub-overlay-nav"><div class="tab modhub-modloader-tabs" id="overlayTabs" style="width:160px;overflow-x:auto"><button class="modhub-core-tab" style="display:block;width:420px">Tabs</button></div><button class="customOverlayClose">Close</button></div>'
      }
      entry.click()
      await frame()
      const strip=title.querySelector<HTMLElement>('#overlayTabs')!,item=strip.firstElementChild!
      const horizontal=gesture(item),vertical=gesture(item,200),multi=gesture(item,0,true)
      const body=gesture(panel.lastElementChild!)
      strip.style.overflowX='hidden'
      const clipped=gesture(item)
      strip.style.overflowX='auto'
      item.setAttribute('style','display:block;width:80px')
      const fits=gesture(item)
      item.setAttribute('style','display:block;width:420px')
      strip.dataset.sfOwner='peer'
      await frame()
      const owned=gesture(item)
      delete strip.dataset.sfOwner
      await frame()
      const recovered=gesture(item)
      const imports=[]
      for(const mode of ['single','batch','existing','retained','ambiguous','different','interactive','moved','other','foreign'])
        imports.push({mode,...await importReturn(mode)})
      panel.classList.add('hidden')
      shell.classList.add('hidden')
      await frame()
      return {horizontal,vertical,multi,body,clipped,fits,owned,recovered,closed:gesture(item),imports}
    }finally{
      holder.remove()
      loader.getMod=get
      loader.getModListName=list
    }
  })
  const {imports,...moves}=observed
  const intercept=compatDir?0:1
  assert.deepEqual(moves,{horizontal:intercept,vertical:1,multi:1,body:1,clipped:1,fits:1,owned:1,recovered:intercept,closed:1})
  for(const {mode,recognized,focus,marked} of imports){
    assert.equal(recognized,!!compatDir && !['other','foreign'].includes(mode),mode)
    assert.equal(focus,compatDir && mode==='single'?'name':mode==='moved'?'caller':'body',mode)
    assert.equal(marked,compatDir && mode==='single'?'-1':null,mode)
  }
}

// A release number alone cannot establish ownership. Change only the
// reported version in the compatible case; keep the real Loader pins intact.
async function checkOptionalWindows(p:Page){
  const results=await p.evaluate(async()=>{
    const loader=Reflect.get(window,'modUtils'),get=loader.getMod,list=loader.getModListName
    const rail=document.querySelector('#overlayButtons')!
    const shell=document.querySelector<HTMLElement>('#customOverlayContainer')!
    const panel=shell.querySelector<HTMLElement>('#customOverlay')!
    const title=panel.firstElementChild!
    const root=document.querySelector<HTMLElement>('#passages')!
    const frame=()=>new Promise<void>(ok=>requestAnimationFrame(()=>requestAnimationFrame(()=>ok())))
    const holder=document.createElement('span')
    holder.className='modhub-sidebar-entry'
    holder.innerHTML='<button class="link-internal macro-button">ModHub</button>'
    rail.append(holder)
    const options=[...rail.querySelectorAll('button')].find(n=>n.textContent.trim()==='选项')!
    const previous=options.onclick
    const answers=[]
    try{
      for(const id of ['maplebirch','ModHub']){
        const hub=id==='ModHub'
        const entry=hub?holder.querySelector('button')!:options
        const kind=hub?'modloader':'options'
        for(const mode of ['pinned','updated','absent','ambiguous','foreign','unexpected','replaced']){
          let clicks=0,closes=0,misses=0
          const version=hub?(mode==='pinned'?'2.0.4':'2.1.0'):(mode==='pinned'?'5.6.7':'5.7.0')
          loader.getModListName=()=>mode==='absent'?[]:[id]
          loader.getMod=(name:string)=>{
            if(name===id&&mode!=='absent')return {version}
            misses++
          }
          document.dispatchEvent(new Event(':storyready'))
          const duplicate=mode==='ambiguous'?entry.cloneNode(true):undefined
          if(duplicate)entry.after(duplicate)
          const breakTab=()=>{
            const tab=title.querySelector('#overlayTabs button')!
            if(hub)tab.removeAttribute('class')
            else tab.removeAttribute('data-translation-key')
          }
          entry.onclick=()=>{
            clicks++
            shell.classList.remove('hidden')
            panel.classList.remove('hidden')
            panel.dataset.overlay=kind
            title.innerHTML=hub?
              '<div class="modhub-overlay-nav"><div id="overlayTabs" class="tab modhub-modloader-tabs"><button class="link-internal macro-button">List</button></div><button class="customOverlayClose">Close</button></div>':
              '<div id="overlayTabs" class="tab"><button data-translation-key="mods settings">Tools</button></div><div class="customOverlayClose"></div>'
            const close=title.querySelector<HTMLElement>('.customOverlayClose')!
            if(mode==='foreign')close.dataset.swOwner='peer'
            if(mode==='unexpected')breakTab()
            close.onclick=()=>{
              closes++
              panel.classList.add('hidden')
              shell.classList.add('hidden')
            }
          }
          entry.click()
          await frame()
          const key=hub?'data-swc-hub':'data-swc-maple'
          const opened=root.getAttribute(key)??undefined
          if(mode==='replaced')breakTab()
          else if(hub && mode!=='unexpected')title.querySelector('#overlayTabs button')!.classList.add('modhub-core-tab')
          await frame()
          const active=root.getAttribute(key)??undefined
          title.querySelector<HTMLElement>('.customOverlayClose')!.click()
          await frame()
          answers.push({id,kind,mode,clicks,closes,misses,opened,active,closed:!root.hasAttribute(key) && !root.hasAttribute('data-swn-window')})
          duplicate?.parentNode?.removeChild(duplicate)
        }
      }
    }finally{
      options.onclick=previous
      holder.remove()
      loader.getMod=get
      loader.getModListName=list
    }
    return answers
  })
  for(const {id,kind,mode,opened,active,...outcome} of results){
    const match=!!compatDir && (mode==='pinned'||mode==='updated')
    assert.deepEqual(outcome,{clicks:1,closes:1,misses:0,closed:true},id+' '+mode)
    assert.equal(opened,match||compatDir && mode==='replaced'?kind:undefined,id+' '+mode+' on open')
    assert.equal(active,match?kind:undefined,id+' '+mode+' after mutation')
  }
  console.log(compatDir?'PASS independent overlays: identity, simulated versions, ownership, original actions and changed tab fallback':'PASS no adapter: untouched third-party gestures, reload prompt and optional controls')
}

// The game keeps a single non-modal shell in the passage. It swaps the
// title (including the close node) and hides the inner panel first on exit.
export async function prepareTabbed(p:Page){
  await p.evaluate(()=>{
    const shell=document.createElement('div')
    shell.id='customOverlayContainer'
    shell.className='customOverlayContainer hidden'
    shell.innerHTML='<div id="customOverlay" class="customOverlay hidden"><div id="customOverlayTitle"></div><div id="customOverlayContent"></div></div>'
    const panel=shell.firstElementChild as HTMLElement
    const style=document.createElement('style')
    style.textContent='#customOverlayContainer.hidden{display:none}.customOverlayContainer{position:fixed;z-index:999;inset:0}.customOverlayClose{height:24px;width:24px}'
    document.head.append(style)
    document.querySelector('#passages > .passage')!.append(shell)
    document.querySelector('#passages > dialog')!.remove()
    const keys=new Map([['日志','journal'],['社交','social'],['存档','saves'],['属性','characteristics'],['成就','gameFeats']])
    for(const button of document.querySelectorAll<HTMLButtonElement>('#overlayButtons button')){
      const name=button.textContent.trim()
      const key=keys.get(name)
      if(!key)continue
      button.disabled=false
      button.onclick=()=>{
        panel.classList.remove('hidden')
        shell.classList.remove('hidden')
        panel.dataset.overlay=key==='gameFeats' && button.closest('#startCaption')?'startFeats':key
        panel.firstElementChild!.innerHTML='<div class="tab" id="overlayTabs"><button class="link-internal macro-button"></button></div><div class="customOverlayClose"></div>'
        panel.querySelector('button')!.textContent=name
        panel.lastElementChild!.textContent='港口观测记录。'.repeat(300)
        if(key==='saves')panel.lastElementChild!.append(document.createElement('input'))
        panel.querySelector<HTMLElement>('.customOverlayClose')!.onclick=()=>{
          panel.classList.add('hidden')
          shell.classList.add('hidden')
        }
      }
    }
  })
}

// Original 0.5.13.8 button labels and result keys differ for STATS.
// Traditional labels here are script variants in a neutral fixture.
export async function checkOverlayIdentity(p:Page){
  const results=await p.evaluate(async()=>{
    const rail=document.querySelector<HTMLElement>('#overlayButtons')!
    const shell=document.querySelector<HTMLElement>('#customOverlayContainer')!
    const panel=shell.querySelector<HTMLElement>('#customOverlay')!
    const title=panel.firstElementChild!,area=panel.lastElementChild!
    const buttons=[...rail.childNodes]
    const entry=document.createElement('button')
    entry.className='link-internal macro-button'
    rail.replaceChildren(entry)
    const frame=()=>new Promise<void>(done=>requestAnimationFrame(()=>requestAnimationFrame(()=>done())))
    const seen:Record<string,string>={}
    async function read(name:string){
      await frame()
      seen[name]=document.querySelector<HTMLElement>('#passages')!.dataset.swnWindow??''
    }
    function show(kind:string){
      if(panel.dataset.overlay!==kind)panel.dataset.overlay=kind
      title.innerHTML='<div id="overlayTabs" class="tab"><button class="link-internal macro-button">港口</button></div><div class="customOverlayClose"></div>'
      area.innerHTML=kind==='traits'?'<input id="traitListsSearch"><div id="traitLists"></div>':'观潮'
      shell.classList.remove('hidden')
      panel.classList.remove('hidden')
    }
    async function close(){
      panel.classList.add('hidden')
      shell.classList.add('hidden')
      await frame()
    }
    function open(label:string,kind:string){
      entry.textContent=label
      entry.onclick=()=>show(kind)
      entry.click()
    }
    try{
      for(const [label,kind] of [['特质','traits'],['TRAITS','traits'],['特質','traits'],['STATS','statistics'],
        ['統計','statistics'],['OPTIONS','options'],['選項','options'],['CHEATS','cheats'],['作弊','cheats']] as const){
        open(label,kind)
        await read(label)
        if(label==='特质'){
          area.firstElementChild!.remove()
          await read('missing search')
        }
        await close()
      }
      open('STATS','cheats')
      await read('wrong kind')
      await close()
      const twin=entry.cloneNode() as HTMLButtonElement
      twin.textContent='统计'
      rail.append(twin)
      open('STATS','statistics')
      await read('ambiguous')
      await close()
      twin.remove()
      entry.onclick=null
      entry.click()
      await frame()
      show('statistics')
      await read('unrelated after ignored click')
      await close()
      open('STATS','statistics')
      await read('before switch')
      const next=entry.cloneNode() as HTMLButtonElement
      next.textContent='选项'
      next.onclick=()=>show('options')
      rail.append(next)
      next.click()
      await read('same panel new button')
      panel.dataset.overlay='statistics'
      await read('switch without click')
      await close()
      next.remove()
      open('选项','options')
      title.firstElementChild!.setAttribute('data-sf-owner','peer')
      await read('foreign tabs')
      return seen
    }finally{
      await close()
      rail.replaceChildren(...buttons)
    }
  })
  assert.deepEqual(results,{
    '特质':'traits','missing search':'',TRAITS:'traits','特質':'traits',STATS:'statistics','統計':'statistics',
    OPTIONS:'options','選項':'options',CHEATS:'cheats','作弊':'cheats','wrong kind':'',ambiguous:'',
    'unrelated after ignored click':'','before switch':'statistics','same panel new button':'options',
    'switch without click':'','foreign tabs':''
  })
}

export async function checkTabbedOverlay(p:Page){
  await prepareTabbed(p)
  await checkOverlayIdentity(p)
  const active=p.locator('#passages[data-swn-window]')
  const grip=p.locator('.grip')
  const close=p.locator('#customOverlayContainer .customOverlayClose')
  const social=p.locator('#overlayButtons button').filter({hasText:'社交'})
  await settle(p)
  await exerciseOverlay(p,'journal','tool')
  await switchTabbedOverlay(p)
  await surveyOverlays(p,()=>{},['saves'])
  if(compatDir)for(const id of ['ModHub','MapleBirch'] as const)await p.addScriptTag({path:adapterInput(id).source})
  await checkTabGestures(p)
  await checkOptionalWindows(p)
  // A title claimed by another owner must lose our layout immediately.
  await social.click()
  await p.locator('#overlayTabs').evaluate(n=>n.setAttribute('data-sf-owner','peer'))
  await settle(p)
  assert.equal(await active.count(),0)
  await close.click()
  await grip.waitFor()

  // A split passage keeps its native overlay in the footer. A similar
  // third-party wrapper or an outgoing page must not acquire the layout.
  const shell=p.locator('#customOverlayContainer')
  const save=p.locator('#overlayButtons button').filter({hasText:'存档'})
  await shell.evaluate(node=>{
    const footer=document.createElement('div')
    footer.id='passage-footer'
    node.replaceWith(footer)
    // The mixed page has a second, unrelated close control in the footer.
    const peer=document.createElement('div')
    peer.id='nextButtonClose'
    peer.className='customOverlayClose'
    peer.style.cssText='width:12px;height:12px'
    footer.append(peer,node)
  })
  await surveyOverlays(p,()=>{},['saves','characteristics','social','journal','feats'])
  await switchTabbedOverlay(p)
  const footer=p.locator('#passage-footer')
  await footer.evaluate(el=>{
    const version=document.createElement('div')
    version.id='gameVersionDisplay'
    version.textContent='vTest'
    version.style.cssText='position:fixed;top:1px;right:3px;width:110px;height:16px;z-index:1000'
    version.onclick=()=>{version.dataset.taps=String(Number(version.dataset.taps||0)+1)}
    el.append(version)
  })
  const version=p.locator('#gameVersionDisplay')
  for(const [width,height] of [[844,390],[320,480]] as const){
    await p.setViewportSize({width:844,height:390})
    await exerciseOverlay(p,'saves','rail',async()=>{
      await p.setViewportSize({width,height})
      assert.ok((await close.boundingBox())!.y >= (await version.evaluate(el=>el.getBoundingClientRect().bottom)),
        'The Loader shortcut must leave the full close target clear at '+width)
      await version.tap()
      assert.equal(await version.getAttribute('data-taps'),'1')
    },async control=>control.tap({position:{x:3,y:3}}))
    assert.equal(await version.getAttribute('data-taps'),'1')
    await version.evaluate(el=>el.removeAttribute('data-taps'))
  }
  await p.setViewportSize({width:1280,height:800})
  await version.evaluate(el=>el.remove())
  await save.click()
  assert.equal(await active.getAttribute('data-swn-window'),'saves')
  assert.equal((await p.locator('#nextButtonClose').boundingBox())?.width,12)
  await footer.evaluate(el=>el.setAttribute('data-sw-owner','peer'))
  await settle(p)
  assert.equal(await active.count(),0)
  await close.click()
  assert.ok(!await save.evaluate(el=>el.matches(':focus')))
  await footer.evaluate(el=>{el.removeAttribute('data-sw-owner');el.id='unrelated'})
  await save.click()
  await settle(p)
  assert.equal(await active.count(),0)
  assert.equal((await close.boundingBox())?.width,24)
  await close.click()
  await p.locator('#unrelated').evaluate(el=>{el.id='passage-footer';el.parentElement!.classList.add('passage-out')})
  await save.click()
  await settle(p)
  assert.equal(await active.count(),0)
  await close.click()
  await footer.evaluate(el=>{
    const page=el.parentElement!
    page.classList.remove('passage-out')
    page.id='passage-start'
    const title=document.createElement('div')
    title.id='startCaption'
    const split=document.createElement('div')
    split.className='sidebarButtonSplit'
    const buttons=[...document.querySelectorAll('#overlayButtons button')]
    split.append(buttons.find(b=>b.textContent==='成就')!)
    title.append(buttons.find(b=>b.textContent==='存档')!,split)
    document.getElementById('story-caption')!.replaceChildren(title)
  })
  await surveyOverlays(p,()=>{},['saves','feats'])
  const titleSave=p.locator('#startCaption > button')
  await titleSave.click()
  await titleSave.evaluate(el=>el.replaceWith(el.cloneNode(true)))
  await settle(p)
  assert.equal(await active.count(),0)
  await close.click()
  assert.ok(!await titleSave.evaluate(el=>el.matches(':focus')))
  await p.reload()
}

export async function checkOverlayChanges(p:Page){
  const grip=p.locator('.grip')
  const action=p.locator('#overlayButtons button').filter({hasText:'属性'})
  const link=p.locator('#shortcuts').getByText('角色信息',{exact:true})
  const shell=p.locator('#customOverlayContainer')
  const panel=p.locator('#customOverlay')
  const close=panel.locator('.customOverlayClose')
  const styled=p.locator('#passages[data-swn-window]')
  const open=async()=>{
    await grip.click()
    await link.click()
    await styled.waitFor()
  }
  const plain=async()=>{
    await settle(p)
    assert.equal(await styled.count(),0)
    assert.ok(await shell.evaluate(el=>el.matches(':modal') && getComputedStyle(el).backdropFilter==='none'))
  }

  // A matching label and key on a different save dialog are insufficient.
  await p.locator('#overlayButtons button').filter({hasText:'存档'}).evaluate((entry:HTMLButtonElement)=>{
    entry.click()
    document.getElementById('customOverlay')!.dataset.overlay='saves'
  })
  await plain()
  await close.click()
  await grip.waitFor()

  // A changing reading inside the open window must not trigger rail layout.
  await open()
  const counts=await p.evaluate(async()=>{
    const label=document.querySelector('#customOverlay dt')!
    const img=document.querySelector('#img')!
    const shell=document.querySelector('#customOverlayContainer')!
    const original=img.getBoundingClientRect,rects=shell.getClientRects
    let rail=0,window=0
    img.getBoundingClientRect=()=>{rail++;return original.call(img)}
    shell.getClientRects=()=>{window++;return rects.call(shell)}
    try{
      for(let i=1;i<=20;i++){
        label.textContent='观测 '+i
        await Promise.resolve()
      }
    }finally{img.getBoundingClientRect=original;shell.getClientRects=rects}
    return {rail,window}
  })
  assert.deepEqual(counts,{rail:0,window:0})
  await close.click()
  await grip.waitFor()

  // Between opening the shortcut list and activation, a different package
  // can replace the action with an identical label and a different callback.
  await grip.click()
  await action.evaluate(el=>{
    const replacement=el.cloneNode(true) as HTMLButtonElement
    replacement.onclick=()=>{replacement.dataset.invoked='yes'}
    el.replaceWith(replacement)
  })
  await link.click()
  assert.equal(await action.getAttribute('data-invoked'),null)
  await p.reload()
  for(const attr of ['disabled','hidden','aria-disabled','data-sf-owner','data-sw-owner']){
    await action.evaluate((n,key)=>n.setAttribute(key,'true'),attr)
    await grip.click()
    assert.equal(await link.count(),0,attr)
    await p.keyboard.press('Escape')
    await action.evaluate((n,key)=>n.removeAttribute(key),attr)
  }
  await action.evaluate(n=>n.after(n.cloneNode(true)))
  await grip.click()
  assert.equal(await link.count(),0)
  await p.keyboard.press('Escape')
  await action.first().click()
  await plain()
  await close.click()

  // A native sheet does not have to be an HTML dialog. Only restore
  // focus here. No grid, extra close button or claim on the whole page.
  await p.reload()
  await action.evaluate(n=>{n.style.visibility='hidden'})
  await grip.click()
  assert.equal(await link.count(),0)
  await p.keyboard.press('Escape')
  await action.evaluate((entry:HTMLButtonElement)=>{
    entry.style.removeProperty('visibility')
    const old=document.querySelector('#customOverlayContainer')!
    const shell=document.createElement('div')
    shell.id=old.id
    shell.hidden=true
    shell.style.cssText='position:fixed;inset:20px auto auto 320px;z-index:350'
    const panel=old.querySelector<HTMLElement>('#customOverlay')!
    shell.append(panel)
    old.replaceWith(shell)
    const close=panel.querySelector('button')!
    const rail=document.querySelector('#ui-bar')!
    entry.onclick=()=>{
      panel.dataset.overlay='characteristics'
      rail.classList.add('gateBlur')
      shell.hidden=false
      close.focus()
    }
    close.onclick=()=>{
      shell.hidden=true
      requestAnimationFrame(()=>rail.classList.remove('gateBlur'))
    }
  })
  await exerciseOverlay(p,'characteristics','tool',async()=>{
    assert.equal(await styled.count(),0)
    assert.equal(await shell.getAttribute('role'),null)
    assert.equal(await p.locator(':modal').count(),0)
  })
  // Before the old mask goes away, a different owner can show the same
  // shell. Its close should not send a stale request to the tool.
  await grip.click()
  await link.click()
  await close.waitFor()
  await shell.evaluate(async (n:HTMLElement)=>{
    const button=n.querySelector('button')!
    button.click()
    await Promise.resolve()
    n.hidden=false
    n.setAttribute('data-sf-owner','other')
    button.focus()
  })
  await settle(p)
  await close.click()
  await grip.waitFor()
  await settle(p)
  assert.equal(await grip.evaluate(el=>el.matches(':focus')),false)

  // Even the same node and key do not identify a re-opened native dialog.
  await p.reload()
  await open()
  await panel.evaluate(n=>{
    n.dataset.overlay='characteristics'
    n.parentElement!.setAttribute('open','')
  })
  await settle(p)
  assert.equal(await styled.count(),1)
  await shell.evaluate((node:HTMLDialogElement)=>{
    node.close()
    node.showModal()
  })
  await plain()
  await close.click()
  await grip.waitFor()
  await open()
  await panel.evaluate(n=>{n.dataset.overlay='detail'})
  await plain()
  await panel.evaluate(n=>{n.dataset.overlay='characteristics'})
  await plain()
  await close.click()
  await grip.waitFor()
  assert.ok(!await grip.evaluate(el=>el.matches(':focus')))

  await open()
  await p.locator('#passages').evaluate(n=>n.setAttribute('data-sw-owner','other'))
  await plain()
  await p.locator('#passages').evaluate(n=>n.removeAttribute('data-sw-owner'))
  await plain()
  await close.click()
  await grip.waitFor()

  // Inline tools may be withdrawn or collectively claimed by another owner.
  await open()
  await close.evaluate(n=>n.after(n.cloneNode(true)))
  await plain()
  await close.last().evaluate(n=>n.remove())
  await plain()
  await close.click()
  await grip.waitFor()
  await open()
  await panel.evaluate(n=>n.setAttribute('data-sf-owner','other'))
  await plain()
  await panel.evaluate(n=>n.removeAttribute('data-sf-owner'))
  await plain()
  await close.click()
  await grip.waitFor()
  await open()
  await close.evaluate(n=>n.setAttribute('disabled',''))
  await plain()
  await close.evaluate(n=>n.removeAttribute('disabled'))
  await p.keyboard.press('Escape')
  await grip.waitFor()

  // The original closer hands focus elsewhere. Late mask release must not
  // redirect it back to the tool, or leave a cover on the new page.
  await open()
  await close.evaluate(n=>n.addEventListener('click',()=>document.querySelector<HTMLElement>('.pack button')!.focus(),{once:true}))
  await close.click()
  await grip.waitFor()
  assert.ok(await p.locator('.pack button').evaluate(el=>el.matches(':focus')))
  await open()
  await p.locator('a[href="#next"]').evaluate((el:HTMLAnchorElement)=>el.click())
  await grip.waitFor()
  assert.ok(await p.locator('h1').evaluate(el=>el.matches(':focus')))
  assert.equal(await styled.count(),0)
  await exerciseOverlay(p,'characteristics','tool')

  // Losing the source must leave a real modal usable. pagehide releases
  // our styles and listeners, never the original control or close callback.
  await open()
  await action.evaluate(n=>n.remove())
  await plain()
  await close.click()
  await grip.waitFor()
  await p.reload()
  await open()
  await p.evaluate(()=>window.dispatchEvent(new PageTransitionEvent('pagehide',{persisted:true})))
  assert.equal(await styled.count(),1)
  await p.evaluate(()=>window.dispatchEvent(new PageTransitionEvent('pagehide')))
  await plain()
  assert.equal(await grip.count(),0)
  await close.click()
  await action.click()
  await plain()
  await close.click()
}
