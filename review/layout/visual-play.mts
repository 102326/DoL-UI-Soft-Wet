import assert from 'node:assert/strict'
import type {Locator,Page} from 'playwright'
import {enterStore} from './native-clothes.mts'
import {swipeTabs} from './input-check.mts'
import {action,checkTabMark,contrast,field,one,paint} from './visual-style.mts'
import {inspectSheet,rail,themes} from './visual-title.mts'
import {watchResizeErrors} from './resize-check.mts'
import {once} from './save-cycle.mts'

type Report=(message:string)=>void
type Colors={normal:string;selected:string;ink:string;well:string}
const size=18.4
const tap=(l:Locator)=>l.tap()
const settle=(p:Page)=>p.waitForTimeout(430)
async function resize(p:Page,width:1280|320){
  await p.setViewportSize({width,height:width===1280?800:700})
  await settle(p)
}
async function fits(p:Page){
  assert.ok(await p.evaluate(()=>document.documentElement.scrollWidth<=innerWidth+1),'Unexpected page scroll')
}
async function controls(nodes:Locator,colors:Colors){
  const items=await paint(nodes)
  assert.ok(items.length,String(nodes))
  for(const s of items){
    action(s,size)
    assert.equal(s.fill,colors.normal)
  }
}
async function toggles(nodes:Locator,colors:Colors){
  const items=await paint(nodes)
  assert.ok(items.length,String(nodes))
  for(const s of items){
    assert.equal(s.accent,colors.ink)
    assert.ok(s.width>=18&&s.height>=18&&s.label>=44,JSON.stringify(s))
  }
}

// A tap-sized contact on the gap can be routed to a nearby clickable
// grip even when elementFromPoint() reports the strip. Move a real gap
// under the same starting point as swipeTabs and check the drag itself.
async function swipeGap(strip:Locator){
  const inGap=await strip.evaluate(async el=>{
    const b=el.getBoundingClientRect(),x=b.right-14,y=b.top+b.height/2
    for(const tab of el.querySelectorAll('.category-tab + .category-tab')){
      const end=tab.previousElementSibling!.getBoundingClientRect().right
      const start=tab.getBoundingClientRect().left
      const left=el.scrollLeft+(end+start)/2-x
      if(start-end<2||left<44||left+205>el.scrollWidth-el.clientWidth)continue
      el.scrollTo({left,behavior:'instant'})
      await new Promise<void>(resolve=>requestAnimationFrame(()=>requestAnimationFrame(()=>resolve())))
      const hit=document.elementFromPoint(x,y)
      return !!hit && el.contains(hit) && hit.matches('.category-group')
    }
    return false
  })
  assert.ok(inGap,'Start the swipe between two native category buttons')
  const p=strip.page(),grip=p.locator('[data-sw-next-tools] button.grip')
  const handle=await grip.boundingBox(),tabs=await strip.boundingBox()
  assert.ok(handle&&tabs)
  await swipeTabs(strip,'left')
  assert.equal((await grip.boundingBox())?.x,handle.x,'Dragging the tab gap moved the grip')
  const gap=Math.max(handle.x-tabs.x-tabs.width,tabs.x-handle.x-handle.width,
    handle.y-tabs.y-tabs.height,tabs.y-handle.y-handle.height)
  assert.ok(gap>=11.9,JSON.stringify({handle,tabs,gap}))
}

