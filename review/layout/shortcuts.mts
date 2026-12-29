import assert from 'node:assert/strict'
import type {Page} from 'playwright'
import {settings,settle} from './desk-settings.mts'
import {checkTone} from './tone.mts'

export function shortcutControls(p:Page){
  const grip=p.locator('.grip'),bar=p.locator('.dock'),menu=p.locator('#shortcuts')
  const dialog=p.getByRole('dialog',{name:'界面设置'})
  const more=bar.locator('.more')
  const action=(name:string)=>menu.getByRole('button',{name,exact:true})
  const common=(name:string)=>bar.getByRole('button',{name,exact:true})
  const edit=async()=>{
    await (await grip.isVisible()?grip:more).tap()
    await action('界面设置').tap()
    await dialog.getByRole('button',{name:'快捷工具'}).tap()
  }
  const save=async()=>{
    await dialog.getByRole('button',{name:'保存',exact:true}).tap()
    await dialog.waitFor({state:'hidden'})
    await settle(p)
  }
  const fitLabels=async()=>{
    const space=await dialog.getByRole('radiogroup',{name:'入口布局'}).locator('label').evaluateAll(labels=>
      labels.map(label=>{
        const box=label.getBoundingClientRect()
        const text=document.createRange()
        text.selectNodeContents(label.lastChild!)
        const r=text.getBoundingClientRect()
        return {label:label.textContent,width:box.width,height:box.height,text:r.width,
          inset:Math.min(r.left-box.left,box.right-r.right)}
      }))
    assert.ok(space.length===2 && space.every(b=>b.width>=44 && b.height>=44 && b.text>0 && b.inset>=4),JSON.stringify(space))
  }
  const layout=async(name:string)=>{
    await fitLabels()
    await dialog.getByRole('radio',{name,exact:true}).check()
    await fitLabels()
  }
  const move=(name:string)=>dialog.getByRole('button',{name,exact:true}).tap()
  const names=()=>bar.locator('button').evaluateAll(list=>list.map(n=>n.getAttribute('aria-label')||n.textContent.trim()))
  const usable=async()=>{
    await bar.waitFor()
    await settle(p)
    const boxes=await bar.evaluate(n=>{
      const root=n.getRootNode() as ShadowRoot
      const toggle=document.getElementById('ui-bar-toggle')!.getBoundingClientRect()
      return [...n.querySelectorAll('button')].map(b=>{
        const r=b.getBoundingClientRect()
        const clear=r.bottom<=toggle.top || r.top>=toggle.bottom || r.left>=toggle.right || r.right<=toggle.left
        const hit=b.contains(root.elementFromPoint(r.x+r.width/2,r.y+r.height/2))
        return {box:[r.x,r.y,r.width,r.height],clear,hit,ok:r.width>=44 && r.height>=44 &&
          r.left>=0 && r.right<=innerWidth && r.top>=0 && r.bottom<=innerHeight &&
          b.scrollWidth<=b.clientWidth+1 && b.scrollHeight<=b.clientHeight+1}
      })
    })
    assert.ok(boxes.length>1 && boxes.every(b=>b.hit && b.clear && b.ok),JSON.stringify(boxes))
  }
  return {grip,bar,more,menu,dialog,action,common,save,layout,move,names,edit,usable}
}

