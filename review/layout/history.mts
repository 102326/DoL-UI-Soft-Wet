import assert from 'node:assert/strict'
import type {Page} from 'playwright'
import {settle} from './desk-settings.mts'
import {checkDialogTyping,checkSearchKeyboard} from './filter-viewport.mts'

export async function openHistory(p:Page){
  const modal=p.getByRole('dialog',{name:'阅读回看'})
  await p.locator('.grip').click()
  await p.locator('#shortcuts').getByText('阅读回看',{exact:true}).click()
  await modal.waitFor()
  await settle(p)
  assert.ok(await p.locator('#passages').evaluate(n=>n.hasAttribute('data-swn-history')))
  return modal
}
export async function inspectHistory(p:Page){
  const panel=await openHistory(p)
  const pages=panel.locator('article')
  const amount=await pages.count()
  assert.equal(await pages.locator('a,button,input,script,video,audio,canvas,img,svg,style,iframe,[onclick],[role],[style]').count(),0)
  await p.keyboard.press('Escape')
  await panel.waitFor({state:'hidden'})
  assert.ok(await p.locator('.grip').evaluate(n=>n.matches(':focus')))
  assert.equal(await p.locator('[data-swn-history],.reading-drawer article').count(),0)
  return amount
}

export async function checkHistory(p:Page,url:string){
  await p.setViewportSize({width:1280,height:800})
  await p.goto(url)
  await p.locator('[data-swn-reading]').waitFor()
  assert.equal(await inspectHistory(p),0)
  const storage=await p.evaluateHandle(()=>JSON.stringify([localStorage,sessionStorage]))
  const page=p.locator('[data-swn-reading]')
  await page.evaluate(n=>{
    const add=document.createElement('p')
    add.className='red injected'
    add.id='dock-private'
    add.style.color='purple'
    add.innerHTML='<em>雨后换班</em><br><strong class="gold">船灯</strong><span>亮起</span>'+
      '<button>隐藏操作</button><a href="#leave">隐藏去向</a><label>隐藏字段<input></label>'+
      '<span hidden>隐藏内容</span><span style="display:none">隐藏样式</span>'+
      '<span data-sf-owner="alternate">隐藏访客</span><span onclick="void 0">隐藏事件</span>'+
      '<span role="button">隐藏按钮</span><canvas>隐藏图形</canvas><svg><title>隐藏图层</title></svg>'+
      '<script type="application/json">隐藏脚本</script><style>/* 隐藏规则 */</style>'
    add.append(document.createTextNode('<button>仅为文字</button> & " >'))
    n.prepend(add)
  })
  await page.locator('a[href="#next"]').tap()
  const modal=await openHistory(p)
  const region=modal.locator('[role=region]')
  const entry=modal.locator('article')
  assert.equal(await entry.count(),1)
  assert.equal(await entry.locator('.red > em').textContent(),'雨后换班')
  assert.equal(await entry.locator('.gold').textContent(),'船灯')
  assert.ok((await entry.textContent())!.includes('<button>仅为文字</button> & " >'))
  assert.ok(!(await entry.textContent())!.includes('隐藏'))
  assert.ok((await entry.textContent())!.includes('潮汐预报'))
  assert.ok(!(await entry.textContent())!.includes('停航'))
  assert.equal(await entry.locator('a,button,[style],[id],[onclick],script,svg,canvas,video,img,[role],[tabindex],.injected').count(),0)
  await p.screenshot({path:'dist/desk-history.png'})
  const find=modal.getByRole('button',{name:'查找',exact:true})
  const query=modal.getByRole('searchbox')
  const counter=modal.locator('output')
  await find.click()
  await checkDialogTyping(query)
  await query.fill('船灯亮起')
  assert.equal(await counter.textContent(),'1 / 1')
  assert.deepEqual(await entry.locator('mark').allTextContents(),['船灯','亮起'])
  await query.fill('换班船灯')
  assert.equal(await counter.textContent(),'0')
  await query.fill('<button>')
  assert.equal(await entry.locator('mark').textContent(),'<button>')
  assert.equal(await entry.locator('button').count(),0)
  await query.fill('隐藏')
  assert.equal(await counter.textContent(),'0')
  await query.press('Escape')
  assert.equal(await query.count(),0)
  assert.equal(await entry.count(),1)
  await p.keyboard.press('Escape')
  await modal.waitFor({state:'hidden'})
  assert.equal(await page.locator('#dock-private').count(),0)
  // The original desk advances by replacing the passage synchronously.
  await p.evaluate(()=>{
    for(let i=0;i<28;i++){
      const body=document.querySelector('[data-swn-reading] [data-swn-prose],.passage[data-swn-reading]:not(:has([data-swn-prose]))')!
      const x=document.createElement('p')
      x.textContent='第'+i+'班 · 交班记录 '+(i===27?'岸'.repeat(50000):'天色澄明')
      body.prepend(x)
      body.querySelector<HTMLAnchorElement>('a[href="#next"]')!.click()
    }
  })
  await p.setViewportSize({width:320,height:480})
  await settle(p)
  await openHistory(p)
  assert.equal(await entry.count(),4)
  assert.ok((await entry.first().textContent())!.includes('本页较长'))
  assert.ok((await entry.first().locator(':scope > div').innerHTML()).length<=16384)
  await p.screenshot({path:'dist/desk-history-small.png'})
  const top=await region.evaluate(el=>el.scrollTop=240)
  await find.tap()
  assert.equal(await query.inputValue(),'')
  await query.fill('交班记录')
  assert.equal(await counter.textContent(),'1 / 24')
  await modal.getByRole('button',{name:'上一处'}).tap()
  assert.equal(await counter.textContent(),'24 / 24')
  assert.ok((await entry.textContent())!.includes('第4班'))
  await modal.getByRole('button',{name:'下一处'}).tap()
  assert.equal(await counter.textContent(),'1 / 24')
  await query.press('Enter')
  assert.equal(await counter.textContent(),'2 / 24')
  await query.fill('岸')
  assert.equal(await entry.locator('mark').count(),1)
  await query.fill('第4班')
  await checkSearchKeyboard(query,'.reading-drawer mark')
  await p.setViewportSize({width:320,height:270})
  await settle(p)
  assert.ok(await modal.evaluate(n=>n.scrollWidth<=n.clientWidth))
  assert.ok(await region.evaluate(n=>n.clientHeight>=72))
  await p.screenshot({path:'dist/desk-history-find.png'})
  await p.setViewportSize({width:320,height:480})
  await query.fill('')
  assert.equal(await region.evaluate(el=>el.scrollTop),top)
  assert.equal(await entry.count(),4)
  await find.tap()
  for(let i=0;i<5;i++)await modal.locator('footer button').tap()
  assert.equal(await entry.count(),24)
  assert.equal(await modal.locator('footer button:visible').count(),0)
  assert.ok((await entry.last().textContent())!.includes('第4班'))
  assert.ok((await entry.first().textContent())!.includes('第27班'))
  assert.equal(await entry.locator('a,button,img,video,canvas,input,[onclick],script').count(),0)
  assert.equal(await region.evaluate(n=>n.scrollWidth-n.clientWidth),0)
  assert.ok(await modal.evaluate(n=>{
    const r=n.getBoundingClientRect()
    return r.left>=0 && r.top>=0 && r.right<=innerWidth && r.bottom<=innerHeight && !n.querySelector('article [id]')
  }))
  assert.ok(await storage.evaluate(s=>s===JSON.stringify([localStorage,sessionStorage])))
  await storage.dispose()
  await find.click()
  await query.fill('交班记录')
  await p.locator('.passage a[href="#next"]').evaluate(a=>{if(a instanceof HTMLAnchorElement)a.click()})
  await modal.waitFor({state:'hidden'})
  assert.equal(await p.locator('[data-swn-history],.reading-drawer article').count(),0)
  await p.reload()
  assert.equal(await inspectHistory(p),0)
  console.log('PASS reading history: static text, cross-page find, split highlights, restore, 24 pages, 16 Ki limit, navigation and reload')
}