async function shop(p:Page,c:Colors,narrow:boolean){
  const list=p.locator('#clothes-list[data-swn-shop=browse]')
  const strip=list.locator('#shopCategories')
  const nav=await one(strip)
  const active=await one(strip.locator('.category-tab.active'))
  const icon=strip.locator('.category-tab.active > img.icon')
  assert.equal(await icon.evaluate(n=>getComputedStyle(n).filter),'none')
  const products=list.locator('#shop-list-pages .clothing-item.div-link:visible > .clothing-body')
  const titles=await paint(products.locator('.clothing-name > a.link-internal.macro-link[role=link]'))
  assert.ok(titles.length && titles.every(s=>s.color===c.ink),'product links follow the active theme')
  if(!narrow){
    const tags=products.locator('.clothing-price:has(> span.true:only-child)')
    assert.ok(await tags.count()>0)
    assert.ok(await tags.evaluateAll(all=>all.every(el=>{
      const r=el.getBoundingClientRect(),row=el.closest('.clothing-item')!.getBoundingClientRect()
      return getComputedStyle(el).transform==='none' && r.right<=row.right+1 && r.top>=row.top-1
    })))
  }
  await checkTabMark(strip.locator('.category-tab.active'),'::before')
  assert.equal(active.color,c.ink)
  assert.equal(active.fill,c.selected)
  assert.match(active.shadow,/inset/)
  assert.ok(active.x>=nav.x-1&&active.x+active.width<=nav.x+nav.width+1)
  const tabs=await paint(strip.locator('.category-tab'))
  assert.equal(tabs.length,14)
  for(const [i,t] of tabs.entries()){
    assert.ok(t.width>=44&&t.height>=44&&Math.abs(t.y-active.y)<1)
    if(i)assert.ok(t.x>=tabs[i-1]!.x+tabs[i-1]!.width+2)
    assert.equal(t.fill,t.x===active.x?c.selected:c.normal)
  }
  const tools=list.locator(':scope > :is(.filters-button,.clothingshop-options-button,.shop-legend-button)')
  const icons=await paint(tools)
  assert.equal(icons.length,3)
  for(const t of icons){
    assert.equal(t.fill,c.normal)
    assert.ok(t.width>=44&&t.height>=44)
  }
  const options=list.locator('.optionsBar')
  for(const el of ['#textbox--shopnamefiltertextbox','#listbox-shopitemsperpage'])field(await one(options.locator(el)),c.well)
  await controls(options.locator('.searchGroup button'),c)
  field(await one(options.locator('[data-swn-shop-tools] select')),c.well)
  await controls(options.locator('[data-swn-shop-tools] button'),c)
  const pages=list.locator('#shop-pagination')
  const enabled=await one(pages.locator('.btn-pagination.next'))
  const off=await one(pages.locator('.btn-pagination.prev.disabled'))
  action(enabled,size)
  assert.equal(enabled.fill,c.normal)
  assert.ok(off.height>=44&&off.opacity<enabled.opacity)
  await fits(p)
  if(!narrow){
    const dots=await paint(pages.locator('.shop-pages > .page'))
    assert.ok(dots.length>1&&dots.every(t=>t.height>=44&&t.width>=44&&Math.abs(t.y-dots[0]!.y)<1))
    // A pointer can rest on a different tab while the selected icon is
    // still visible. The native hover filter darkens just that other icon.
    const other=strip.locator('.category-tab:not(.active) > img.icon[src="img/ui/clothes/categories/lower.png"]')
    await other.hover()
    assert.equal(await other.evaluate(n=>n.parentElement!.matches(':hover') && getComputedStyle(n).filter),'none')
    await p.mouse.move(0,0)
    return
  }
  assert.ok(nav.overflow>200)
  await strip.evaluate(n=>n.scrollIntoView({block:'center',behavior:'instant'}))
  for(const direction of ['right','left'] as const){
    await swipeTabs(strip,direction)
    assert.equal(await p.locator('#ui-bar.stowed').count(),1)
    assert.equal(await strip.locator('.active').count(),1)
  }
  await swipeGap(strip)
  assert.equal(await p.locator('#ui-bar.stowed').count(),1)
  assert.equal(await strip.locator('.active').count(),1)
}

