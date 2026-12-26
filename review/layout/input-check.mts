import assert from 'node:assert/strict'
import type {Locator,Page} from 'playwright'
import {settle} from './desk-settings.mts'
import {checkFilterViewport,checkShortResults} from './filter-viewport.mts'
import {checkDepartmentGuards} from './shop-navigation.mts'

const stress=process.argv.includes('--input-stress')

// During a fling Chrome can consume the next tap to stop scrolling.
// Observe the actual scroller before dragging and wait for it to settle.
async function swipe(area:Locator,steps:number[],direction:'up'|'left'|'right',drag?:{x:number,y:number}){
  const page=area.page()
  const box=await area.boundingBox()
  assert.ok(box && (direction==='up' || box.width>Math.max(...steps)+28))
  const from=drag??{x:box.x+box.width/2,y:box.y+box.height*.82}
  const point=(d:number)=>direction==='up'?{x:from.x,y:from.y-d}:
    {x:box.x+(direction==='left'?box.width-14-d:14+d),y:box.y+box.height/2}
  // Fast bursts can produce partial movement or a fling in a WebView.
  // Keep the tab drag and the manager list drag at a controlled pace.
  const controlled=!!drag || direction!=='up'
  if(direction!=='up'){
    const start=await area.evaluate((el,{x,y})=>{
      const hit=document.elementFromPoint(x,y)
      return {x,y,inside:el.contains(hit),top:hit?.tagName,id:hit?.id,classes:hit?.className,
        rail:!!hit?.closest('#ui-bar'),left:el.scrollLeft,max:el.scrollWidth-el.clientWidth}
    },point(0))
    assert.ok(start.inside,'Covered tab drag · '+JSON.stringify(start))
    assert.ok((direction==='right'?start.left:start.max-start.left)>100,
      'No room to swipe '+direction+' · '+JSON.stringify(start))
  }
  const scroll=await area.evaluateHandle(n=>{
    const state={ended:false}
    n.addEventListener('scrollend',()=>{state.ended=true},{once:true})
    return state
  })
  const cdp=await page.context().newCDPSession(page)
  try{
    await cdp.send('Input.dispatchTouchEvent',{type:'touchStart',touchPoints:[point(0)]})
    for(const distance of steps){
      if(controlled)await page.waitForTimeout(32)
      await cdp.send('Input.dispatchTouchEvent',{type:'touchMove',touchPoints:[point(distance)]})
    }
    if(controlled)await page.waitForTimeout(120)
    await cdp.send('Input.dispatchTouchEvent',{type:'touchEnd',touchPoints:[]})
    await page.waitForFunction(state=>state.ended,scroll)
  }finally{await cdp.detach();await scroll.dispose()}
}

export async function swipeUp(area:Locator,steps:number[]){
  await swipe(area,steps,'up')
  assert.ok(await area.evaluate(n=>n.scrollTop>0))
}

export async function dragUp(area:Locator,from:{x:number,y:number}){
  await swipe(area,[12,28,51,82,119,152,180,195,201,204],'up',from)
}

export async function swipeTabs(area:Locator,direction:'left'|'right'){
  const before=await area.evaluate(n=>n.scrollLeft)
  await swipe(area,[12,28,51,82,119,152,180,195,201,204],direction)
  const delta=await area.evaluate(n=>n.scrollLeft)-before
  assert.ok((direction==='left'?delta:-delta)>100,
    'Expected the tab strip to scroll '+direction+' from '+before+', moved '+delta)
}

