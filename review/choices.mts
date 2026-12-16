import assert from 'node:assert/strict'
import type {Browser} from 'playwright'

// The route notebook only belongs to the offline reader. Its three surfaces
// use the same root and dialog controller as the settings entry in the pair.
export async function checkChoices(browser:Browser,source:string){
  const page=await browser.newPage({offline:true,hasTouch:true})
  const errors:string[]=[]
  page.on('pageerror',e=>errors.push(e.message))
  page.setDefaultTimeout(3200)
  const url=new URL(source)
  url.search='?controls'
  const route=page.getByRole('dialog',{name:'路线手记'})
  const settings=page.getByRole('dialog',{name:'界面设置'})
  const input=route.getByRole('combobox',{name:'目的地'})
  const options=route.getByRole('option')
  const button=page.getByRole('button',{name:'路线手记',exact:true})
  const frames=()=>page.evaluate(()=>new Promise<void>(ok=>requestAnimationFrame(()=>requestAnimationFrame(()=>ok()))))
  const reached=async()=>{
    await frames()
    assert.ok(await input.evaluate(field=>{
      const root=field.getRootNode() as ShadowRoot
      const menu=root.getElementById(field.getAttribute('aria-controls')!)
      const current=root.getElementById(field.getAttribute('aria-activedescendant')!)
      if(!menu || !current || !menu.contains(current) || field.closest('dialog')!==menu.closest('dialog'))return false
      const r=current.getBoundingClientRect(), m=menu.getBoundingClientRect(), f=field.getBoundingClientRect()
      const hit=root.elementFromPoint(r.x+r.width/2,r.y+r.height/2)
      return current.contains(hit) && r.top>=m.top-1 && r.bottom<=m.bottom+1 && r.height>=44 &&
        (f.top>=m.bottom || f.bottom<=m.top) && m.x>=0 && m.right<=innerWidth && m.top>=0 && m.bottom<=innerHeight &&
        root.activeElement===field && f.top>=0 && f.bottom<=innerHeight && field.getAttribute('aria-expanded')==='true'
    }),JSON.stringify(page.viewportSize()))
  }
  try {
    await page.goto(url.href)
    for(const [width,height] of [[1150,824],[390,700],[320,568],[844,390],[768,1024],[430,860]] as const){
      await page.setViewportSize({width,height})
      await button.tap()
      await input.tap()
      await options.first().waitFor()
      assert.equal(await options.count(),200)
      for(let i=0;i<9;i++)await input.press('ArrowDown')
      await reached()
      await input.press('Enter')
      assert.equal(await options.count(),0)
      const chosen=await input.inputValue()
      assert.ok(chosen.length)
      await input.tap()
      await input.fill('查无此地')
      await route.getByText('没有匹配的目的地').waitFor()
      assert.equal(await input.getAttribute('aria-activedescendant'),null)
      await input.fill('信号塔')
      await reached()
      const bounds=await route.getByRole('listbox').evaluate(menu=>{
        const box=menu.getBoundingClientRect()
        const footer=menu.closest('dialog')!.querySelector('footer')!.getBoundingClientRect()
        const seen=[...menu.querySelectorAll('[role=option]')].map(n=>n.getBoundingClientRect())
          .filter(r=>r.top<box.bottom-5 && r.bottom>box.top+5)
        return {footer:box.bottom<=footer.top,whole:seen.length>0 && seen.every(r=>r.top>=box.top-1 && r.bottom<=box.bottom+1)}
      })
      assert.deepEqual(bounds,{footer:true,whole:true},width+'px after search')
      assert.equal(await options.first().locator('mark').textContent(),'信号塔')
      if(width===390){
        await page.setViewportSize({width,height:420})
        await reached()
        assert.equal(await input.inputValue(),'信号塔')
        await page.setViewportSize({width,height})
        await reached()
      }
      await input.evaluate(n=>n.dispatchEvent(new CompositionEvent('compositionstart',{bubbles:true})))
      await page.keyboard.press('Escape')
      assert.ok(await route.isVisible())
      await reached()
      await input.evaluate(n=>n.dispatchEvent(new CompositionEvent('compositionend',{bubbles:true})))
      await page.keyboard.press('Escape')
      assert.equal(await options.count(),0)
      assert.equal(await input.inputValue(),chosen)
      await page.keyboard.press('Escape')
      await route.waitFor({state:'hidden'})
      assert.ok(await button.evaluate(b=>b.matches(':focus')))
    }
    await button.tap()
    await input.tap()
    await input.fill('信号塔')
    await options.first().tap()
    const draft=await input.inputValue()
    assert.match(draft,/信号塔/)
    const edit=route.getByRole('button',{name:'界面设置'})
    await edit.tap()
    await settings.waitFor()
    assert.ok(await page.evaluate(()=>{
      const roots=[...document.querySelectorAll('*')].flatMap(n=>n.shadowRoot?[n.shadowRoot]:[])
      return roots.some(r=>r.querySelector('.grip') && r.querySelectorAll('dialog:modal').length===2 &&
        new Set([...r.querySelectorAll('[id]')].map(n=>n.id)).size===r.querySelectorAll('[id]').length)
    }))
    await settings.getByRole('slider',{name:'正文字号'}).fill('120')
    await settings.getByRole('slider',{name:'按钮大小'}).fill('120')
    await settings.getByRole('button',{name:'保存',exact:true}).click()
    await settings.waitFor({state:'hidden'})
    assert.ok(await edit.evaluate(n=>n.matches(':focus')))
    assert.equal(await input.inputValue(),draft)
    assert.equal(await input.evaluate(n=>getComputedStyle(n).fontSize),'18px')
    await input.tap()
    await reached()
    // Opening Settings by key does not issue an outside pointer event.
    // Its sibling dialog must retire the popup and return to the field.
    await input.press('F2')
    await settings.waitFor()
    assert.equal(await page.locator('[role=listbox]').count(),0)
    await page.keyboard.press('Escape')
    await settings.waitFor({state:'hidden'})
    assert.ok(await input.evaluate(n=>n.matches(':focus')))
    assert.equal(await input.inputValue(),draft)
    await input.tap()
    await reached()
    await page.setViewportSize({width:844,height:390})
    await reached()
    await page.setViewportSize({width:320,height:568})
    await reached()
    await input.press('Tab')
    assert.equal(await options.count(),0)
    await route.getByRole('button',{name:'记下路线'}).tap()
    await button.tap()
    assert.equal(await input.inputValue(),draft)
    await input.tap()
    // A late click from a retired popup cannot commit a selection.
    const stale=await options.last().elementHandle()
    await input.press('Escape')
    await stale!.evaluate(n=>(n as HTMLElement).click())
    assert.equal(await input.inputValue(),draft)
    await input.tap()
    await page.evaluate('releaseRoutes(); releaseRoutes()')
    await frames()
    assert.equal(await page.locator('dialog[open],[role=listbox],:modal').count(),0)
    await page.locator('#settings').tap()
    await settings.waitFor()
    await page.keyboard.press('Escape')
    assert.deepEqual(errors,[])
    console.log('PASS choice: 200 names, modal ownership, 6 sizes, 120%, keyboard resize, composition, nested settings and cleanup')
  } finally {await page.close()}
}
