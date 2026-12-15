import assert from 'node:assert/strict'
import type {Page} from 'playwright'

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
  assert.equal(await page.locator('#log').textContent(),'换装 1 次')
  assert.equal((await coat()).warm,false)
  assert.equal(await page.locator('#passages canvas,[data-swn-shop]').count(),0)
  await shot('wardrobe-wide')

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
  await stable()
  await page.evaluate(()=>scrollTo(0,0))
  await shot('wardrobe-phone')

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
}