export async function checkDismissal(page:Page,url:string){
  const grip=page.locator('.grip')
  const dialog=page.getByRole('dialog',{name:'界面设置'})
  const bar=page.locator('#ui-bar-toggle')
  await page.setViewportSize({width:390,height:700})
  const repeats=stress?10:1
  for(let i=0;i<2*repeats;i++){
    if(i%repeats===0)await page.emulateMedia({reducedMotion:i===0?'no-preference':'reduce'})
    await page.goto(url+'?rail')
    await grip.tap()
    await page.locator('#shortcuts button').filter({hasText:'界面设置'}).tap()
    await dialog.evaluate(async d=>{await Promise.allSettled(d.getAnimations({subtree:true}).map(a=>a.finished))})
    const close=await dialog.locator('.close').boundingBox()
    const next=await bar.boundingBox()
    assert.ok(close && next)
    await dialog.evaluate(d=>{
      const trace={closed:false,focused:false,nextDown:false,toggles:0}
      Reflect.set(window,'tapTrace',trace)
      const button=document.querySelector('#ui-bar-toggle')!
      button.addEventListener('pointerdown',e=>{trace.nextDown=e.isTrusted})
      button.addEventListener('click',()=>trace.toggles++)
      document.addEventListener('click',()=>{
        trace.closed=!d.matches('[open],:modal')
        trace.focused=!!document.activeElement?.shadowRoot?.activeElement?.matches('.grip')
      },{once:true})
    })
    // No locator retry or hidden-state wait between two independent presses.
    await page.touchscreen.tap(close.x+close.width/2,close.y+close.height/2)
    await page.touchscreen.tap(next.x+next.width/2,next.y+next.height/2)
    await settle(page)
    assert.deepEqual(await page.evaluate(()=>Reflect.get(window,'tapTrace')),
      {closed:true,focused:true,nextDown:true,toggles:1},'dismissal must release the modal in its own click and never replay a press')
    assert.equal(await page.locator('[data-swn-shade]').count(),1)
    assert.equal(await page.locator('dialog[open],[data-swn-trial]').count(),0)
  }
  await page.emulateMedia({reducedMotion:'no-preference'})
  // Reopen in the same task while the native close event is still queued.
  // The new modal must keep focus, while the old entrance is stopped.
  const modal=page.locator('dialog[aria-labelledby=heading]')
  const state=await modal.evaluate(d=>{
    const trigger=document.querySelector<HTMLButtonElement>('#sw-next-settings')!
    trigger.click()
    const first=d.querySelector<HTMLElement>('.sheet')!
    const track=first.getAnimations()[0]
    first.querySelector<HTMLButtonElement>('.close')!.click()
    const released=!d.matches(':modal') && !first.isConnected && trigger===document.activeElement
    trigger.click()
    return {released,cancelled:track?.playState==='idle',reopened:d.matches(':modal') && !d.contains(first)}
  })
  assert.deepEqual(state,{released:true,cancelled:true,reopened:true})
  await settle(page)
  assert.ok(await dialog.locator('.close').evaluate(n=>n.matches(':focus')))
  await page.keyboard.press('Escape')
  assert.equal(await page.locator('dialog[open]').count(),0)
  assert.ok(await page.locator('#sw-next-settings').evaluate(n=>n===document.activeElement))
}

async function fontSize(page:Page,font:number,controls?:number){
  await page.locator('.grip').tap()
  await page.locator('#shortcuts button').filter({hasText:'界面设置'}).tap()
  const dialog=page.getByRole('dialog',{name:'界面设置'})
  await dialog.getByRole('slider',{name:'正文字号'}).fill(String(font))
  if(controls)await dialog.getByRole('slider',{name:'按钮大小'}).fill(String(controls))
  const save=dialog.getByRole('button',{name:'保存',exact:true})
  if(await save.isEnabled())await save.click()
  else await page.keyboard.press('Escape')
  await dialog.waitFor({state:'hidden'})
  await settle(page)
}

