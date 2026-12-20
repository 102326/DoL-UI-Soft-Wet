import assert from 'node:assert/strict'
import type {Page} from 'playwright'
import {checkWardrobeEdges,checkWardrobeResize} from './wardrobe-edges.mts'
import {checkWell} from './ink-check.mts'

const settle=(page:Page)=>page.evaluate(()=>new Promise<void>(ok=>requestAnimationFrame(()=>requestAnimationFrame(()=>ok()))))

async function layout(page:Page,wide:boolean){
  await settle(page)
  const result=await page.evaluate(()=>{
    const box=(s:string)=>document.querySelector(s)!.getBoundingClientRect()
    const image=box('#img'), wear=box('#clotheson'), parts=box('#wardrobeLinks'), list=box('#wardrobeList')
    return {
      visible:document.querySelector('#img')!.checkVisibility({visibilityProperty:true}) &&
        image.top>=0 && image.bottom<=innerHeight && image.left>=0 && image.width>0 && image.height>0,
      order:image.right<=parts.left && wear.bottom<=parts.top+1,
      wide:parts.right<=list.left && wear.right<=list.left,
      below:list.top>=Math.max(image.bottom,parts.bottom)-1,
      noOverflow:document.documentElement.scrollWidth<=innerWidth && list.right<=innerWidth,
      one:document.querySelectorAll('#wardrobeLinks').length===1
    }
  })
  assert.deepEqual(result,{visible:true,order:true,wide,below:!wide,noOverflow:true,one:true})
}

