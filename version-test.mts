// Contract tests only. A synthetic version string never establishes game support.
import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { resolve } from 'node:path'
import { chromium } from 'playwright'
import { checkThaliaBack } from './thalia-test.mts'
import type { StoneFree,PanelContent,PanelHandle,Palette } from './sdk/connect'

const folder=resolve(import.meta.dirname,'dist/mods')
const scripts=(id:string)=>{
  const boot=JSON.parse(readFileSync(resolve(folder,id,'boot.json'),'utf8'))
  const code:string[]=boot.scriptFileList.map((file:string)=>readFileSync(resolve(folder,id,file),'utf8'))
  return {code,version:String(boot.version)}
}
const host=scripts('StoneFreeNext'),ui=scripts('SoftWetNext')
assert.equal(host.code.length,1)
assert.equal(ui.code.length,2)
assert.equal(ui.code[0],host.code[0])
// Enforce the release boundary on the actual build graph and emitted
// entries. Integration fixtures intentionally keep the upstream names.
const graph=JSON.parse(readFileSync(resolve(folder,'SoftWetNext.modules.json'),'utf8')) as string[]
const partner=/modhub|maplebirch|deadwood|cheat_extended|cheat extended|CEcheatMenu|CE[-_](?:sideBar|tab-|settingsDiv)|NPC Avatars|CombatBody|avatar_radio_|(?:before|after)LinkZone|link-zone-position|\bpassage-(?:header|content|footer)\b|SoftWetCompat-/i
for(const item of graph)assert.doesNotMatch(item,/^ui\/(?:cheat|social|modhub|partner-controls|maplebirch|deadwood|optional-mod)\./)
for(const entry of ui.code)assert.ok(!partner.test(entry),'partner-specific code in main runtime: '+entry.match(partner)?.[0])
console.log('PASS standalone runtime graph and bundled CSS/JS: no known partner-specific entries')
const browser=await chromium.launch({channel:'chrome'})
try{
  const page=await browser.newPage({offline:true})
  const errors:string[]=[]
  page.on('pageerror',e=>errors.push(e.message))
  const shell='<div id="ui-bar"><button id="ui-bar-toggle"></button><div id="ui-bar-body"><div id="story-caption"></div></div></div><div id="story"><div id="passages"><div class="passage">test</div></div></div>'
  async function mount(version:unknown,order=['StoneFreeNext','SoftWetNext'],hostVersion=host.version,html=shell){
    await page.goto('about:blank')
    await page.setContent(html)
    await page.evaluate(({version,order,hostVersion,uiVersion})=>{
      Object.assign(window,{
        StartConfig:{version},
        modUtils:{getModListName:()=>order,getMod:(id:string)=>({version:id==='StoneFreeNext'?hostVersion:uiVersion})},
        jQuery:()=>({
          on:(event:string,f:()=>void)=>document.addEventListener(event.startsWith(':passageinit')?'test:leave':'test:passage',f),
          off:(event:string,f:()=>void)=>document.removeEventListener(event.startsWith(':passageinit')?'test:leave':'test:passage',f)
        })
      })
    },{version,order,hostVersion,uiVersion:ui.version})
    for(const name of order){
      const source=name==='StoneFreeNext'?host:name==='SoftWetNext'?ui:undefined
      if(!source)continue
      for(const content of source.code)await page.addScriptTag({content})
    }
  }
  const empty=async()=>assert.equal(await page.locator('[data-sw-next],#sw-next-settings,#sf-choose,.grip').count(),0)
  await mount('0.5.13.8',['SoftWetNext'])
  const cleanup=await page.evaluate(()=>{
    const rail=document.querySelector<HTMLElement>('#ui-bar')!
    const caption=document.querySelector('#story-caption')!
    const parent=caption.parentElement!
    const refresh=()=>document.dispatchEvent(new Event('test:passage'))
    const count=()=>['[data-sw-next-tools]','[data-sw-next]','#sw-next-settings','head style']
      .map(selector=>document.querySelectorAll(selector).length)
    const attached=count()
    const warn=console.warn
    const reports:string[][]=[]
    console.warn=(first,...args)=>{
      if(first instanceof AggregateError)reports.push(first.errors.map(e=>e.message))
      else warn(first,...args)
    }
    const remove=rail.removeAttribute.bind(rail)
    let stopped=0
    rail.removeAttribute=name=>{
      remove(name)
      if(name==='data-swn-compact'){stopped++;throw Error('test: cleanup')}
    }
    caption.remove()
    refresh()
    refresh()
    rail.removeAttribute=remove
    const detached=count()
    // Fail after styles have been inserted and again while unwinding.
    const append=document.head.append.bind(document.head)
    let failed=0,keys=0
    document.head.append=(...items)=>{
      append(...items)
      if(items.length!==3)return
      failed++
      const root=document.querySelector('[data-sw-next-tools] > div')!.shadowRoot!
      const off=root.removeEventListener.bind(root)
      root.removeEventListener=(type:string,fn:EventListenerOrEventListenerObject,options?:boolean|EventListenerOptions)=>{
        off(type,fn,options)
        if(type==='keyup'){keys++;throw Error('test: secondary cleanup')}
      }
      throw Error('test: partial mount')
    }
    parent.append(caption)
    refresh()
    document.head.append=append
    const partial=count()
    refresh()
    console.warn=warn
    return {attached,detached,partial,again:count(),stopped,failed,keys,reports}
  })
  assert.deepEqual([cleanup.stopped,cleanup.failed,cleanup.keys],[1,1,1])
  assert.deepEqual(cleanup.attached.slice(0,3),[1,2,1])
  assert.deepEqual(cleanup.detached,[0,0,0,0])
  assert.deepEqual(cleanup.partial,cleanup.detached)
  assert.deepEqual(cleanup.again,cleanup.attached)
  assert.deepEqual(cleanup.reports,[['test: cleanup'],['test: partial mount','test: secondary cleanup']])
  console.log('PASS interrupted mount, failed cleanup, repeated withdrawal and remount')
  for(const version of ['0.5.12.13','0.5.15.0','0.5.140','0.5.14.8-rc','0.5.130','0.5.13.','0.5.13.9-beta','v0.5.13.9',
    '0.5.13..9','0.5.13.9 ','0.5.13.9\n','',undefined,null,5139,['0.5.13.9']]){
    await mount(version,['SoftWetNext'])
    await empty()
  }
  for(const version of ['0.5.13','0.5.13.0','0.5.13.8','0.5.13.9','0.5.13.80','0.5.13.9.1',
    '0.5.14','0.5.14.0','0.5.14.8','0.5.14.10','0.5.14.8.1']){
    await mount(version,['SoftWetNext'])
    assert.equal(await page.locator('#sw-next-settings').count(),1,version)
    assert.equal(await page.locator('.grip').count(),1,version)
  }
  for(const version of ['0.5.13.9','0.5.14.8']){
    for(const id of ['ui-bar','story-caption','passages','ui-bar-toggle']){
      await mount(version,undefined,host.version,shell.replace('id="'+id+'"','id="missing"'))
      await empty()
    }
    // The IDs can all exist even when a different product owns the caption.
    await mount(version,undefined,host.version,shell.replace('id="ui-bar-body"','id="other"'))
    await empty()
  }
  console.log('PASS 0.5.13.x and 0.5.14.x: numeric patches, unsupported versions and missing or misplaced native anchors')
  for(const broken of ['absent','invalid','throws']){
    await mount('0.5.14.8',[])
    await page.evaluate(mode=>{
      if(mode==='absent')return Reflect.deleteProperty(window,'modUtils')
      Object.assign(window,{modUtils:{
        getModListName:()=>mode==='invalid'?'SoftWetNext':['SoftWetNext'],
        getMod:()=>{throw Error('unavailable')}
      }})
    },broken)
    for(const content of ui.code)await page.addScriptTag({content})
    await empty()
    assert.equal(await page.locator('#sf-dependency').count(),1)
  }
  await mount('0.5.13.8',['SoftWetNext','StoneFreeNext']);await empty()
  await mount('0.5.13.8',undefined,'1.0.0');await empty()
  await mount('0.5.13.8',undefined,host.version==='0.1.0'?'0.1.1':'0.1.0');await empty()
  await mount('0.5.13.8',['StoneFreeNext','StoneFreeNext','SoftWetNext']);await empty()
  await mount('0.5.13.8',['StoneFreeNext','SoftWetNext','SoftWetNext']);await empty()
  await mount('0.5.13.8',['StoneFreeHost','StoneFreeNext','SoftWetNext']);await empty()
  assert.equal(await page.locator('#sf-dependency').count(),1)
  for(const legacy of ['StoneFreeHost','DoLGameUI']){
    await mount('0.5.13.8',['SoftWetNext',legacy])
    await empty()
    assert.equal(await page.locator('#sf-dependency').count(),1)
  }
  await mount('0.5.13.8',['SoftWetNext'])
  assert.equal(await page.locator('#sw-next-settings').count(),1)
  assert.equal(await page.locator('#sf-dependency').count(),0)
  const contract=await page.evaluate(async()=>{
    const key=Symbol.for('soft-wet.next.bindTheme')
    const root=document.getElementById('passages')!
    const bind=Reflect.get(root,key)
    const area=document.createElement('section')
    const popup=area.appendChild(document.createElement('div'))
    const peer=area.appendChild(document.createElement('div'))
    document.body.append(area)
    const color=(el:Element)=>getComputedStyle(el).getPropertyValue('--swn-accent').trim()
    const stop=bind(popup)
    const starts=!!color(popup) && color(popup)===color(root) && !color(peer) && !color(document.body)
    const ignored=[popup,document.body,document.documentElement,root,document.querySelector('#ui-bar'),document.createElement('button')]
      .every(n=>bind(n)===undefined)
    popup.remove()
    await Promise.resolve()
    area.append(popup)
    const detached=!color(popup)
    const again=bind(popup)
    stop()
    stop()
    const fresh=!!color(popup)
    again()
    const clean=!color(popup)
    const other=bind(peer)
    const attr=peer.getAttributeNames().find(n=>n.startsWith('data-'))!
    peer.setAttribute(attr,'foreign')
    other()
    const preserved=peer.getAttribute(attr)==='foreign'
    bind(popup)
    document.getElementById('ui-bar-toggle')!.remove()
    document.dispatchEvent(new Event('test:passage'))
    const left=!color(popup) && !Reflect.has(root,key) && !bind(popup)
    return {starts,ignored,detached,fresh,clean,preserved,left}
  })
  assert.deepEqual(contract,{starts:true,ignored:true,detached:true,fresh:true,clean:true,preserved:true,left:true})
  console.log('PASS scoped popup theme, removal, stale release, foreign markers and UI withdrawal')
  await mount('0.5.13.8',['StoneFreeNext'])
  const original=await page.evaluateHandle(version=>{
    const provider=Reflect.get(window,Symbol.for('stone-free.next.host'))
    Reflect.set(window,'modUtils',{
      getModListName:()=>['StoneFreeNext','SoftWetNext'],
      getMod:(id:string)=>({version:id==='StoneFreeNext'?provider.version:version})
    })
    return provider
  },ui.version)
  for(const content of ui.code)await page.addScriptTag({content})
  assert.ok(await original.evaluate(first=>first===Reflect.get(window,Symbol.for('stone-free.next.host'))))
  assert.equal(await page.locator('#sw-next-settings').count(),1)
  assert.equal(await page.locator('#sf-choose').count(),1)
  await original.dispose()
  // A bad slot must never be repaired by replacing the provider behind its clients.
  for(const invalid of [{apiVersion:2},{version:'0.1.6'},{version:'0.2.0'},{createDialog:null},{registerPanel:null},{mountGraphic:null}]){
    await mount('0.5.13.8',['StoneFreeNext'])
    const owner=await page.evaluateHandle(({invalid,version})=>{
      const slot=Symbol.for('stone-free.next.host')
      const bad={...Reflect.get(window,slot),...invalid}
      Reflect.set(window,slot,bad)
      Reflect.set(window,'modUtils',{getModListName:()=>['SoftWetNext'],getMod:()=>({version})})
      return bad
    },{invalid,version:ui.version})
    for(const content of ui.code)await page.addScriptTag({content})
    await empty()
    assert.equal(await owner.evaluate(expected=>expected===Reflect.get(window,Symbol.for('stone-free.next.host'))),true)
    await owner.dispose()
  }
  console.log('PASS single ZIP: two entries in order, legacy and incompatible providers rejected without replacement')
  await mount('0.5.13.8')
  assert.equal(await page.locator('#sw-next-settings').count(),1)
  // The Loader binds a click directly on the version text. A replacement
  // containing child controls still belongs to its provider.
  const viewport=page.viewportSize()!
  await page.setViewportSize({width:390,height:700})
  const labels=await page.evaluate(()=>{
    const wrap=document.querySelector('#passages > .passage')!
    const label=document.createElement('div')
    label.id='gameVersionDisplay'
    label.textContent='vTest'
    wrap.append(label)
    const plain=getComputedStyle(label).zIndex
    const button=document.createElement('button')
    let count=0
    button.onclick=()=>count++
    label.replaceChildren(button)
    const changed=getComputedStyle(label).zIndex
    button.click()
    label.remove()
    return {plain,changed,count}
  })
  assert.deepEqual(labels,{plain:'299',changed:'auto',count:1})
  await page.setViewportSize({width:320,height:620})
  const wrapped=await page.evaluate(()=>{
    const zone=document.querySelector('#passages > .passage')!
    const bar=document.getElementById('ui-bar')!
    const toggle=document.getElementById('ui-bar-toggle')!
    const original=[...zone.childNodes]
    zone.innerHTML='<div id="passage-header"></div><div id="passage-content"></div><div id="passage-footer"><div id="gameVersionDisplay">vTest</div></div>'
    const label=document.getElementById('gameVersionDisplay')!
    const style=document.createElement('style')
    style.textContent=`#ui-bar{position:fixed;left:0;top:0;width:280px;height:50px;z-index:300}
      #ui-bar-toggle{position:absolute;top:3px;right:0;width:32px;height:32px}
      #gameVersionDisplay{position:fixed;top:1px;right:3px;width:98px;height:17px;z-index:1000}`
    document.head.append(style)
    let clicks=0
    label.onclick=()=>clicks++
    const hit=(x:number,y:number)=>document.elementFromPoint(x,y)
    const covered=[254,264,274].flatMap(x=>[9,19,29].map(y=>hit(x,y)===toggle))
    const end=hit(308,10)===label
    bar.style.left='-248px'
    const center=hit(268,10)
    if(center instanceof HTMLElement)center.click()
    label.append(document.createElement('button'))
    const replacement=getComputedStyle(label).zIndex
    zone.replaceChildren(...original)
    bar.style.removeProperty('left')
    style.remove()
    return {covered,end,center:center===label,clicks,replacement}
  })
  assert.deepEqual(wrapped,{covered:Array(9).fill(true),end:true,center:true,clicks:1,replacement:'1000'})
  const targets=await page.evaluate(async()=>{
    const passage=document.querySelector('#passages > .passage')!
    const control=document.createElement('a')
    control.className='link-internal macro-link'
    control.dataset.passage='neutral'
    control.tabIndex=0
    control.setAttribute('role','link')
    control.textContent='action'
    const br=()=>document.createElement('br')
    const original=[...passage.childNodes]
    passage.append(br(),control,br())
    const skin=()=>getComputedStyle(control).display
    // Let the row observer see text nodes and ownership changes. Inspect
    // at the next microtask, before yielding to a timer or a paint.
    await Promise.resolve()
    const row=skin()
    const height=control.getBoundingClientRect().height
    control.classList.add('extension')
    await Promise.resolve()
    const foreign=skin()
    control.classList.remove('extension')
    control.setAttribute('aria-disabled','true')
    await Promise.resolve()
    const disabled=skin()
    control.removeAttribute('aria-disabled')
    control.previousElementSibling!.remove()
    await Promise.resolve()
    const inline=skin()
    passage.replaceChildren(...original)
    return {row,height,foreign,disabled,inline}
  })
  assert.deepEqual(targets,{row:'inline-flex',height:44,foreign:'inline',disabled:'inline',inline:'inline'})
  await page.setViewportSize(viewport)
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
  await mount('0.5.13.8',['StoneFreeNext'])
  await page.emulateMedia({reducedMotion:'reduce'})
  // A painter can already hold real resources before either observer runs.
  // The caller cannot release a handle which never reached it.
  const interrupted=await page.evaluate(()=>{
    const api:StoneFree=Reflect.get(window,Symbol.for('stone-free.next.host'))
    const node=document.createElement('div')
    document.body.append(node)
    const proto=IntersectionObserver.prototype,observe=proto.observe
    proto.observe=function(el){
      if(el===node)throw Error('Interrupted surface mount')
      observe.call(this,el)
    }
    let releases=0,errors:string[]=[]
    try{
      for(const failCleanup of [false,true]){
        try{
          api.mountGraphic(node,()=>({draw(){},release(){
            releases++
            if(failCleanup)throw Error('Interrupted cleanup')
          }}),()=>0)
        }catch(e){
          for(const cause of e instanceof AggregateError?e.errors:[e])errors.push(cause.message)
        }
      }
      return {releases,errors,children:node.childElementCount}
    }finally{proto.observe=observe;node.remove()}
  })
  assert.deepEqual(interrupted,{releases:2,errors:['Interrupted surface mount','Interrupted surface mount','Interrupted cleanup'],children:0})
  // Existing content can use a sheet without the flagship product. Keep
  // native delegation and don't unlock a sibling which was already inert.
  const ownership=await page.evaluate(async()=>{
    const api:StoneFree=Reflect.get(window,Symbol.for('stone-free.next.host'))
    const parent=document.querySelector('.passage')!
    const panel=document.createElement('section')
    const field=document.createElement('input')
    const neighbour=document.createElement('button')
    const locked=document.createElement('button')
    locked.inert=true
    panel.append(field)
    parent.append(neighbour,panel,locked)
    let requests=0
    const open=()=>api.presentSheet!(panel,field,'收件箱',()=>{requests++;return true})!
    const first=open()
    const later=document.createElement('button')
    parent.append(later)
    await Promise.resolve()
    const held=neighbour.inert && later.inert && field===document.activeElement && panel.parentNode===parent
    field.dispatchEvent(new KeyboardEvent('keydown',{key:'Escape',bubbles:true,isComposing:true}))
    field.dispatchEvent(new KeyboardEvent('keydown',{key:'Escape',bubbles:true}))
    const end=new Promise<void>((resolve,reject)=>{
      const timer=setTimeout(()=>reject(Error('sheet retained after external hide')),2000)
      first.signal.addEventListener('abort',()=>{clearTimeout(timer);resolve()},{once:true})
    })
    panel.hidePopover()
    await end
    const reset=!neighbour.inert && !later.inert && locked.inert && !panel.hasAttribute('role')
    const second=open()
    first.dispose()
    const owns=panel.matches(':popover-open') && !second.signal.aborted
    panel.remove()
    await Promise.resolve()
    const clean=second.signal.aborted && !neighbour.inert && !later.inert && locked.inert && !panel.hasAttribute('popover')
    panel.setAttribute('role','region')
    parent.append(panel)
    const foreign=open()===undefined && panel.getAttribute('role')==='region'
    panel.remove();neighbour.remove();later.remove();locked.remove()
    return {held,requests,reset,owns,clean,foreign}
  })
  assert.deepEqual(ownership,{held:true,requests:1,reset:true,owns:true,clean:true,foreign:true})
  console.log('PASS Host alone: in-place sheet, neighbours, IME, external hide, stale disposal and removal')
  // External authors may register their own panel while the product mounts.
  // Only one attachment owns each button. A torn-down child cannot close its successor.
  const lifecycle=await page.evaluate(()=>{
    const api:StoneFree=Reflect.get(window,Symbol.for('stone-free.next.host'))
    let mounts=0,closes=0,widgets=0,disposeCount=0
    const openings:PanelContent[]=[]
    const enter=()=>document.dispatchEvent(new Event('test:passage'))
    const press=(id:string)=>document.getElementById(id)!.click()
    const focus=()=>document.activeElement?.id
    let publish!:(palette:Palette)=>void
    let child!:PanelHandle
    const release=api.registerInterface({
      id:'ink',title:'读本',entry:{id:'ink-button',title:'阅读'},
      mount(_button,_nodes,theme){
        mounts++
        if(mounts>1)throw Error('Recursive attach')
        publish=theme
        child=api.registerPanel({id:'ink-tool',title:'书签',render(ctx){
          openings.push(ctx)
          ctx.signal.addEventListener('abort',()=>closes++)
        }})
        return {dispose(){disposeCount++;child.dispose()}}
      }
    })
    const counts=[mounts]
    Object.assign(window,{Wikifier:class {
      constructor(node:HTMLElement){
        const action=document.createElement('button')
        action.id='nested'
        action.onclick=()=>child.open(action)
        node.append(action)
        widgets++
      }
    }})
    const outer=api.registerPanel({id:'test-panel',title:'手记',widget:'testNotes'})
    press('test-panel')
    press('nested')
    const first=openings[0]!
    first.close()
    const returned=focus()
    press('nested')
    first.close()
    const liveAfterStale=!openings[1]!.signal.aborted
    openings[1]!.close()
    const before=document.querySelector<HTMLElement>('[data-sf-widget]')!
    const tone={accent:'#aabbcc',surface:'#191a20',text:'#fdfdfd'}
    publish(tone)
    const shared=before.style.getPropertyValue('--sf-accent')
    const caption=document.querySelector('#story-caption')!
    caption.innerHTML='<div id="storyCaptionContent"><div id="overlayButtons"></div></div>'
    enter()
    const kept=before.isConnected && document.querySelectorAll('#test-panel').length===1
    const beforeLeave=widgets
    document.dispatchEvent(new Event('test:leave'))
    const cleared=!before.isConnected
    enter()
    outer.open()
    const afterLeave=widgets
    release()
    release()
    publish(tone)
    const next=document.querySelector<HTMLElement>('[data-sf-widget]')!
    const restored=next.style.getPropertyValue('--sf-accent')
    outer.dispose()
    outer.open()
    window.dispatchEvent(new PageTransitionEvent('pagehide'))
    enter()
    counts.push(mounts,disposeCount,closes)
    return {counts,returned,liveAfterStale,shared,kept,cleared,beforeLeave,afterLeave,restored,
      remaining:document.querySelectorAll('#test-panel,#ink-tool,#sf-choose,[data-sf-widget]').length}
  })
  assert.deepEqual(lifecycle,{counts:[1,1,1,2],returned:'nested',liveAfterStale:true,shared:'#aabbcc',kept:true,
    cleared:true,beforeLeave:1,afterLeave:2,restored:'#aad0eb',remaining:0})
  console.log('PASS neutral only: version/order, grip, reattach, nested focus, stale close, theme, Widget and disposal')
  await checkThaliaBack(page,host.code[0]!)
  assert.deepEqual(errors,[])
}finally{await browser.close()}