export async function checkShopTaps(page:Page,url:string){
  const sheet=page.locator('[data-swn-sheet]')
  for(const [width,height,font,x,y,name] of [
    [390,700,100,356,463,'航标夹克'],[390,700,120,356,468,'航标夹克'],
    [320,480,100,290,319,'巡夜夹克'],[320,480,120,290,326,'巡夜夹克']
  ] as const){
    await page.setViewportSize({width,height})
    await page.goto(url+'?shop')
    await fontSize(page,font)
    // Previously the transparent part of the handle intercepted these points.
    // A smaller card or a synthetic click on its label would mask that failure.
    const row=page.locator('.clothing-item.div-link').filter({hasText:name})
    assert.ok(await row.evaluate((n,[x,y])=>{
      const r=n.getBoundingClientRect()
      return x>=r.left && x<r.right && y>=r.top && y<r.bottom
    },[x,y] as const))
    await page.touchscreen.tap(x,y)
    await settle(page)
    assert.equal(await page.locator('#log').textContent(),'选看 1　试穿 0',width+'px / '+font+'%')
    assert.equal(await sheet.locator('h2').textContent(),name)
    assert.ok(await page.locator('#shortcuts').isHidden())
    await sheet.locator('[data-swn-return]').tap()
    await sheet.waitFor({state:'detached'})
    assert.ok(await row.locator('a').evaluate(a=>a===document.activeElement))
  }
  if(stress)console.log('PASS input: 10 immediate next taps per motion preference and four original item points')
  // Include a longer label and a numbered clear button. At reduced height
  // the bottom sheet gives way to a side rail with a native left transition.
  for(const [font,controls,label] of [[120,100,'(2) 清空'],[150,140,'(Shift + 8) 清空']] as const){
    await page.setViewportSize({width:390,height:700})
    await page.goto(url+'?shop')
    await fontSize(page,font,controls)
    const search=page.locator('.searchBar input')
    await search.fill('夹克')
    await search.evaluate((input,label)=>{
      input.parentElement!.firstChild!.nodeValue='搜衣物'
      input.closest('.searchGroup')!.querySelector('button')!.textContent=label
    },label)
    await page.addStyleTag({content:'#ui-bar {transition:left .2s}'})
    await checkFilterResize(page,search)
    if(font===120)await checkFilterViewport(page,search)
    await page.locator('.searchGroup > button').tap()
    assert.equal(await search.inputValue(),'')
    if(font===120)await checkShortResults(page,search)
  }
  console.log('PASS shop keyboard: overlay, visual viewport, zoom, selection, zero and one result, direct tap and release')
  console.log('PASS shop filter: short viewport, selection, numbered clear button and 140% controls')
  await checkDenseShop(page,url)
  await checkDepartmentGuards(page,url)
}

export function filterWidth(search:Locator){
  return search.evaluate(n=>{
    const r=n.getBoundingClientRect(),css=getComputedStyle(n)
    // This Chrome already excludes text input padding from clientWidth.
    // Use the visible box and keep the previous 48 + 2 × 12 px threshold.
    const width=r.width-parseFloat(css.paddingLeft)-parseFloat(css.paddingRight)-
      parseFloat(css.borderLeftWidth)-parseFloat(css.borderRightWidth)
    const hit=document.elementFromPoint(r.x+r.width/2,r.y+r.height/2)
    if(!(width>72) || hit!==n)throw Error('Unusable search field '+JSON.stringify({
      width,x:r.x,y:r.y,hit:hit?.id||hit?.localName,viewport:[innerWidth,innerHeight]
    }))
    return Math.round(width)
  })
}

export async function checkFilterResize(page:Page,search:Locator){
  await search.tap()
  const field=await search.elementHandle()
  const text=await search.inputValue()
  await search.evaluate(n=>{if(n instanceof HTMLInputElement)n.setSelectionRange(1,n.value.length)})
  try{
    for(const [width,height] of [[390,348],[390,700],[320,480],[320,250],[320,480]] as const){
      await page.setViewportSize({width,height})
      await settle(page)
      await filterWidth(search)
      assert.ok(await search.evaluate((n,old)=>n===old && n instanceof HTMLInputElement &&
        n===document.activeElement && n.selectionStart===1 && n.selectionEnd===n.value.length,field))
      assert.equal(await search.inputValue(),text)
      assert.ok(await page.locator('.searchGroup > button').evaluate(n=>{
        const r=n.getBoundingClientRect()
        return r.height>=44 && r.width>=44 && r.right<=innerWidth+1 && n.scrollWidth<=n.clientWidth+1 &&
          n.contains(document.elementFromPoint(r.x+r.width/2,r.y+r.height/2))
      }),'clear button reachable while editing')
    }
  }finally{await field?.dispose()}
}