export async function checkShortcuts(p:Page,url:string){
  await p.goto(url+'?rail')
  const {grip,bar,more,menu,dialog,action,common,save,layout,move,names,edit,usable}=shortcutControls(p)
  const pressed=()=>dialog.getByRole('button',{name:'显示快捷项角色信息'}).getAttribute('aria-pressed')
  const focus=()=>p.evaluate(()=>document.querySelector('[data-sw-next-tools] > div')?.shadowRoot?.activeElement?.textContent?.trim())
  await settings(p,150,140)
  await edit()
  await move('显示快捷项角色信息')
  assert.equal(await pressed(),'false')
  await move('上移日志')
  await layout('底栏')
  await move('放弃更改')
  await grip.waitFor()
  await edit()
  assert.equal(await pressed(),'true')
  assert.ok(await dialog.getByRole('radio',{name:'侧边工具柄'}).isChecked())
  await move('上移日志')
  await move('显示快捷项角色信息')
  await layout('底栏')
  await save()
  await usable()
  assert.deepEqual(await names(),['日志','沉浸阅读','阅读回看','更多'])
  await p.reload()
  await usable()
  assert.deepEqual(await names(),['日志','沉浸阅读','阅读回看','更多'])
  assert.equal(await grip.count(),0)
  await more.press('ArrowRight')
  assert.equal(await focus(),'日志')
  await p.keyboard.press('ArrowLeft')
  assert.equal(await focus(),'更多')
  await p.keyboard.press('Enter')
  await menu.waitFor()
  assert.equal(await focus(),'日志')
  await checkTone(action('日志'),'squircle')
  assert.equal(await action('角色信息').count(),0)
  await p.keyboard.press('Escape')
  assert.equal(await focus(),'更多')
  for(const [name,marker,back,expected] of [
    ['日志','#passages[data-swn-window=journal]','.customOverlayClose','日志'],
    ['沉浸阅读','.reader-tools','.reader-tools button:last-child','沉浸'],
    ['阅读回看','#passages[data-swn-history]','','回看']
  ] as const){
    await common(name).tap()
    await p.locator(marker).waitFor({state:'attached'})
    if(back)await p.locator(back).tap()
    else await p.keyboard.press('Escape')
    await p.locator(marker).waitFor({state:'detached'})
    await usable()
    assert.equal(await focus(),expected,'return from '+name)
  }

  await p.locator('#ui-bar-toggle').tap()
  await p.locator('#ui-bar.stowed').waitFor()
  for(const [width,height] of [[320,480],[744,320],[390,768]] as const){
    await p.setViewportSize({width,height})
    await usable()
    assert.ok(await p.evaluate(()=>document.documentElement.scrollWidth<=innerWidth))
    await more.tap()
    await action('隐藏底栏').scrollIntoViewIfNeeded()
    await action('隐藏底栏').tap({trial:true})
    await p.keyboard.press('Escape')
    await menu.waitFor({state:'hidden'})
    await p.evaluate(()=>window.scrollTo({top:document.body.scrollHeight,behavior:'instant'}))
    await settle(p)
    const bottom=await p.locator('.passage').evaluate(el=>el.getBoundingClientRect().bottom)
    assert.ok(bottom<=(await bar.boundingBox())!.y+1,'end of text '+width)
    await p.evaluate(()=>window.scrollTo({top:0,behavior:'instant'}))
  }
  await p.evaluate(()=>{
    const input=document.createElement('textarea')
    input.id='entry'
    document.querySelector('.passage')!.prepend(input)
    input.focus()
  })
  await grip.waitFor()
  assert.equal(await p.locator('[data-swn-dock]').count(),0)
  await p.locator('#entry').evaluate(n=>n.remove())
  await usable()

  await edit()
  await layout('侧边工具柄')
  await save()
  await grip.tap()
  assert.equal(await action('角色信息').count(),0)
  assert.deepEqual(await menu.locator('button').allTextContents(),['日志','沉浸阅读','阅读回看','界面设置','隐藏工具柄'])
  await p.keyboard.press('Escape')
  await edit()
  await layout('底栏')
  await save()
  await more.tap()
  await action('隐藏底栏').tap()
  await bar.waitFor({state:'detached'})
  assert.equal(await p.locator('[data-swn-dock]').count(),0)
  assert.equal(await p.evaluate(()=>document.activeElement?.id),'ui-bar-toggle')
  await p.locator('#ui-bar-toggle').tap()
  await p.locator('#sw-next-settings').tap()
  await move('快捷工具')
  await dialog.getByRole('switch',{name:'显示底栏'}).check()
  await save()
  await p.locator('#ui-bar-toggle').tap()
  await usable()
  assert.deepEqual(await names(),['日志','沉浸阅读','阅读回看','更多'])
  await edit()
  await move('恢复本页默认')
  await save()
  await grip.tap()
  assert.equal((await menu.locator('button').allTextContents())[0],'角色信息')
  assert.ok(!await bar.count())
  await p.setViewportSize({width:1280,height:800})
  await p.reload()
  await grip.waitFor()
  await changedDoor(p)
  console.log('PASS shortcuts: shared order, cancel, reload, keyboard, 3 return paths, 4 sizes, 140%, form fallback, recovery and reset')
}


