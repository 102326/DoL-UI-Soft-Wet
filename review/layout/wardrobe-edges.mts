import assert from 'node:assert/strict'
import type {Page} from 'playwright'
import {watchResizeErrors} from './resize-check.mts'

const settle=(page:Page)=>page.evaluate(()=>new Promise<void>(ok=>requestAnimationFrame(()=>requestAnimationFrame(()=>ok()))))

// Scope the check to the player's current part. Scrolling the preview
// itself into view would conceal a portrait stranded above the controls.
export async function checkFittingRow(page:Page,layout:'compact'|'wide',panel:'native'|'cards'|'organize'='native'){
  await page.locator('[data-swn-wardrobe='+layout+']').waitFor()
  await page.locator('#ui-bar.stowed[data-swn-overview] div#img').waitFor()
  // The parked native list has no layout box when the cards are visible.
  // Check the requested pane explicitly so a fallback cannot pass as cards.
  const selector=panel==='cards'?'[data-swn-inventory]':'#wardrobeList'
  await page.locator(selector).waitFor()
  await page.locator('#wardrobeLinks').evaluate(el=>el.scrollIntoView({block:'center',behavior:'instant'}))
  await settle(page)
  const result=await page.evaluate(({wide,selector,bar})=>{
    const box=(selector:string)=>document.querySelector(selector)!.getBoundingClientRect()
    const img=box('#img'), worn=box('#clotheson'), parts=box('#wardrobeLinks'), list=box(selector)
    const zoom=document.querySelector<HTMLElement>('[data-swn-magnify]')!
    const button=zoom.getBoundingClientRect()
    const slot=box('[data-swn-wardrobe] > [data-swn-fitting]')
    const close=(one:DOMRect,two:DOMRect)=>two.top>=one.bottom-1 && two.top-one.bottom<=12
    const projected=wide?{
      beside:img.right<=list.left+1 && img.bottom>list.top && img.top<list.bottom,
      grouped:close(parts,slot) && close(slot,worn),
      choices:close(parts,list) && list.left>=worn.right-1
    }:{
      beside:img.right<=worn.left+1 && img.top<worn.bottom && img.bottom>worn.top,
      grouped:close(slot,parts) && parts.top>=worn.bottom-1,
      choices:list.top>=parts.bottom-1 && list.top>=img.bottom-1
    }
    return {
      ...(bar?projected:{
        beside:img.right<=parts.left+1 && img.top<parts.bottom && img.bottom>parts.top,
        grouped:close(worn,parts),
        choices:wide ? list.left>=parts.right-1 && list.top<parts.bottom && list.bottom>worn.top :
          list.top>=Math.max(img.bottom,parts.bottom)-1
      }),
      expectedLayout:bar===!!document.querySelector('[data-swn-part-bar]'),
      size:[button.width,button.height].map(n=>Math.round(n*10)/10),
      reachable:zoom.contains(document.elementFromPoint(button.x+button.width/2,button.y+button.height/2)),
      overflow:document.documentElement.scrollWidth>innerWidth
    }
  },{wide:layout==='wide',selector,bar:panel!=='native'})
  assert.deepEqual(result,{beside:true,grouped:true,choices:true,expectedLayout:true,size:[44,44],reachable:true,overflow:false})
}

export async function checkWardrobeResize(page:Page){
  const checkResizes=await watchResizeErrors(page)
  const toggle=page.locator('#ui-bar-toggle')
  const mode=async(name:string)=>{
    await page.locator('[data-swn-wardrobe='+name+']').waitFor()
    await settle(page)
  }
  await mode('wide')
  await page.setViewportSize({width:764,height:429})
  await mode('compact')
  await toggle.tap()
  await mode('wide')
  await toggle.tap()
  await mode('compact')
  await page.setViewportSize({width:1280,height:800})
  await mode('wide')
  await checkResizes()
}