async function checkDenseShop(page:Page,url:string){
  const grip=page.locator('.grip')
  const items=page.locator('.clothing-item.div-link')
  await page.goto(url+'?shop')
  await grip.waitFor()
  // Two 21em tracks just fit. Reserving the edge on the grid instead of
  // the rows would switch to a single column when the header scrolls away.
  await page.setViewportSize({width:728,height:390})
  await fontSize(page,100,100)
  const columns=()=>items.evaluateAll(rows=>{
    const first=rows[0]!.getBoundingClientRect().top
    return rows.filter(n=>n.getBoundingClientRect().top===first).length
  })
  assert.equal(await columns(),2)
  await page.evaluate(()=>scrollTo(0,290))
  await settle(page)
  assert.equal(await columns(),2)
  if(stress){
    let samples=0
    const extra=[
      [360,640],[375,667],[430,780],[500,700],[568,320],[640,360],[728,390],
      [740,390],[760,360],[768,390],[844,390],[1024,768],[1150,824]
    ] as const
    for(const font of [120,50,150,100]){
      await page.setViewportSize({width:390,height:700})
      await page.goto(url+'?shop')
      await fontSize(page,font)
      samples+=await scanEdges(page,extra)
    }
    console.log('PASS shop stress: 16 viewports, 4 reading sizes, both sides, item point checks',samples)
  }else await scanEdges(page,[])
  await checkDenseSelection(page)
}

async function scanEdges(page:Page,extra:readonly (readonly [number,number])[]){
  const grip=page.locator('.grip')
  let probes=0
  for(const [width,height] of [...extra,[390,700],[700,390],[320,480]] as const){
    await page.setViewportSize({width,height})
    if(stress)await page.reload()
    await grip.waitFor()
    await settle(page)
    const original=await page.locator('#passages').boundingBox()
    for(const side of ['Left','Right']){
      await grip.press('Arrow'+side)
      const sample=await grip.evaluate(async (g,{side,stress})=>{
        const blocked:string[]=[]
        const grid=document.querySelector('.clothing-shop-page')!
        const columns=getComputedStyle(grid).gridTemplateColumns.split(' ').length
        const height=grid.clientHeight
        let hits=0
        const stops=stress?[0,68,99,159,260,341,500,770,1700,300]:[0,90,160,300,500,900,300]
        for(const top of stops){
          scrollTo({top,behavior:'instant'})
          await new Promise<void>(done=>requestAnimationFrame(()=>requestAnimationFrame(()=>done())))
          const b=g.getBoundingClientRect()
          const host=(g.getRootNode() as ShadowRoot).host
          const box=host.getBoundingClientRect()
          if(b.width<44 || b.height<84 || b.top<0 || b.bottom>innerHeight ||
            Math.abs(side==='Left'?b.left-box.left:b.right-box.right)>1 ||
            document.elementFromPoint(b.x+22,b.y+42)!==host)blocked.push('grip at '+top)
          if(getComputedStyle(grid).gridTemplateColumns.split(' ').length!==columns ||
            grid.clientHeight!==height || document.documentElement.scrollWidth>innerWidth+1)blocked.push('reflow at '+top)
          const bottom=document.querySelector('#ui-bar[data-swn-overview=sheet].stowed')?.getBoundingClientRect().top ?? innerHeight
          if(b.bottom>bottom)blocked.push('rail at '+top)
          for(const row of document.querySelectorAll('.clothing-item.div-link')){
            const r=row.getBoundingClientRect()
            if(r.bottom<=0 || r.top>=innerHeight)continue
            if(b.left<r.right && b.right>r.left && b.top<r.bottom && b.bottom>r.top)
              blocked.push('overlap at '+top)
            const y=r.top+r.height/2
            if(y<0 || y>=bottom)continue
            for(const x of [r.left+6,r.left+r.width/2,r.right-6]){
              if(!row.contains(document.elementFromPoint(x,y)))blocked.push('item at '+top)
              hits++
            }
          }
        }
        return {blocked,hits}
      },{side,stress})
      assert.ok(sample.hits>0)
      assert.deepEqual(sample.blocked,[],width+'px '+side+' grip')
      probes+=sample.hits
      assert.equal((await page.locator('#passages').boundingBox())?.width,original?.width)
    }
  }
  return probes
}

