import {adapterInput,compatDir} from './compat-inputs.mts'
import assert from 'node:assert/strict'
import {resolve} from 'node:path'
import type { Page } from 'playwright'

// Uses the actual settings entry. Everything outside that entry, including
// the text and the deliberately failing storage, belongs to the offline desk.
export async function checkReading(page:Page, out:string) {
  const key='soft-wet.next.game.v1'
  const dialog=page.getByRole('dialog',{name:'界面设置'})
  const grip=page.locator('.grip')
  const current=page.locator('.passage')
  const slider=(name:string)=>dialog.getByRole('slider',{name})
  const action=(name:string)=>dialog.getByRole('button',{name,exact:true})
  const font=slider('正文字号')
  const stored=()=>page.evaluate(k=>localStorage.getItem(k),key)
  const frames=()=>page.evaluate(()=>new Promise<void>(done=>requestAnimationFrame(()=>requestAnimationFrame(()=>done()))))
  const close=async()=>{await dialog.waitFor({state:'hidden'});await frames()}
  const read=async()=>{
    await grip.click()
    await page.locator('#shortcuts button').filter({hasText:'界面设置'}).click()
    await dialog.locator('.reading-sheet').waitFor()
    await dialog.evaluate(async d=>Promise.allSettled(d.getAnimations({subtree:true}).map(a=>a.finished)).then(()=>{}))
    await frames()
    assert.equal(await dialog.locator('.sample').count(),0)
  }
  const view=async(width:number,height:number)=>{
    await page.setViewportSize({width,height})
    await frames()
  }
  const clear=async()=>{
    assert.equal(await page.locator('[data-swn-trial]').count(),0)
    assert.equal(await page.locator('#ui-bar').evaluate(e=>getComputedStyle(e).opacity),'1')
  }
  const css=async(selector:string)=>page.locator(selector).first().evaluate(el=>parseFloat(getComputedStyle(el).fontSize))
  const geometry=()=>page.locator('.intro').evaluate(p=>{
    const text=p.firstChild!
    const r=document.createRange()
    r.setStart(text,0); r.setEnd(text,1)
    return {y:r.getBoundingClientRect().top,scroll:scrollY,size:parseFloat(getComputedStyle(p).fontSize)}
  })
  const original=await stored()
  await view(390,700)
  // Only the isolated offline desk. Neither loading a corrupt record nor
  // cancelling a draft should rewrite the record behind the user's back.
  assert.equal(new URL(page.url()).protocol,'file:')
  const broken='{"font":120,'
  await page.evaluate(({key,broken})=>localStorage.setItem(key,broken),{key,broken})
  try{
    await page.reload()
    await read()
    assert.equal(await font.inputValue(),'100')
    assert.equal((await geometry()).size,16)
    await font.fill('125')
    await page.keyboard.press('Escape')
    await close()
    assert.equal(await stored(),broken)
    await read()
    await font.fill('115')
    await action('保存').click()
    await close()
    await page.reload()
    await grip.waitFor()
    assert.equal(JSON.parse((await stored())!).font,115)
    assert.ok(Math.abs((await geometry()).size-18.4)<.01)
  }finally{
    await page.evaluate(({key,original})=>{
      if(original===null)localStorage.removeItem(key)
      else localStorage.setItem(key,original)
    },{key,original})
  }
  console.log('PASS reading: malformed record, default display, cancel, explicit repair and reload')
  await page.reload()
  await grip.waitFor()
  for (const base of [16,18]){
    await page.locator('#passages').evaluate((e,n)=>{(e as HTMLElement).style.fontSize=n+'px'},base)
    const before=await geometry()
    await read()
    const trial=await geometry()
    const rule=await page.evaluateHandle(()=>{
      for(const node of document.head.querySelectorAll('style')){
        const first=node.sheet?.cssRules[0]
        if(first instanceof CSSStyleRule && first.selectorText==='#passages[data-sw-next] > .passage[data-swn-trial]')return first
      }
      throw Error('Missing reading preview rule')
    })
    for (const value of [50,75,100,120,150]){
      await font.fill(String(value))
      await frames()
      assert.ok(await rule.evaluate((r,size)=>r.parentStyleSheet?.cssRules[0]===r &&
        r.style.getPropertyValue('--swn-font')===size+'%',value),'slider replaced its trial rule')
      const actual=await geometry()
      assert.ok(Math.abs(actual.size-base*value/100)<.01)
      assert.ok(Math.abs(actual.y-trial.y)<1.1,'the same line should stay in place')
      assert.ok(actual.y>=0 && actual.y+actual.size<(await dialog.boundingBox())!.y)
      assert.equal(await css('a[href="#next"]'),16)
      const small=await dialog.locator('button:visible,input:visible').evaluateAll(items=>items.some(item=>{
        const r=item.getBoundingClientRect()
        return r.height<44 || r.width<44
      }))
      assert.equal(small,false)
      if(value===120 && base===16)await page.screenshot({path:resolve(out,'desk-reading.png')})
      assert.equal(await stored(),original)
    }
    await action('减小正文字号').click()
    assert.equal(await font.inputValue(),'145')
    await action('增大正文字号').click()
    assert.equal(await font.inputValue(),'150')
    await action('字号回到 100%').click()
    assert.equal(await font.inputValue(),'100')
    await slider('按钮大小').fill('125')
    assert.equal(await css('a[href="#next"]'),20)
    assert.equal((await geometry()).size,base)
    await slider('行距').fill('180')
    await slider('段落间距').fill('24')
    assert.equal(await page.locator('.message').evaluate(e=>getComputedStyle(e).marginTop),'24px')
    await font.fill('150')
    const anchored=await geometry()
    await page.mouse.move(60,118)
    await page.mouse.wheel(0,420)
    await frames()
    assert.equal((await geometry()).scroll,anchored.scroll)
    await page.touchscreen.tap(70,95)
    assert.ok(await dialog.isVisible())
    await action('快捷工具').click()
    await clear()
    await rule.dispose()
    assert.equal((await geometry()).size,before.size)
    await action('阅读排版').click()
    await view(844,390)
    await dialog.locator('.sample').waitFor()
    await clear()
    assert.equal(await font.inputValue(),'150')
    for(const [w,h] of [[700,340],[320,505],[390,700]] as const) {
      await view(w,h)
      await dialog.locator('.reading-sheet').waitFor()
      const box=await dialog.boundingBox()
      const line=await geometry()
      assert.ok(box && Math.abs(box.y+box.height-h)<=1 && line.y>=0 && line.y+line.size<box.y)
      assert.ok(await dialog.evaluate(d=>[d,...d.querySelectorAll('.body,.sheet,footer')].every(n=>n.scrollWidth<=n.clientWidth+1)))
      assert.equal(await font.inputValue(),'150')
    }
    await action('放弃更改').click()
    await close()
    await clear()
    assert.equal(await stored(),original)
    assert.deepEqual(await geometry(),before)
    assert.ok(await grip.evaluate(e=>e.matches(':focus')))
  }
  console.log('PASS reading: 16/18 px, 50–150%, fixed touch sizes, rotation, scroll shield and cancel')

  // Use the first character of a visible line, not a font-specific column.
  // Query the browser's line boxes independently of the product's search.
  const anchor=()=>page.locator('.intro').evaluateHandle(p=>{
    p.textContent=p.textContent!.repeat(32)
    const r=document.createRange()
    const mark=(offset:number)=>{
      r.setStart(p.firstChild!,offset); r.setEnd(p.firstChild!,offset+1)
      return r.getBoundingClientRect().y
    }
    let i=240
    const top=mark(i)
    while(i && mark(i-1)===top)i--
    mark(i)
    scrollBy(0,Math.floor(top)+1)
    return r
  })
  const line=await anchor()
  const cursor=()=>line.evaluate(r=>r.getBoundingClientRect().y)
  const y=await cursor()
  await read()
  for(const value of ['75','150','50']) {
    await font.fill(value)
    await frames()
    assert.ok(Math.abs(await cursor()-y)<1.1,'long text lost its active line')
  }
  await page.keyboard.press('Escape')
  await close()
  assert.ok(Math.abs(await cursor()-y)<1.1)
  await line.dispose()

  // A saved narrow column is inactive while the trial rule owns the page.
  // On dismissal the bookmark must be measured with that column back in force.
  await view(680,720)
  const narrow=JSON.stringify({next2:{column:24}})
  await page.evaluate(({key,narrow})=>localStorage.setItem(key,narrow),{key,narrow})
  try{
    await page.reload()
    await grip.waitFor()
    await page.evaluate(()=>scrollTo(0,0))
    const held=await anchor()
    const top=()=>held.evaluate(r=>r.getBoundingClientRect().top)
    const width=()=>page.locator('#passages').evaluate(n=>n.clientWidth)
    const start=await top(),savedWidth=await width()
    await read()
    await font.fill('125')
    await frames()
    assert.ok(Math.abs(await top()-start)<1.1)
    await action('字体与列宽').click()
    await slider('正文宽度').fill('54')
    await frames()
    assert.ok(await width()>savedWidth,'default width retained a draft column rule')
    await action('快捷工具').click()
    await frames()
    await clear()
    assert.equal(await width(),savedWidth)
    assert.ok(Math.abs(await top()-start)<1.1,'tab switch lost the saved column anchor')
    await action('阅读排版').click()
    await frames()
    assert.ok(await width()>savedWidth)
    await action('放弃更改').click()
    await close()
    await clear()
    assert.equal(await width(),savedWidth)
    assert.ok(Math.abs(await top()-start)<1.1,'cancel lost the saved column anchor')
    assert.equal(await stored(),narrow)
    await held.dispose()
  }finally{
    await page.evaluate(({key,original})=>{
      if(original===null)localStorage.removeItem(key)
      else localStorage.setItem(key,original)
    },{key,original})
    await view(390,700)
  }

  await page.reload()
  await read()
  await font.fill('75')
  await page.evaluate(key=>{
    const write=Storage.prototype.setItem
    Storage.prototype.setItem=function(k,v){
      if(k===key){
        Storage.prototype.setItem=write
        throw new DOMException('test','QuotaExceededError')
      }
      write.call(this,k,v)
    }
  },key)
  await action('保存').click()
  await dialog.getByText('保存失败，请重试').waitFor()
  const message=dialog.locator('footer [role=status]')
  assert.equal(await message.evaluate(n=>getComputedStyle(n).color),'rgb(255, 176, 168)')
  assert.ok(await action('保存').isEnabled())
  await dialog.screenshot({path:resolve(out,'desk-write-retry.png')})
  assert.equal(await stored(),original)
  assert.equal(await font.inputValue(),'75')
  assert.equal((await geometry()).size,12)
  for(const value of [75,50]){
    if(value===50){await read();await font.fill('50')}
    await action('保存').click()
    await close()
    await clear()
    await page.reload()
    await grip.waitFor()
    assert.equal((await geometry()).size,value*.16)
    assert.equal(JSON.parse((await stored())!).font,value)
  }
  await read()
  await font.fill('135')
  const held=await current.elementHandle()
  assert.ok(held)
  await page.evaluate(()=>document.dispatchEvent(new Event(':passageinit')))
  assert.equal(await held.evaluate(e=>e.hasAttribute('data-swn-trial')),false)
  await held.dispose()
  await clear()
  assert.equal((await geometry()).size,8)
  await close()
  assert.equal(await page.locator('dialog.settings[open]').count(),0)
  assert.equal(JSON.parse((await stored())!).font,50)
  // Visit the wrapped second stop via the same link a reader uses. Include
  // a direct text run and two probes with the exact native link signatures.
  await page.locator('a[href="#next"]').tap()
  const body=page.locator('#passage-content')
  await body.waitFor()
  const link=await body.evaluateHandle(root=>{
    root.querySelector('.intro')!.replaceWith('潮水向外退去，礁石上留下弯弯的水线。')
    root.insertAdjacentHTML('beforeend',`<br>
      <a class="link-internal macro-link" data-passage="harbor" tabindex="0" role="link">回到码头</a><br>
      <a class="link-internal macro-link extra" data-passage="other" tabindex="0" role="link">另一项</a><br>`)
    return root.querySelector('a[data-passage="harbor"]')!
  })
  assert.ok(link)
  assert.equal(await css('#passage-content'),8)
  assert.equal(await css('#passage-header'),16)
  assert.equal(await css('#passage-footer'),16)
  await read()
  await font.fill('135')
  await frames()
  assert.ok(Math.abs(await css('#passage-content')-21.6)<.01)
  assert.equal(await css('#passage-header'),16)
  assert.equal(await css('#passage-footer'),16)
  assert.ok(await link.evaluate(a=>a.getBoundingClientRect().height>=44 && getComputedStyle(a).fontSize==='16px'))
  assert.equal(await page.locator('#passage-content a.extra').evaluate(a=>getComputedStyle(a).display),'inline')
  await action('放弃更改').click()
  await close()
  await clear()
  assert.equal(await css('#passage-content'),8)
  assert.ok(await link.evaluate(a=>a===document.querySelector('#passage-content a[data-passage="harbor"]')))
  // The wrapped page may also have two ordered, empty insertion positions.
  const linkSize=()=>link.evaluate(a=>({font:getComputedStyle(a).fontSize,height:a.getBoundingClientRect().height}))
  const regular=await linkSize()
  assert.ok(regular.font==='16px' && regular.height>=44)
  if(compatDir){
    await page.evaluate(()=>{
      const loader=Reflect.get(window,'modUtils')
      const list=loader.getModListName,lookup=loader.getMod
      loader.getModListName=()=>[...list(),'maplebirch']
      loader.getMod=(id:string)=>id==='maplebirch'?{version:'5.6.7'}:lookup(id)
    })
    await page.addScriptTag({path:adapterInput('MapleBirch').source})
  }
  const zone=await link.evaluateHandle(a=>{
    const slot=document.createElement('div')
    slot.id='beforeLinkZone'
    slot.style.display='none'
    a.before(slot)
    return slot
  })
  assert.deepEqual(await linkSize(),regular,'The empty insertion point must not turn the option into prose')
  const positions=await zone.evaluateHandle(slot=>{
    const nodes=['-1','0'].map(value=>{
      const el=document.createElement('div')
      el.dataset.linkZonePosition=value
      el.style.cssText='display: none; vertical-align: top;'
      return el
    })
    slot.after(...nodes)
    return nodes
  })
  assert.deepEqual(await linkSize(),regular,'Thalia 0.5.13.8 must keep the standalone target independent')
  await read()
  const ease=await page.addStyleTag({content:'#passage-content > a[data-passage="harbor"] {transition:all 200ms}'})
  await font.fill('120')
  await slider('按钮大小').fill('130')
  await frames()
  assert.equal((await linkSize()).font,'20.8px')
  await action('放弃更改').click()
  await close()
  assert.deepEqual(await linkSize(),regular)
  await ease.evaluate(n=>n.parentNode!.removeChild(n))
  await positions.evaluate(([first])=>first!.append(document.createElement('button')))
  assert.equal(await link.evaluate(a=>getComputedStyle(a).display),'inline')
  await positions.evaluate(([first,last])=>{first!.replaceChildren();last!.style.display='block'})
  assert.equal(await link.evaluate(a=>getComputedStyle(a).display),'inline')
  await positions.evaluate(([,last])=>{last!.style.display='none';last!.dataset.sfOwner='other'})
  assert.equal(await link.evaluate(a=>getComputedStyle(a).display),'inline')
  await positions.evaluate(([,last])=>{delete last!.dataset.sfOwner;last!.setAttribute('role','button')})
  assert.equal(await link.evaluate(a=>getComputedStyle(a).display),'inline')
  await positions.evaluate(([,last])=>{last!.removeAttribute('role');last!.dataset.linkZonePosition='1'})
  if(compatDir)assert.equal(await link.evaluate(a=>getComputedStyle(a).display),'inline','invalid provider position')
  else assert.deepEqual(await linkSize(),regular,'generic hidden slot metadata is not a control')
  await positions.evaluate(nodes=>nodes.forEach(n=>n.remove()))
  await positions.dispose()
  await zone.evaluate(n=>n.append(document.createElement('button')))
  assert.equal(await link.evaluate(a=>getComputedStyle(a).display),'inline')
  await zone.evaluate(n=>{n.replaceChildren();n.style.display='block'})
  assert.equal(await link.evaluate(a=>getComputedStyle(a).display),'inline')
  await zone.dispose()
  await link.dispose()
  await page.locator('a[href="#next"]').tap()
  assert.equal(await body.count(),0)
  assert.equal(await css('.intro'),8)
  await read()
  await action('字号回到 100%').click()
  assert.equal(await css('.intro'),16)
  await action('放弃更改').click()
  await close()
  assert.equal(await css('.intro'),8)
  // A panel supplied by another author is not an article, even if it
  // contains a paragraph. Do not borrow it for a live preview.
  await current.evaluate(root=>{
    const panel=document.createElement('section')
    panel.id='passage-content'
    panel.style.fontSize='17px'
    const copy=document.createElement('p')
    copy.textContent='独立面板'
    panel.append(copy)
    root.replaceChildren(panel)
    document.dispatchEvent(new Event(':passageend'))
  })
  await grip.click()
  await page.locator('#shortcuts button').filter({hasText:'界面设置'}).click()
  await dialog.locator('.sample').waitFor()
  await font.fill('145')
  await clear()
  assert.equal(await css('.passage > section > p'),17)
  await page.keyboard.press('Escape')
  await close()
  await page.reload()
  await read()
  await font.fill('110')
  await page.evaluate(()=>{
    document.querySelector('#story-caption')!.remove()
    document.dispatchEvent(new Event(':passageend'))
  })
  await close()
  await clear()
  assert.equal((await geometry()).size,16)
  assert.equal(await grip.count(),0)
  assert.equal(JSON.parse((await stored())!).font,50)
  console.log('PASS reading: long paragraph, retry, 75/50 reload, passage leave, wrapped text, foreign panel and teardown')
}