// Match the Windows observation in docs/LOADER.md before adding stress cases.
export async function checkWardrobeSource(page:Page,shot:(name:string)=>Promise<unknown>){
  await page.setViewportSize({width:1280,height:800})
  await page.locator('#wardrobe-example').click()
  await page.locator('#img[data-drawn]').waitFor()
  const selected=page.locator('#clotheson')
  const rows=page.locator('#wardrobeList .wardrobeItem a')
  const tab=page.locator('#wardrobeLinks a').first()
  const fixed=await page.evaluateHandle(()=>[
    '#passage-wardrobe','#passage-wardrobe > #wardrobeLinks','#passage-wardrobe > #wardrobeList',
    '#passage-wardrobe > #clotheson','#passage-wardrobe > #listoutfits',
    '#story-caption > #sidebar-img-container > div#img > canvas.mainCanvas'
  ].map(selector=>({selector,node:document.querySelector(selector)})))
  const stable=async()=>assert.ok(await fixed.evaluate(list=>list.every(({node,selector})=>
    node?.isConnected && node===document.querySelector(selector) && document.querySelectorAll(selector).length===1)))
  const coat=()=>page.locator('#img > canvas.mainCanvas').evaluate(c=>{
    if(!(c instanceof HTMLCanvasElement))throw Error('Missing coat layer')
    const ctx=c.getContext('2d')!
    const sample=ctx.getImageData(118,132,1,1).data
    return {warm:sample[0]!>sample[2]!,revision:c.parentElement!.dataset.drawn,
      ink:ctx.getImageData(0,0,c.width,c.height).data.reduce((h,n)=>Math.imul(h^n,16777619),0)}
  })
  const before=await tab.elementHandle()
  const first=await rows.first().elementHandle()
  assert.ok(before && first)
  assert.equal(await rows.count(),1)
  await page.getByRole('link',{name:'外套',exact:true}).click()
  assert.ok(await page.locator('#wardrobeLinks a[aria-current]').evaluate(n=>n===document.activeElement))
  assert.equal(await before.evaluate(n=>n.isConnected),false)
  assert.equal(await first.evaluate(n=>n.isConnected),false)
  await stable()
  const category=await tab.elementHandle()
  const item=await rows.nth(1).elementHandle()
  assert.ok(category && item)
  assert.equal((await coat()).warm,true)
  assert.equal(await rows.count(),5)
  await rows.nth(1).press('Enter')
  await page.locator('#img[data-drawn]').waitFor()
  assert.equal(await item.evaluate(n=>n.isConnected),false)
  assert.equal(await category.evaluate(n=>n.isConnected),true)
  await stable()
  assert.equal(await rows.count(),5)
  assert.equal(await selected.textContent(),'当前穿搭　观潮夹克')
  assert.ok(await rows.nth(1).evaluate(a=>a===document.activeElement),'return to the replacement action')
  assert.equal(await page.locator('#log').textContent(),'换装 1 次')
  assert.equal((await coat()).warm,false)
  assert.equal(await page.locator('#passages canvas,[data-swn-shop]').count(),0)
  await layout(page,true)
  await shot('wardrobe-wide')
  await checkWardrobeResize(page)
  await stable()
  await page.getByRole('button',{name:'原始布局'}).click()
  await stable()
  assert.equal(await page.locator('[data-swn-wardrobe]').count(),0)
  await shot('wardrobe-source-wide')
  await page.getByRole('button',{name:'分栏布局'}).click()

  // Use the normal product control for 120%, then resize with the same source.
  await page.locator('#sw-next-settings').click()
  const dialog=page.getByRole('dialog',{name:'界面设置'})
  await dialog.getByRole('slider',{name:'正文字号'}).fill('120')
  await dialog.getByRole('button',{name:'保存',exact:true}).click()
  await dialog.waitFor({state:'hidden'})
  await page.setViewportSize({width:390,height:700})
  const shade=page.locator('[data-swn-shade]')
  await shade.waitFor()
  await page.keyboard.press('Escape')
  await shade.waitFor({state:'detached'})
  assert.equal(await page.locator('#passage-wardrobe').evaluate(n=>getComputedStyle(n).fontSize),'19.2px')
  assert.ok(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth))
  await rows.last().tap()
  assert.equal(await selected.textContent(),'当前穿搭　返航夹克')
  assert.ok(await rows.last().evaluate(a=>a===document.activeElement))
  assert.ok(await rows.last().evaluate(a=>{
    const r=a.getBoundingClientRect()
    return r.height>=44 && r.bottom<=document.querySelector('#ui-bar-toggle')!.getBoundingClientRect().top &&
      a.contains(document.elementFromPoint(r.x+r.width/2,r.y+r.height/2))
  }),'the last native action must be reachable above the folded rail at 120%')
  await stable()
  await page.evaluate(()=>scrollTo(0,0))
  await layout(page,false)
  await shot('wardrobe-phone')
  // A phone user turning the device starts with the rail *folded*.
  // Never force it open or lose the portrait in the new layout.
  await page.setViewportSize({width:1024,height:768})
  await layout(page,true)
  assert.ok(await page.locator('#ui-bar').evaluate(n=>n.classList.contains('stowed')))
  await page.setViewportSize({width:390,height:700})
  await layout(page,false)
  await stable()
  await page.getByRole('button',{name:'原始布局'}).tap()
  await page.evaluate(()=>scrollTo(0,0))
  await shot('wardrobe-source-phone')
  await page.getByRole('button',{name:'分栏布局'}).tap()
  assert.equal(await page.locator('#log').textContent(),'换装 2 次')
  await stable()

  const outfits=page.locator('#listoutfits')
  const picker=outfits.locator('select')
  const control=await picker.elementHandle()
  const open=page.getByRole('button',{name:'套装详情'})
  await open.tap()
  const sheet=page.getByRole('dialog',{name:'套装详情'})
  await sheet.waitFor()
  await stable()
  await checkWell(picker)
  // A second author may put their own labelled select under the same region.
  // It keeps the source appearance and never inherits the new input well.
  assert.ok(await picker.evaluate(n=>{
    const label=document.createElement('label')
    label.dataset.sfOwner='independent'
    const select=label.appendChild(document.createElement('select'))
    n.closest('#listoutfits')!.append(label)
    try{return !getComputedStyle(select).boxShadow.includes('inset')}
    finally{label.remove()}
  }))
  assert.ok(await rows.first().evaluate(a=>!!a.closest('[inert]')))
  await picker.selectOption({label:'巡夜'})
  assert.equal(await outfits.locator('output').textContent(),'返航夹克 · 值班背心')
  await shot('wardrobe-sheet')
  await page.keyboard.press('Escape')
  await sheet.waitFor({state:'detached'})
  assert.ok(await open.evaluate(n=>n===document.activeElement))
  assert.ok(await picker.evaluate((n,old)=>n===old,control))
  assert.equal(await picker.inputValue(),'巡夜')
  await open.tap()
  await sheet.waitFor()
  await page.touchscreen.tap(50,24)
  await sheet.waitFor({state:'detached'})
  assert.ok(await open.evaluate(n=>n===document.activeElement))
  assert.equal(await page.locator('#passage-wardrobe [inert],#ui-bar[inert],:popover-open').count(),0)
  assert.equal(await page.locator('#log').textContent(),'换装 2 次')

  // Synthetic inputs only. Never infer the game's layer model from them.
  await page.locator('#passage-wardrobe summary').tap()
  const layers=page.locator('.layers div')
  const original=await layers.allTextContents()
  await layers.nth(1).getByText('取下').tap()
  assert.deepEqual(await layers.allTextContents(),[original[0],original[2]])
  await page.getByText('撤销取下').tap()
  assert.deepEqual(await layers.allTextContents(),original)
  await page.getByText('暂存下一笔绘制').tap()
  await rows.nth(2).tap()
  assert.equal(await page.locator('#img[data-drawn]').count(),0)
  await rows.first().tap()
  await page.locator('#img[data-drawn]').waitFor({state:'attached'})
  // Compare the very same paint across release. Two separate rasterizations
  // of a gradient can differ even when they use the same fabric.
  const latest=await coat()
  assert.equal(latest.warm,true)
  await page.getByText('放行旧绘制').tap()
  assert.deepEqual(await coat(),latest)
  const old=await rows.first().elementHandle()
  assert.ok(old)
  await page.getByText('撤走首行').tap()
  assert.equal(await old.evaluate(n=>n.isConnected),false)
  assert.equal(await rows.count(),4)
  assert.equal(await rows.first().textContent(),'观潮夹克')
  assert.equal(await page.locator('#log').textContent(),'换装 4 次')
  // Positive control. With no later request, releasing must actually paint.
  await page.getByText('暂存下一笔绘制').tap()
  await rows.first().tap()
  assert.equal(await page.locator('#img[data-drawn]').count(),0)
  await page.getByText('放行旧绘制').tap()
  await page.locator('#img[data-drawn]').waitFor({state:'attached'})
  assert.equal((await coat()).warm,false)
  assert.equal(await page.locator('#log').textContent(),'换装 5 次')
  await stable()
  await page.getByText('回到栈道').tap()
  await page.locator('#passage-content').waitFor()
  assert.ok(await fixed.evaluate(list=>list.every(({node})=>!node?.isConnected)))
  await fixed.dispose()
  assert.equal(await page.locator('[data-swn-fitting],[data-swn-wardrobe-tools],[data-swn-sheet]').count(),0)
  await checkWardrobeEdges(page,shot)
}