async function tools(p:Page,c:Colors){
  const list=p.locator('#clothes-list[data-swn-shop=browse]')
  const legend=list.locator('#shop-legend')
  await tap(list.locator('.shop-legend-button'))
  await legend.waitFor()
  const guide=await one(legend)
  assert.ok(guide.x>=0&&guide.x+guide.width<=320&&guide.overflow<=1)
  assert.ok(await legend.evaluate(n=>n.scrollHeight>n.clientHeight&&getComputedStyle(n).overflowY==='auto'))
  await tap(list.locator('.shop-legend-button'))
  await legend.waitFor({state:'hidden'})
  for(const [button,id,row,expected] of [
    ['.clothingshop-options-button','#shop-options','#options-buttons',1],
    ['.filters-button','#filters','#filter-buttons',3]
  ] as const){
    await tap(list.locator(button))
    const panel=list.locator(id)
    await panel.waitFor()
    await settle(p)
    const bar=panel.locator(row),box=await one(bar)
    const actions=await paint(bar.locator(':scope > .div-link'))
    assert.equal(actions.length,expected)
    for(const s of actions){
      action(s,size)
      assert.ok(s.y>=box.y-1&&s.y+s.height<=box.y+box.height+1,'Clipped action in '+row)
    }
    assert.equal(actions[0]!.color,c.ink)
    if(id==='#shop-options'){
      const samples=await panel.locator('label > input[id^=radiobutton-shopdefaultscolor-] + span:is(.blue,.brown)').evaluateAll(nodes=>
        nodes.map(n=>{
          const s=getComputedStyle(n)
          return [s.webkitTextFillColor,s.borderBottomColor,s.borderBottomWidth]
        }))
      assert.equal(samples.length,2)
      assert.equal(samples[0]![0],samples[1]![0])
      assert.notEqual(samples[0]![1],samples[1]![1])
      assert.ok(samples.every(([text,color,w])=>w==='4px'&&text!==color))
    }
    for(const f of await paint(panel.locator('select,input[type=number]')))field(f,c.well)
    await toggles(panel.locator('input[type=checkbox],input[type=radio]'),c)
    const overflow=await panel.locator(':scope > div,:scope > div > div').evaluateAll(ns=>
      ns.filter(n=>n.scrollWidth>n.clientWidth+1).map(n=>n.className))
    assert.deepEqual(overflow,[])
    // Keep the existing settings. Use the original confirmation once.
    await tap(bar.locator('.button-apply'))
    await panel.waitFor({state:'hidden'})
    await list.waitFor()
    await settle(p)
  }
}

async function trial(p:Page,c:Colors){
  // A single available try-on action is the primary button. Check the
  // text on the actual native link as well as its surrounding surface.
  const button=p.locator('#clothes-list[data-swn-shop=split] .try-buttons > .try-button:only-child')
  await button.waitFor()
  await settle(p)
  const tryOn=await one(button)
  const text=await one(button.locator(':scope > a.link-internal:only-child'))
  assert.equal(tryOn.fill,c.ink)
  assert.equal(tryOn.color,'16181aff')
  assert.equal(text.color,tryOn.color)
  assert.ok(tryOn.height>=44&&tryOn.width>=44&&tryOn.overflow<=1)
  contrast({...tryOn,color:text.color})
}

async function details(p:Page,c:Colors){
  const input=p.locator('#textbox--shopnamefiltertextbox')
  await input.fill('zxqnotfound')
  const rows=p.locator('#shop-list-pages .clothing-item:visible')
  await rows.first().waitFor({state:'hidden'})
  await settle(p)
  assert.equal(await rows.count(),0)
  await controls(p.locator('.optionsBar .searchGroup > button'),c)
  await fits(p)
  await input.fill('cap')
  const cap=rows.filter({hasText:/棒球帽/})
  await cap.waitFor()
  // Finish editing before measuring the full viewport. A WebView can
  // otherwise still be showing the soft keyboard during a window resize.
  await input.blur()
  await settle(p)
  await resize(p,1280)
  assert.equal(await input.inputValue(),'cap')
  assert.ok(await cap.isVisible())
  await tap(cap)
  await trial(p,c)
  await resize(p,320)
  const back=await one(p.locator('#clothes-list[data-swn-shop=sheet] [data-swn-return]'))
  assert.equal(back.color,c.ink)
  assert.equal(back.font,'system-ui')
  assert.ok(back.height>=52&&back.overflow<=1)
  contrast(back)
  await resize(p,1280)
}

