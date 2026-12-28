import assert from 'node:assert/strict'
import type {Locator,Page} from 'playwright'
import {settle} from './desk-settings.mts'

// A locator action would bring an offscreen entry into view and hide a
// failed return. Test the current position before sending the next input.
async function point(el:Locator){
  const sample=await el.evaluate(n=>{
    const r=n.getBoundingClientRect(),x=r.x+r.width/2,y=r.y+r.height/2
    const hit=document.elementFromPoint(x,y)
    return {x,y,top:r.top,bottom:r.bottom,hit:n.contains(hit),target:hit?.id||hit?.tagName}
  })
  assert.ok(sample.hit,JSON.stringify(sample))
  return sample
}

export async function checkDepartmentNavigation(page:Page,root:Locator){
  const list=page.locator('#clothes-list[data-swn-shop=browse]')
  const back=list.locator(':scope > .button-back-to-shop')
  const rail=page.locator('#ui-bar')
  const numbered=/^\s*\((?:(?:Shift|Ctrl|Alt) \+ )?\d\)\s+/
  async function shortcut(link:Locator){
    // The back link may already have focus while its shortcut is still
    // absent. Wait for the game to publish a digit, then check the hit
    // point again without scrolling or supplying a default shortcut.
    const plain=/^\s*\((\d)\)\s+/
    await link.filter({hasText:plain}).waitFor()
    await point(link)
    const number=plain.exec(await link.innerText())?.[1]
    assert.ok(number,'expected a visible digit on the native shop link')
    await page.keyboard.press(number)
  }
  for(const [width,height,via] of [
    [390,700,'tap'],[320,480,'keyboard'],[390,700,'number'],[390,700,'last'],[320,480,'last']
  ] as const){
    const entry=root.locator(':scope > a').filter({hasText:via==='last'?/查看鞋类$/:/查看头饰$/})
    const tap=via==='tap' || via==='last'
    await page.setViewportSize({width,height})
    await settle(page)
    if(!await rail.evaluate(n=>n.classList.contains('stowed')))await page.locator('#ui-bar-toggle').tap()
    await page.locator('#ui-bar.stowed[data-swn-overview=sheet]').waitFor()
    await entry.filter({hasText:numbered}).waitFor()
    await entry.evaluate(a=>a.scrollIntoView({block:'center',behavior:'instant'}))
    await settle(page)
    const initial=await point(entry)
    assert.ok(await page.evaluate(()=>scrollY>300))
    if(tap)await page.touchscreen.tap(initial.x,initial.y)
    else if(via==='number')await shortcut(entry)
    else await entry.press('Enter')
    await list.waitFor()
    await settle(page)
    const start=await point(back)
    assert.ok(start.top>=0 && await back.locator('a').evaluate(n=>document.activeElement===n))
    await point(list.locator('.searchBar input'))
    const first=await point(list.locator('.clothing-shop-page:not(.hidden) > .clothing-item').first())
    const bottom=await rail.evaluate(n=>n.getBoundingClientRect().top)
    assert.ok(first.bottom<=bottom+1,JSON.stringify({first,bottom}))
    if(tap)await page.touchscreen.tap(start.x,start.y)
    else if(via==='number')await shortcut(back)
    else await page.keyboard.press('Enter')
    await list.waitFor({state:'detached'})
    // The native menu is shorter until the game inserts its shortcuts.
    await entry.filter({hasText:numbered}).waitFor()
    await settle(page)
    const restored=await point(entry)
    assert.ok(Math.abs(initial.y-restored.y)<2 && await entry.evaluate(n=>n===document.activeElement),
      JSON.stringify({initial,restored}))
  }
}