// An inert sample can delay or replace a binding without navigating a game.
async function changedDoor(p:Page){
  const {grip,action,menu}=shortcutControls(p)
  const state=await p.evaluateHandle(()=>{
    const page=document.querySelector<HTMLElement>('.passage')!
    page.id='passage-bedroom'
    page.dataset.passage='Bedroom'
    const a=document.createElement('a')
    a.role='link'
    a.dataset.passage='Mirror'
    a.tabIndex=0
    a.className='link-internal macro-link'
    a.textContent='(4) 镜子'
    const data={a,game:{passage:'Other'},clicks:0,click:[{namespace:'aria-clickable.macros',handler:()=>{}}]}
    a.addEventListener('click',()=>data.clicks++)
    page.append(a)
    Reflect.set(window,'SugarCube',{State:data.game})
    Reflect.set(window,'jQuery',{_data:()=>({click:data.click})})
    return data
  })
  const mirror=action('镜子')
  const rejected=async()=>{
    await grip.tap()
    await menu.waitFor()
    assert.equal(await mirror.count(),0)
    await p.keyboard.press('Escape')
  }
  await rejected()
  await state.evaluate(s=>{s.game.passage='Bedroom';s.a.style.opacity='0'})
  await rejected()
  await state.evaluate(s=>{s.a.style.opacity='';s.a.style.pointerEvents='none'})
  await rejected()
  await state.evaluate(s=>{s.a.style.pointerEvents='';s.a.textContent='剧情选项'})
  await rejected()
  await state.evaluate(s=>{s.a.textContent='镜子';s.click.push(s.click[0]!)})
  await rejected()
  await state.evaluate(s=>{s.click.pop()})
  for(const mutation of ['binding','link','room']){
    await grip.tap()
    await mirror.waitFor()
    await mirror.evaluate((b:HTMLButtonElement,[s,what])=>{
      const next=s.a.cloneNode(true) as HTMLAnchorElement
      next.addEventListener('click',()=>s.clicks++)
      if(what==='binding')s.click[0]!.handler=()=>{}
      if(what==='link')s.a.replaceWith(next)
      if(what==='room')s.game.passage='Other'
      b.click()
      next.replaceWith(s.a)
      s.game.passage='Bedroom'
    },[state,mutation] as const)
    await menu.waitFor({state:'hidden'})
    assert.equal(await state.evaluate(r=>r.clicks),0,mutation)
  }
  await grip.tap()
  await mirror.evaluate((b:HTMLButtonElement)=>{b.click();b.click()})
  await rejected()
  assert.equal(await state.evaluate(s=>s.clicks),1)
  await state.dispose()
  console.log('PASS bedroom: wrong room, false label, invisible, duplicate or rebound click, identical replacement, one dispatch with no response')
}