async function wardrobe(p:Page,c:Colors){
  const tools=p.locator('[data-swn-wardrobe-tools]')
  await controls(tools.locator('button:not([data-swn-original])'),c)
  const weak=await one(tools.locator('button[data-swn-original]'))
  assert.ok(weak.height>=44 && weak.fill==='00000000',JSON.stringify(weak))
  const disclosure=tools.locator('[data-swn-more] summary')
  await tap(disclosure)
  await p.locator('[data-swn-inventory]').waitFor({state:'detached'})
  await controls(p.locator('#listoutfits > .outfitContainer > button'),c)
  await controls(p.locator('#wardrobeList > #textbox-deadwoodrebloomswardrobe-search + button'),c)
  field(await one(p.locator('#textbox-deadwoodrebloomswardrobe-search')),c.well)
  for(const root of ['#listoutfits','#wardrobeList']){
    await toggles(p.locator(root+' > label > input:is([type=radio],[type=checkbox])'),c)
  }
  await checkTabMark(p.locator('#wardrobeLinks a.selected'))
  const selected=await one(p.locator('#wardrobeLinks a.selected'))
  action(selected,size)
  assert.equal(selected.fill,c.selected)
  assert.equal(selected.color,c.ink)
  assert.match(selected.shadow,/inset/)
  await fits(p)
  await tap(disclosure)
  await p.locator('[data-swn-inventory]').waitFor()
  await fits(p)
}

export async function checkRoundFooter(p:Page){
  const menu=p.locator('#passage-footer > #cbtToggleMenu')
  const toggle=menu.locator('label.cbtToggle')
  await p.evaluate(()=>window.scrollTo({top:document.documentElement.scrollHeight,behavior:'instant'}))
  await settle(p)
  const inspect=async()=>{
    const row=await p.evaluate(()=>{
      const note=document.querySelector('[data-swn-round-summary]')!
      const next=document.querySelector('[data-swn-round-next]')!
      const menu=document.querySelector('#cbtToggleMenu > label.cbtToggle')!
      const visible=(node:Element)=>{
        const r=node.getBoundingClientRect()
        return r.width>0&&r.height>0&&r.top>=0&&r.bottom<=innerHeight &&
          [.08,.5,.92].every(frac=>node.contains(document.elementFromPoint(r.left+frac*r.width,r.top+r.height/2)))
      }
      const a=next.getBoundingClientRect(),b=menu.getBoundingClientRect()
      return {clear:note.getBoundingClientRect().bottom<=Math.min(a.top,b.top),
        aligned:Math.abs(a.bottom-b.bottom)<2 && a.right+5<=b.left && b.height>=44,
        accessible:[note.querySelector('span')!,note.querySelector('button')!,next,menu].every(visible),
        glow:[next,next.parentElement!].some(el=>getComputedStyle(el).filter!=='none'||getComputedStyle(el).textShadow!=='none')}
    })
    assert.deepEqual(row,{clear:true,aligned:true,accessible:true,glow:false})
  }
  await inspect()
  await once(toggle)
  await menu.locator('.cbtOption').first().waitFor()
  assert.ok(await menu.evaluate(n=>{
    const b=n.getBoundingClientRect()
    return b.left>=0&&b.right<=innerWidth+1&&b.top>=0&&n.scrollWidth<=n.clientWidth+1&&
      b.bottom<=document.querySelector('#next')!.getBoundingClientRect().top
  }),'Native combat menu must fit above Continue')
  await once(toggle)
  await menu.locator('.cbtOption').first().waitFor({state:'hidden'})
  await settle(p)
  await inspect()
}