// Sample the composited screenshot too. Correct backing pixels alone do not
// mean the new coat was visible through all the clipping ancestors.
export async function visibleCoat(page:Page,marks?:{width:number;height:number}){
  const clip=await page.locator('#img').screenshot()
  return page.evaluate(async ({bytes,marks})=>{
    const img=new Image()
    img.src='data:image/png;base64,'+bytes
    await img.decode()
    const sample=document.createElement('canvas')
    sample.width=img.width
    sample.height=img.height
    const ctx=sample.getContext('2d')!
    ctx.drawImage(img,0,0)
    const pixels=ctx.getImageData(0,0,img.width,img.height).data
    let orange=0,blue=0
    for(let i=0;i<pixels.length;i+=4){
      const r=pixels[i]!,g=pixels[i+1]!,b=pixels[i+2]!
      if(r>135 && r>g+35 && g>b+12)orange++
      if(b>r+40 && g>r+35 && b>105)blue++
    }
    const corners:number[][]=[]
    if(marks){
      const s=Math.min(img.width/marks.width,img.height/marks.height)
      for(let i=0;i<4;i++){
        const x=img.width/2+((i%2)-.5)*.9*s*marks.width
        const y=img.height/2+((i>>1)-.5)*.9*s*marks.height
        corners.push([...ctx.getImageData(x,y,1,1).data.slice(0,3)])
      }
    }
    return {orange,blue,corners}
  },{bytes:clip.toString('base64'),marks})
}

// On Thalia the original actions and outfit picker separate the summary
// from the part links. The short, adjacent desk example cannot catch this.
export async function checkWrappedWardrobe(page:Page){
  const stage=page.locator('#passage-wardrobe')
  const original=await stage.evaluateHandle(root=>{
    const list=root.querySelector('#listoutfits')!
    const zones=['header','content','footer'].map(id=>{
      const n=document.createElement('div')
      n.id='passage-'+id
      return n
    })
    zones[1]!.append(...root.childNodes)
    const parts=zones[1]!.querySelector('#wardrobeLinks')!
    for(const name of ['整理衣物','整理配饰','整理鞋子','整理套装']){
      const action=document.createElement('button')
      action.textContent=name
      parts.before(action,' | ')
    }
    parts.before(list,document.createElement('hr'))
    root.append(...zones)
    return list
  })
  await settle(page)
  const body=stage.locator(':scope > #passage-content')
  assert.equal(await body.evaluate(n=>getComputedStyle(n).display),'grid','Thalia wardrobe uses only its content area')
  assert.equal(await stage.locator('[data-swn-wardrobe-tools]').count(),1)
  assert.ok(await original.evaluate(n=>n.isConnected && n.parentElement?.id==='passage-content'))
  await checkFittingRow(page,'compact')
  await page.setViewportSize({width:1363,height:876})
  await checkFittingRow(page,'wide')
  await page.setViewportSize({width:390,height:700})
  await checkFittingRow(page,'compact')
  const footer=stage.locator(':scope > #passage-footer')
  await footer.evaluate(n=>n.id='other-footer')
  assert.equal(await stage.locator('[data-swn-wardrobe-tools]').count(),0,'unknown wrapper keeps native layout')
  await stage.locator('#other-footer').evaluate(n=>n.id='passage-footer')
  await body.locator('[data-swn-wardrobe-tools]').waitFor()
  await body.locator('#wardrobeLinks').evaluate(n=>n.id='unknown-parts')
  assert.equal(await stage.locator('[data-swn-wardrobe-tools]').count(),0)
  await body.locator('#unknown-parts').evaluate(n=>n.id='wardrobeLinks')
  await body.locator('[data-swn-wardrobe-tools]').waitFor()
  await body.evaluate(n=>n.setAttribute('data-sf-owner','foreign'))
  assert.equal(await stage.locator('[data-swn-wardrobe],[data-swn-wardrobe-tools]').count(),0)
  await body.evaluate(n=>n.removeAttribute('data-sf-owner'))
  await body.locator('[data-swn-wardrobe-tools]').waitFor()
  assert.ok(await original.evaluate(n=>n===document.getElementById('listoutfits')))
  await original.dispose()
}

