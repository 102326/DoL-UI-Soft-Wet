import assert from 'node:assert/strict'
import type {Page} from 'playwright'
import {inventory,makeInventory,once,saveCycle} from './save-cycle.mts'
import {contrast,one} from './visual-style.mts'

// Open saves from the title. The bedroom never shows the native red
// "saving unavailable" line, even when its export reminder is visible.
export async function checkTitleWarnings(p:Page){
  const list=p.locator('#customOverlay[data-overlay=saves] #saveList')
  const create=list.locator('[data-swn-saves] .swn-create')
  await create.waitFor()
  assert.ok(await create.isDisabled())
  const starts=await list.evaluate(n=>{
    const firstText=(selector:string)=>{
      const line=n.querySelector(selector)!
      const text=document.createRange()
      text.selectNodeContents(line)
      const rect=text.getBoundingClientRect()
      return rect.height>0 ? rect.left : null
    }
    return [firstText(':scope > h3.red'),firstText(':scope > #saves-export-reminder'),
      n.querySelector('[data-swn-saves]')!.getBoundingClientRect().left]
  })
  assert.ok(starts.every(x=>x!==null && Math.abs(x-starts[2]!)<=1),'Title save warning offsets '+JSON.stringify(starts))
  return starts
}

export async function checkSlotLayout(p:Page){
  const cards=p.locator('[data-swn-saves]')
  const top=cards.locator('article[data-slot="1"]')
  const read=await one(top.locator('.swn-read'))
  const replace=await one(top.locator('.swn-replace'))
  const more=await one(top.locator('.swn-slot-more'))
  contrast(read)
  contrast(replace)
  assert.notEqual(read.fill,replace.fill)
  assert.equal(more.fill,'00000000')
  assert.ok([read,replace,more].every(s=>s.width>=44 && s.height>=44 && s.overflow<=1))
  const layout=await cards.evaluate(n=>{
    const r=n.getBoundingClientRect()
    const notice=n.parentElement!.querySelector<HTMLElement>('#saves-export-reminder')!
    const indent=notice.getBoundingClientRect().left+parseFloat(getComputedStyle(notice).paddingLeft)-r.left
    const empty=[...n.querySelectorAll('article.empty:not([data-slot="0"])')].map(a=>a.getBoundingClientRect())
    const select=n.querySelector('select')!
    const pad=parseFloat(getComputedStyle(select).paddingRight)
    const paired=empty[0]!.right<empty[1]!.left && Math.abs(empty[0]!.top-empty[1]!.top)<1
    return {indent,pad,paired,wide:r.width>=36*parseFloat(getComputedStyle(document.documentElement).fontSize),
      overflow:n.scrollWidth-n.clientWidth}
  })
  assert.ok(Math.abs(layout.indent)<=1 && layout.pad>=30 && layout.overflow<=1 && layout.wide===layout.paired,JSON.stringify(layout))
  return layout
}