async function checkDenseSelection(page:Page){
  const grip=page.locator('.grip')
  const items=page.locator('.clothing-item.div-link')
  // A full column, without a gap above or below the handle.
  const item=items.nth(5)
  const rect=await item.boundingBox()
  assert.ok(rect)
  // A fading copy may still have the same ids and even the same copied
  // attributes. Only the live adapter owns the current column.
  const boundary=await grip.evaluate(async g=>{
    const live=document.querySelector<HTMLElement>('#passage-clothing-shop')!
    const list=live.querySelector<HTMLElement>('#shop-list-pages')!
    const row=list.querySelector('.clothing-item')!
    const old=live.cloneNode(true) as HTMLElement
    old.classList.add('passage-out')
    old.hidden=true
    const refresh=async()=>{
      window.dispatchEvent(new Event('resize'))
      await new Promise<void>(ok=>requestAnimationFrame(()=>requestAnimationFrame(()=>ok())))
    }
    live.before(old)
    await refresh()
    const clear=row.getBoundingClientRect().right<=g.getBoundingClientRect().left
    old.remove()
    await refresh()
    document.dispatchEvent(new Event(':passageinit'))
    const released=![...list.style].some(k=>/^--swn-(pad|grip)-/.test(k))
    const extra=document.createElement('section')
    extra.className='passage'
    live.after(extra)
    document.dispatchEvent(new Event(':passageend'))
    const unclaimed=!live.querySelector('[data-swn-shop]')
    extra.remove()
    document.dispatchEvent(new Event(':passageend'))
    return {clear,released,unclaimed}
  })
  assert.deepEqual(boundary,{clear:true,released:true,unclaimed:true})
  await settle(page)
  await page.touchscreen.tap(rect.x+rect.width-6,rect.y+rect.height/2)
  await page.locator('[data-swn-return]').tap()
  await settle(page)
  assert.equal(await page.locator('#log').textContent(),'选看 1　试穿 0')
  assert.ok(await item.locator('a').evaluate(a=>a===document.activeElement))
  // A redraw replaces even same-size lists. Longer labels must not wrap
  // differently as the header scrolls away and the handle moves alongside.
  const search=page.locator('.searchBar input')
  await search.fill('夹克')
  await search.fill('')
  await items.locator('a').evaluateAll(links=>links.forEach((a,i)=>a.textContent='中性样品'+'长'.repeat(6+i)+'测试'))
  const heights=async(top:number)=>{
    await page.evaluate(y=>scrollTo(0,y),top)
    await settle(page)
    return items.evaluateAll(rows=>rows.map(n=>n.getBoundingClientRect().height))
  }
  const atTop=await heights(0)
  assert.equal(atTop.length,12)
  assert.deepEqual(await heights(300),atTop,'scrolling should not rewrap long names')
  assert.ok(await item.evaluate((n,x)=>n.getBoundingClientRect().right<=x,(await grip.boundingBox())!.x))
  await grip.tap()
  await page.getByRole('button',{name:'隐藏工具柄',exact:true}).tap()
  await grip.waitFor({state:'hidden'})
  await settle(page)
  assert.equal((await item.boundingBox())?.width,(await page.locator('#shop-list-pages').boundingBox())?.width)
}