// The desk normally starts inside the department. Put its live list behind
// a neutral menu so a repaint, a renamed link or another focus owner can
// be distinguished from a genuine round trip.
export async function checkDepartmentGuards(page:Page,url:string){
  await page.setViewportSize({width:390,height:700})
  const delayed=['late','wrap','scroll','blur','refocus','height','staged']
  for(const change of ['renumber','cancel','different','reorder','owner','hidden',...delayed]){
    const late=delayed.includes(change)
    await page.goto(url+'?shop')
    const list=page.locator('#clothes-list[data-swn-shop=browse]')
    await list.waitFor()
    const show=await list.evaluateHandle((list,{change,late})=>{
      const root=list.parentElement!
      const back=list.querySelector<HTMLAnchorElement>('.button-back-to-shop a')!
      const show=()=>root.replaceChildren(list)
      const menu=(returning:boolean)=>{
        const space=document.createElement('div'),tail=document.createElement('div')
        space.style.height='680px'
        tail.style.height=late && change!=='wrap'?(returning?'110px':'150px'):'440px'
        const item=(id:string,name:string)=>{
          const a=document.createElement('a')
          a.id=id
          a.className='link-internal macro-link'
          a.setAttribute('role','link')
          a.tabIndex=0
          a.textContent=name
          return a
        }
        const title=change==='different'?'(4) 看雨衣':late && change!=='height'?'找外套':'(Shift + 4) 找外套'
        const link=item('coat-link',returning?title:'(3) 找外套')
        const other=item('other-link','找围巾')
        if(change!=='cancel')link.onclick=show
        if(returning && change==='hidden')link.hidden=true
        const items=returning && change==='reorder'?[link,other]:[other,link]
        root.replaceChildren(space,...items,tail)
        if(returning && change==='owner')other.focus({preventScroll:true})
      }
      back.onclick=()=>menu(true)
      menu(false)
      return show
    },{change,late})
    const entry=page.locator('#coat-link')
    if(late && change!=='wrap')await page.evaluate(()=>window.scrollTo({top:document.documentElement.scrollHeight,behavior:'instant'}))
    else await entry.evaluate(a=>a.scrollIntoView({block:'center',behavior:'instant'}))
    await settle(page)
    const initial=await point(entry)
    await page.touchscreen.tap(initial.x,initial.y)
    await settle(page)
    if(change==='cancel'){
      await show.evaluate(fn=>fn())
      await settle(page)
      assert.ok(await page.evaluate(()=>scrollY>300 && document.activeElement===document.body))
    }else{
      const back=list.locator('.button-back-to-shop a')
      assert.ok(await back.evaluate(a=>a===document.activeElement))
      await point(list.locator('.button-back-to-shop'))
      await page.keyboard.press('Enter')
      await list.waitFor({state:'detached'})
      await settle(page)
      const active=await page.evaluate(()=>document.activeElement?.id)
      if(change==='renumber'){
        assert.equal(active,'coat-link')
        assert.ok(Math.abs((await point(entry)).y-initial.y)<2)
      }else if(late){
        assert.equal(active,'coat-link')
        const offset=(await point(entry)).y-initial.y
        assert.ok(change==='wrap'?Math.abs(offset)<2:offset>30)
        if(change==='staged'){
          // Numbering and the final menu height can arrive in separate frames.
          await entry.evaluate(link=>{link.textContent='(Shift + 4) 找外套'})
          await settle(page)
        }
        const before=await entry.evaluate((link,change)=>{
          if(change==='scroll')window.scrollBy({top:-80,behavior:'instant'})
          if(change==='blur' || change==='refocus')document.getElementById('other-link')!.focus({preventScroll:true})
          if(change==='refocus')(link as HTMLElement).focus({preventScroll:true})
          const y=scrollY
          const root=link.parentElement!
          if(change==='wrap')(root.firstElementChild as HTMLElement).style.height='712px'
          else (root.lastElementChild as HTMLElement).style.height='150px'
          if(change!=='height' && change!=='staged')link.textContent='(Shift + 4) 找外套'
          return y
        },change)
        await settle(page)
        if(['scroll','blur','refocus'].includes(change))assert.equal(await page.evaluate(()=>scrollY),before,change)
        else assert.ok(Math.abs((await point(entry)).y-initial.y)<2,change)
        assert.equal(await page.evaluate(()=>document.activeElement?.id),change==='blur'?'other-link':'coat-link')
      }else{
        assert.equal(active,change==='owner'?'other-link':'',change)
        assert.ok(await page.evaluate(()=>scrollY<60),change)
      }
    }
    await show.dispose()
  }
  console.log('PASS shop navigation: renumber, cancellation, changed link, reorder, other focus owner, hidden link, late numbering, line wrap, manual scroll, blur, refocus and delayed height')
}