async function restoredWardrobe(page:Page){
  // Mount while a parent hides the entire passage. No outfit mutation or
  // window resize follows when the loader reveals the existing controls.
  await page.getByRole('button',{name:'切换原版'}).click()
  const root=page.locator('#passages')
  const button=page.locator('[data-swn-wardrobe-tools] button[aria-haspopup]')
  await root.evaluate(n=>{
    n.style.display='none'
    n.querySelector<HTMLButtonElement>('[data-swn-wardrobe-tools] button')!.click()
  })
  await settle(page)
  const mounted=await button.elementHandle()
  assert.ok(mounted && await mounted.evaluate(n=>n.hasAttribute('hidden')))
  await root.evaluate(n=>n.style.removeProperty('display'))
  await settle(page)
  assert.ok(await mounted.evaluate(n=>n.isConnected && n.getClientRects().length>0),'same outfit entry wakes up')
  await mounted.dispose()

  // The native category gets a new dynamic id. The selected class can
  // identify a single fallback, even after the previous action disappears.
  const parts=page.locator('#wardrobeLinks a')
  await parts.first().evaluate((link:HTMLAnchorElement)=>{
    link.removeAttribute('aria-current')
    link.id='dynamic-3'
    link.onclick=e=>{
      e.preventDefault()
      const active=link.cloneNode(true) as HTMLAnchorElement
      active.id='dynamic-14'
      active.removeAttribute('href')
      active.classList.add('selected')
      link.replaceWith(active)
    }
  })
  await parts.first().press('Enter')
  assert.ok(await parts.first().evaluate(n=>n.matches('#dynamic-14.selected:focus')))
  const link=page.locator('#wardrobeList .wardrobeItem a').first()
  await link.focus()
  assert.equal(await parts.first().getAttribute('tabindex'),null)
  // Native keyboard activation may replace the row without a DOM click.
  await link.evaluate((a:HTMLAnchorElement)=>{
    a.onkeydown=e=>{
      if(e.key!=='Enter')return
      e.preventDefault()
      const replacement=a.cloneNode(true) as HTMLAnchorElement
      replacement.id='other-garment'
      a.replaceWith(replacement)
    }
  })
  await link.press('Enter')
  assert.ok(await parts.first().evaluate(n=>n.matches(':focus')))
  await parts.last().evaluate(n=>n.classList.add('selected'))
  await link.evaluate((n:HTMLAnchorElement)=>{n.onclick=e=>{e.preventDefault();n.remove()}})
  await link.press('Enter')
  assert.ok(await page.evaluate(()=>document.activeElement===document.body),'ambiguous categories must not take focus')
}