async function round(p:Page,c:Colors){
  await controls(p.locator('[data-swn-round-summary] button'),c)
  await toggles(p.locator('#radiobutton-leftaction-2'),c)
  field(await one(p.locator('#askDifficulty select')),c.well)
  const next=await one(p.locator('[data-swn-round-next]'))
  action(next,size)
  assert.equal(next.fill,c.ink)
  assert.equal(next.color,'16181aff')
  // Preserve the original link, overlaid main canvas pair and five separate
  // square previews. Check both footer buttons at the actual scroll limit.
  await checkRoundFooter(p)
  const pair=await paint(p.locator('.combat-main > canvas'))
  assert.equal(pair.length,2)
  for(const s of pair)assert.deepEqual([s.x,s.y,s.width,s.height],[pair[0]!.x,pair[0]!.y,256,256])
  const previews=await paint(p.locator('.combat-close > div > canvas'))
  assert.equal(previews.length,5)
  assert.ok(previews.every(s=>s.width>0&&Math.abs(s.width-s.height)<1))
  await fits(p)
}

// Run in an empty mixed profile. The larger font and controls remain
// active through wide and narrow layouts, including the partner search.
export async function checkPlayAppearance(p:Page,record:Report){
  await enterStore(p,'title')
  const checkResizes=await watchResizeErrors(p)
  await tap(p.locator('#clothingShop-div a').filter({hasText:/查看头饰$/}))
  await p.locator('#clothes-list[data-swn-shop=browse]').waitFor()
  for(const [i,theme] of themes.entries()){
    await resize(p,320)
    await rail(p,true,tap)
    const c={...theme,...await inspectSheet(p,theme,i===1,tap,true)}
    await rail(p,false,tap)
    await resize(p,1280)
    await shop(p,c,false)
    await resize(p,320)
    await shop(p,c,true)
    record('Store · '+theme.name+' · 14 tabs, hover, both swipe directions, gap clear of grip, search, page size and pagination')
    if(theme.name!=='暮砂'){
      await resize(p,1280)
      await tap(p.locator('#shop-list-pages .clothing-item:visible').filter({hasText:'毛线帽'}))
      await trial(p,c)
      await tap(p.locator('#clothes-list > .button-back-to-shop'))
      await p.locator('#clothes-list[data-swn-shop=browse]').waitFor()
      record('Store · '+theme.name+' · primary try-on fill, native text contrast, size and return')
      continue
    }
    await tools(p,c)
    await details(p,c)
    record('Store · legend, settings, filters, no results, try-on control and narrow return')
    await p.evaluate(()=>{Reflect.get(window,'SugarCube').Engine.play('Bedroom')})
    await tap(p.locator('#passage-bedroom a[data-passage=Wardrobe]'))
    await tap(p.locator('#wardrobeLinks a').filter({hasText:/^\s*上装\s*$/}))
    await p.locator('#wardrobeLinks a.selected').waitFor()
    await settle(p)
    await wardrobe(p,c)
    await resize(p,320)
    await wardrobe(p,c)
    record('Wardrobe · live portrait tools, selected category, outfits and Deadwood search')
    await resize(p,1280)
    await tap(p.locator('#passage-wardrobe a[data-passage=Bedroom]:visible'))
    await p.locator('#passage-bedroom').waitFor()
    await p.evaluate(()=>{Reflect.get(window,'SugarCube').Engine.play('Possessed Fight Test')})
    await tap(p.locator('#passages > .passage:not(.passage-out) a[data-passage="Possessed Fight"]').first())
    await p.locator('[data-swn-round-summary]').waitFor()
    await settle(p)
    await round(p,c)
    await resize(p,320)
    await round(p,c)
    const turn=await p.locator('[data-swn-round-next]').elementHandle()
    await once(p.locator('[data-swn-round-next]'))
    await turn.waitForElementState('hidden')
    await turn.dispose()
    await p.locator('[data-swn-round-next]').waitFor()
    record('Combat · summary clear of menu and Continue, native menu toggle, one submit and canvas geometry')
  }
  assert.equal(await p.locator('.error').count(),0)
  await resize(p,1280)
  await checkResizes()
}