// A single WebView can continue with its own verified slot. The owner,
// timestamp and write observer stay live until the caller has finished.
export async function checkSaveCards(p:Page,report:(s:string)=>void,
  next?:(cycle:Awaited<ReturnType<typeof saveCycle>>)=>Promise<void>){
  const owner=await makeInventory(p)
  // SugarCube saves the passage-entry history. Commit the synthetic
  // collection through actual navigation before asking the game to save.
  const seeded=await inventory(p)
  await p.locator('#passage-bedroom a[data-passage=Wardrobe]').click()
  await p.locator('#passage-wardrobe a[data-passage=Bedroom]:visible').click()
  await p.locator('#passage-bedroom:not(.passage-out)').waitFor()
  assert.deepEqual(await inventory(p),seeded)
  assert.equal(seeded.items.flat().length,84)
  const cycle=await saveCycle(p,owner)
  const open=p.locator('#overlayButtons button').filter({hasText:/^存档$/})
  const panel=p.locator('#customOverlay[data-overlay=saves]')
  const close=panel.locator('.customOverlayClose')
  const cards=panel.locator('[data-swn-saves]')
  const first=cards.locator('article[data-slot="1"].latest')
  const raw=panel.locator('#saves-list-container')
  const search=cards.getByRole('searchbox')
  const create=cards.locator('.swn-create')
  const toggle=cards.locator('header [aria-pressed]')
  try{
    const start=await inventory(p)
    await cycle.save(false,true)
    const before=await cycle.stats()
    assert.deepEqual(before,{saves:1,details:1,displays:0})
    await once(open)
    await first.waitFor()
    assert.ok((await first.innerText()).includes(owner.name))
    assert.equal(await first.locator('b').textContent(),'最近保存')
    assert.deepEqual(await cards.locator('h3').allTextContents(),['自动存档','手动存档第 1 页'])
    assert.equal(await raw.isVisible(),false)
    assert.equal(await panel.locator('.saves-clear').isVisible(),false)
    report('Save card actions and empty slots '+JSON.stringify(await checkSlotLayout(p)))
    await search.fill('卧室')
    assert.equal(await cards.locator('article').count(),1)
    await search.fill('不存在的地名')
    assert.equal(await cards.locator('article').count(),0)
    await search.fill('')
    await cards.locator('select').selectOption('1')
    assert.equal(await cards.locator('article').count(),1)
    await cards.getByRole('button',{name:'清除'}).click()
    await once(toggle)
    assert.ok(await create.isDisabled())
    assert.ok(await first.locator('.swn-replace').isDisabled())
    assert.ok(await first.locator('.swn-read').isEnabled())
    assert.ok(await cards.getByRole('button',{name:'显示批量删除入口'}).isDisabled())
    await first.getByRole('button',{name:'更多'}).tap()
    assert.ok(await first.getByRole('button',{name:'删除此槽'}).isDisabled())
    await close.tap()
    await once(open)
    await first.waitFor()
    assert.ok(await create.isDisabled())
    await once(toggle)
    assert.ok(await create.isEnabled())
    report('Empty profile · created manual slot 1 from page 3, one IDB record pair and a fresh latest badge. Read lock, time and location filters')
    await panel.locator('#pageNum').fill('2')
    await panel.locator('#pageNum').blur()
    await cards.locator('[data-slot="11"]').waitFor()
    await search.fill(owner.name)
    await first.getByRole('button',{name:'定位到槽位'}).tap()
    await first.locator('.swn-replace').waitFor()
    assert.ok(await first.evaluate(n=>n.matches(':focus')))
    await p.setViewportSize({width:320,height:520})
    await checkSlotLayout(p)
    await first.locator('.swn-replace').tap()
    const diff=first.locator('.swn-slot-diff')
    await diff.waitFor()
    assert.ok(await diff.evaluate(n=>n.scrollWidth<=n.clientWidth+1 &&
      n.querySelector('footer button')?.matches(':focus') &&
      n.querySelectorAll(':scope > div').length===2))
    assert.equal(await panel.locator('.saveMenuConfirm').count(),0)
    await diff.getByRole('button',{name:'取消'}).tap()
    assert.ok(await first.locator('.swn-replace').evaluate(n=>n.matches(':focus')))
    await cards.getByRole('button',{name:'原始布局'}).tap()
    await raw.waitFor()
    assert.ok(await panel.locator('.saves-clear').isVisible())
    await panel.locator('[data-swn-save-restore]').tap()
    await first.waitFor()
    await close.tap()
    await p.setViewportSize({width:1280,height:800})
    assert.deepEqual(await inventory(p),start)
    assert.deepEqual(await cycle.stats(),before)
    report('Search page 2 → locate in page 1, focused original slot. Narrow comparison, cancel and layout return · no writes')
    await cycle.save(true)
    await cycle.load('confirmed')
    assert.deepEqual(await inventory(p),start)
    await cycle.save()
    await cycle.load('direct')
    assert.deepEqual(await inventory(p),start)
    assert.deepEqual(await cycle.stats(),{saves:3,details:3,displays:2})
    report('Same disposable slot, original overwrite confirm, cancel and direct modes. 3 completed saves, 2 loads with no duplicate action')
    await next?.(cycle)
  }finally{await cycle.close()}
}