export async function checkWardrobeEdges(page:Page,shot:(name:string)=>Promise<unknown>){
  const wardrobe=page.locator('#passage-wardrobe')
  const rows=page.locator('#wardrobeList .wardrobeItem a')
  const parts=page.locator('#wardrobeLinks')
  const toggle=page.locator('#ui-bar-toggle')
  const open=page.getByRole('button',{name:'套装详情'})
  const count=()=>page.locator('#log').textContent()
  const released=async()=>{
    assert.equal(await page.locator(':popover-open,[data-swn-sheet],[data-swn-return],#ui-bar[inert],#passage-wardrobe [inert]').count(),0)
  }
  // Enter narrow with 120% persisted. No desktop resize event to prime it.
  await page.reload()
  await wardrobe.waitFor()
  await restoredWardrobe(page)
  await checkWrappedWardrobe(page)
  await page.reload()
  await parts.getByText('外套',{exact:true}).tap()
  const canvases=await page.locator('#img canvas').elementHandles()
  assert.equal(canvases.length,3)
  // The fixed, visible strip shares the portrait's native caption. Scaling
  // the entire sidebar would anchor it beside the picture and clip its end.
  await page.locator('#story-caption').evaluate(n=>{
    const status=document.createElement('div')
    status.id='mobileStats'
    status.style.cssText='position:fixed;inset:50px auto auto 0;width:16px;height:450px;visibility:visible'
    n.append(status)
  })
  async function frame(){
    await settle(page)
    const errors=await page.evaluate(previous=>{
      const img=document.querySelector('#img')!
      const r=img.getBoundingClientRect()
      const s=document.querySelector('div[data-swn-fitting]')!.getBoundingClientRect()
      const layers=img.querySelectorAll('canvas')
      const bar=document.querySelector('#ui-bar-toggle')!.getBoundingClientRect()
      const issues=[]
      const strip=document.getElementById('mobileStats')!
      const status=strip.getBoundingClientRect()
      if(Math.abs(status.left)>1 || Math.abs(status.top-50)>1 || status.bottom>innerHeight+1 ||
        getComputedStyle(strip).pointerEvents==='none')issues.push('fixed strip moved with portrait')
      if(!r.width || !r.height || !img.checkVisibility({visibilityProperty:true}) ||
        r.left<s.left-1 || r.right>s.right+1 || r.top<s.top-1 || r.bottom>s.bottom+1)issues.push('image outside slot')
      if(!img.contains(document.elementFromPoint(r.x+r.width/2,r.y+r.height/2)))issues.push('covered image')
      if(bar.width<44 || bar.height<44)issues.push('small toggle')
      if(layers.length!==previous.length || previous.some((n,i)=>{
        if(!(n instanceof HTMLCanvasElement))return true
        const c=n.getBoundingClientRect()
        return n!==layers[i] || Math.max(Math.abs(c.x-r.x),Math.abs(c.y-r.y),Math.abs(c.width-r.width),Math.abs(c.height-r.height))>1 ||
          getComputedStyle(n).objectFit!=='contain'
      }))issues.push('changed layer, scale or offset')
      if(document.documentElement.scrollWidth>innerWidth)issues.push('overflow')
      return issues
    },canvases)
    assert.deepEqual(errors,[],JSON.stringify(page.viewportSize()))
  }
  await frame()
  const first=await visibleCoat(page)
  await rows.nth(1).tap()
  const second=await visibleCoat(page)
  assert.ok(first.orange>second.orange+100 && second.blue>first.blue+100,'a tap must change the visible coat')
  for(const [width,height] of [[320,480],[755,360],[1280,800],[390,700]] as const){
    await page.setViewportSize({width,height})
    await frame()
    if(width===1280)await shot('wardrobe-folded')
  }
  for(const width of [360,600,200]){
    await page.locator('#portrait-format').tap()
    await page.waitForFunction(w=>document.querySelector<HTMLCanvasElement>('#img[data-drawn] canvas.mainCanvas')?.width===w,width)
    await frame()
  }
  await toggle.tap()
  await page.locator('[data-swn-shade]').waitFor()
  await page.keyboard.press('Escape')
  await page.locator('[data-swn-shade]').waitFor({state:'detached'})
  await frame()
  assert.equal(await count(),'换装 1 次')

  // Extra categories remain native. An identical name is not an identifier.
  const extra=await parts.evaluateHandle(box=>{
    const rows=Array.from({length:12},(_,i)=>{
      const a=document.createElement('a')
      a.href='#extra'
      a.textContent=i===11?'临时部位':'外套'
      a.onclick=e=>{e.preventDefault();a.dataset.taps=String(Number(a.dataset.taps||0)+1)}
      return a
    })
    box.append(...rows)
    return rows
  })
  const last=parts.locator('a').last()
  await last.tap()
  assert.equal(await last.getAttribute('data-taps'),'1')
  assert.equal(await parts.locator('a').count(),14)
  assert.ok(await last.evaluate(a=>a.getBoundingClientRect().height>=44))
  await last.evaluate(a=>{a.textContent='新部位';a.setAttribute('hidden','')})
  assert.ok(await last.isHidden())
  await extra.evaluate(items=>items.forEach(a=>a.remove()))
  await extra.dispose()
  assert.equal(await parts.locator('a').count(),2)
  assert.equal(await count(),'换装 1 次')

  // Redraw a long list, inserting a row before the action and resetting
  // the source's scroll position. Retain the live link, not an ordinal.
  const long=await wardrobe.locator('#wardrobeList').evaluateHandle(list=>{
    const group=document.createElement('div')
    const make=(n:number)=>{
      const row=document.createElement('div')
      row.className='wardrobeItem'
      const link=document.createElement('a')
      link.textContent='临时衣物 '+n
      link.href='#temporary'
      link.onclick=e=>{
        e.preventDefault()
        group.replaceChildren(...Array.from({length:40},(_,i)=>make(i)))
        list.scrollTop=0
        if(n===19)document.querySelector<HTMLButtonElement>('[data-swn-wardrobe-tools] button')!.focus()
      }
      row.append(link)
      return row
    }
    group.append(...Array.from({length:39},(_,i)=>make(i+1)))
    list.append(group)
    return group
  })
  const target=wardrobe.getByText('临时衣物 18',{exact:true})
  await target.evaluate(el=>el.scrollIntoView({block:'center'}))
  const line=await target.evaluate(el=>el.getBoundingClientRect().top)
  await target.tap()
  assert.ok(await target.evaluate((el,top)=>el.matches(':focus') &&
    Math.abs(el.getBoundingClientRect().top-top)<1,line),'lost row or scroll position')
  await wardrobe.getByText('临时衣物 19',{exact:true}).press('Enter')
  assert.ok(await open.evaluate(el=>el.matches(':focus')),'respect explicit source focus')
  await long.evaluate(n=>n.remove())
  await long.dispose()

  // More worn layers must scroll in their own area, not displace the part
  // links. Distinct native controls with identical labels stay distinct.
  const position=await parts.boundingBox()
  const stack=await page.locator('#clotheson').evaluateHandle(worn=>{
    const group=document.createElement('div')
    for(let i=0;i<5;i++){
      const remove=document.createElement('button')
      remove.textContent='取下同名配饰'
      remove.onclick=()=>{remove.remove()}
      group.append(remove)
    }
    worn.append(group)
    return group
  })
  await settle(page)
  assert.deepEqual(await parts.boundingBox(),position,'extra layers must not push down the part links')
  const layers=page.locator('#clotheson button')
  const originals=await layers.elementHandles()
  await layers.nth(2).tap()
  assert.deepEqual(await Promise.all(originals.map(b=>b.evaluate(n=>n.isConnected))),[true,true,false,true,true])
  await stack.evaluate(el=>el.remove())
  await stack.dispose()
  for(const button of originals)await button.dispose()

  // The pointer goes down before the first row is removed. Releasing over
  // the new row must not invoke it, even though it now has the same position.
  const old=await rows.first().elementHandle()
  const rect=await rows.first().boundingBox()
  assert.ok(old && rect)
  await page.mouse.move(rect.x+rect.width/2,rect.y+rect.height/2)
  await page.mouse.down()
  await wardrobe.locator('.withdraw').evaluate(n=>(n as HTMLButtonElement).click())
  await page.mouse.up()
  assert.ok(await old.evaluate(n=>!n.isConnected))
  assert.equal(await rows.first().textContent(),'观潮夹克')
  assert.equal(await count(),'换装 1 次')
  await old.dispose()

  // Neither ambiguous label can identify the new row. Fall back to the
  // selected part, never the first same-name action or an ordinal.
  await rows.nth(1).evaluate(n=>{n.textContent='观潮夹克'})
  await rows.nth(1).press('Enter')
  assert.ok(await parts.locator('a[aria-current]').evaluate(n=>n.matches(':focus')))
  assert.equal(await count(),'换装 2 次')

  await open.tap()
  await page.getByRole('button',{name:'返回衣柜'}).tap()
  await released()
  assert.ok(await open.evaluate(n=>n.matches(':focus')))
  await open.tap()
  await page.locator('#listoutfits:popover-open').waitFor()
  await page.locator('#listoutfits').evaluate(n=>n.setAttribute('hidden',''))
  await released()
  assert.equal(await open.count(),0)
  await page.locator('#listoutfits').evaluate(n=>n.removeAttribute('hidden'))
  // A visible desktop rail must not turn into a second modal on top of
  // the wardrobe when a reader narrows the window with the picker open.
  await page.setViewportSize({width:1280,height:800})
  await settle(page)
  await toggle.tap()
  await settle(page)
  assert.equal(await toggle.getAttribute('aria-expanded'),'true')
  await open.tap()
  const picker=page.locator('#listoutfits select')
  await picker.focus()
  await page.setViewportSize({width:390,height:700})
  await settle(page)
  assert.ok(await picker.evaluate(el=>el.matches(':focus') && !el.closest('[inert]')),'sheet owns input across rotation')
  await page.keyboard.press('Escape')
  await released()
  assert.ok(await open.evaluate(n=>n.matches(':focus') && !n.closest('[inert]')))
  assert.equal(await page.locator('[data-swn-shade]').count(),0)
  await frame()
  await open.tap()
  await page.locator('#listoutfits:popover-open').waitFor()
  await page.evaluate(()=>document.dispatchEvent(new Event(':passageinit')))
  await released()
  assert.equal(await page.locator('[data-swn-fitting],[data-swn-wardrobe],[data-swn-wardrobe-tools]').count(),0)
  await page.evaluate(()=>document.dispatchEvent(new Event(':passageend')))
  await open.waitFor()
  const source=await page.locator('#listoutfits').elementHandle()
  assert.ok(source)
  await open.tap()
  await source.evaluate(n=>n.remove())
  await released()
  assert.equal(await page.locator('[data-swn-wardrobe],[data-swn-fitting]').count(),0)
  await rows.last().tap()
  assert.equal(await count(),'换装 3 次')
  await wardrobe.evaluate((node,original)=>node.append(original),source)
  await open.waitFor()
  await parts.evaluate(n=>n.after(n.cloneNode(false)))
  assert.equal(await page.locator('[data-swn-wardrobe],[data-swn-fitting]').count(),0)
  await parts.last().evaluate(n=>n.remove())
  await open.waitFor()
  // An adapter may relinquish a region by changing its id in place.
  await parts.evaluate(n=>{n.id='ordinary-list'})
  assert.equal(await page.locator('[data-swn-wardrobe],[data-swn-fitting]').count(),0)
  await page.locator('#ordinary-list').evaluate(n=>{n.id='wardrobeLinks'})
  await open.waitFor()
  // An explicit return to original layout lasts for the visit, even when
  // a Mod replaces one of the four regions.
  await page.getByRole('button',{name:'切换原版'}).tap()
  await source.evaluate(n=>n.replaceWith(n.cloneNode(true)))
  assert.equal(await page.locator('[data-swn-wardrobe]').count(),0)
  await page.locator('#listoutfits').evaluate((n,original)=>n.replaceWith(original),source)
  await page.getByRole('button',{name:'分栏布局'}).tap()
  // No popover support: the same picker remains available inline.
  await source.evaluate(n=>{
    document.dispatchEvent(new Event(':passageinit'))
    Object.defineProperty(n,'showPopover',{configurable:true,value:undefined})
    document.dispatchEvent(new Event(':passageend'))
  })
  assert.equal(await open.count(),0)
  await page.locator('#listoutfits select').selectOption({label:'巡夜'})
  assert.equal(await page.locator('#listoutfits output').textContent(),'返航夹克 · 值班背心')
  await source.evaluate(n=>{
    document.dispatchEvent(new Event(':passageinit'))
    Reflect.deleteProperty(n,'showPopover')
    // Browser without anchor positioning. No phantom fitting slot, and the
    // original character can still be opened via the rail.
    const supports=CSS.supports
    try{
      CSS.supports=()=>false
      document.dispatchEvent(new Event(':passageend'))
    }finally{CSS.supports=supports}
  })
  await settle(page)
  assert.equal(await page.locator('[data-swn-fitting]').count(),0)
  await toggle.tap()
  await page.locator('[data-swn-shade]').waitFor()
  assert.ok(await page.locator('#img').isVisible())
  await page.keyboard.press('Escape')
  await page.locator('[data-swn-shade]').waitFor({state:'detached'})
  await page.evaluate(()=>{
    document.dispatchEvent(new Event(':passageinit'))
    document.dispatchEvent(new Event(':passageend'))
  })
  await frame()
  await page.locator('#mobileStats').evaluate(n=>n.remove())
  await source.dispose()
  await open.tap()
  await page.locator('#listoutfits:popover-open').waitFor()
  await page.locator('#passage-wardrobe').evaluate(n=>n.remove())
  await released()
  assert.equal(await page.locator('#ui-bar[data-swn-fitting]').count(),0,'no stale portrait after a bare removal')
  for(const layer of canvases)await layer.dispose()
}