// Keep the game and original click handlers untouched. Count outgoing
// activations at the native link and wait for its actual destination.
export async function checkLiveShortcuts(p:Page,report:(message:string)=>void){
  const {grip,bar,more,menu,action,common,edit,save,layout,move,names,usable}=shortcutControls(p)
  const room=p.locator('#passage-bedroom:not(.passage-out)')
  const hits=await p.evaluateHandle(()=>{
    const events=new AbortController()
    const count={wardrobe:0,mirror:0}
    document.addEventListener('click',ev=>{
      if(!(ev.target instanceof Element))return
      const target=ev.target.closest<HTMLAnchorElement>('#passage-bedroom a[data-passage]')
      if(target?.dataset.passage==='Wardrobe')count.wardrobe++
      if(target?.dataset.passage==='Mirror')count.mirror++
    },{signal:events.signal,capture:true})
    return {events,count}
  })
  const check=async(wardrobe:number,mirror:number)=>{
    assert.deepEqual(await hits.evaluate(r=>r.count),{wardrobe,mirror})
    assert.equal(await p.locator('.passage:not(.passage-out) .error').count(),0)
  }
  try{
    await grip.tap()
    await action('衣柜').waitFor()
    await action('镜子').waitFor()
    const original=room.locator('a[data-passage="Mirror"]')
    // Mutate a marker and dispatch within the same task, before any
    // observers have had a chance to retire the stale offer.
    const old=await original.elementHandle()
    assert.ok(old)
    await action('镜子').evaluate((button:HTMLButtonElement,link)=>{
      link.setAttribute('aria-disabled','true')
      try{button.click()}finally{link.removeAttribute('aria-disabled')}
    },old)
    await old.dispose()
    await menu.waitFor({state:'hidden'})
    await room.waitFor()
    await check(0,0)
    for(const key of ['hidden','inert','aria-hidden','disabled','aria-disabled','data-sf-owner','data-sw-owner']){
      await original.evaluate((el,k)=>el.setAttribute(k,'true'),key)
      try{
        await grip.tap()
        assert.equal(await action('镜子').count(),0,key)
        await action('衣柜').waitFor()
        await p.keyboard.press('Escape')
      }finally{await original.evaluate((el,k)=>el.removeAttribute(k),key)}
    }
    await grip.tap()
    await action('镜子').waitFor()
    await original.evaluate(n=>n.after(n.cloneNode(true)))
    try{
      await action('镜子').waitFor({state:'detached'})
      await action('衣柜').waitFor()
      await p.keyboard.press('Escape')
    }finally{await original.nth(1).evaluate(n=>n.remove())}
    await check(0,0)
    report('Bedroom only: one original invisible, disabled, owned, stale or duplicated suppresses only its own shortcut')
    await edit()
    await layout('底栏')
    await move('上移镜子')
    await save()
    await usable()
    assert.deepEqual(await names(),['角色信息','日志','镜子','更多'])
    await common('镜子').tap()
    await p.locator('#passage-mirror:not(.passage-out)').waitFor()
    await usable()
    await check(0,1)
    await more.tap()
    await menu.waitFor()
    assert.equal(await action('镜子').count()+await action('衣柜').count(),0)
    await p.keyboard.press('Escape')
    // The random reflection choice can also lead to Bedroom. Leave via
    // the original exit without choosing an interaction with the mirror.
    await p.locator('#passage-mirror:not(.passage-out) a[data-passage=Bedroom]:visible')
      .filter({hasText:/^\s*(?:\(\d+\)\s*)?离开\s*$/}).tap()
    await room.waitFor()
    if(!await p.locator('#ui-bar.stowed').count())await p.locator('#ui-bar-toggle').tap()
    await p.setViewportSize({width:320,height:480})
    await p.locator('#ui-bar.stowed[data-swn-overview=sheet]').waitFor()
    await usable()
    assert.deepEqual(await names(),['角色信息','日志','镜子','更多'])
    const before=await bar.boundingBox()
    assert.ok(before)
    await p.locator('#ui-bar-toggle').tap()
    await p.locator('[data-swn-shade]').waitFor()
    await bar.waitFor({state:'hidden'})
    assert.equal(await p.locator('[data-swn-dock]').count(),0)
    await p.locator('#ui-bar-toggle').tap()
    await usable()
    await more.tap()
    await action('衣柜').tap()
    await p.locator('#passage-wardrobe:not(.passage-out)').waitFor()
    await settle(p)
    await check(1,1)
    await (await grip.isVisible()?grip:more).tap()
    await menu.waitFor()
    assert.equal(await action('镜子').count()+await action('衣柜').count(),0)
    await p.keyboard.press('Escape')
    report('Original mirror and wardrobe links received one click each, bedroom entries cleared on both destinations, 320 × 480 bar '+JSON.stringify(before))
  }finally{
    await hits.evaluate(r=>r.events.abort())
    await hits.dispose()
  }
}
