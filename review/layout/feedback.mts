import assert from 'node:assert/strict'
import type {Page} from 'playwright'
import {settle} from './desk-settings.mts'

function controls(p:Page){
  const d=p.locator('dialog.settings[open]')
  const entry=d.getByRole('button',{name:'版本与兼容'})
  const info=d.getByRole('region',{name:'版本与兼容'})
  const copy=info.locator('.report-head button').last()
  const open=async()=>{
    await p.locator('#sw-next-settings').click()
    await entry.click()
    await info.waitFor()
  }
  const close=async()=>{
    await info.getByRole('button',{name:'返回'}).click()
    assert.ok(await entry.evaluate(el=>el.matches(':focus')))
    await d.getByRole('button',{name:'关闭',exact:true}).click()
    await d.waitFor({state:'hidden'})
  }
  return {d,info,entry,copy,open,close}
}

export async function checkLiveFeedback(p:Page,adapters:string[]){
  const {info,open,close}=controls(p)
  await open()
  const text=await info.innerText()
  const version=await p.evaluate(()=>Reflect.get(window,'modUtils').getMod('SoftWetNext').version)
  const host=await p.evaluate(()=>Reflect.get(window,Symbol.for('stone-free.next.host')).version)
  assert.match(host,/^0\.1\.([7-9]|[1-9]\d+)$/)
  for(const s of [version,'0.5.13.8','2.102.0',host,'当前未进入'])assert.ok(text.includes(s),s+' '+text)
  const listed=await info.locator('li').allTextContents()
  const expected=await p.evaluate(ids=>ids.map(id=>id.split('-')[1]+' '+Reflect.get(window,'modUtils').getMod(id).version),adapters)
  assert.deepEqual(listed.map(line=>line.split('  ')[0]),expected)
  for(const line of listed)assert.match(line,/已加载/)
  if(!adapters.length)assert.match(text,/未发现已加载/)
  await close()
  console.log('PASS local report: game, loader, host, UI and '+listed.length+' loaded adapter versions')
}

export async function checkFeedback(p:Page,url:string){
  const {d,info,open,entry,copy,close}=controls(p)
  await p.goto(url+'?shop')
  await p.locator('[data-swn-shop]').first().waitFor()
  const audit=await p.evaluateHandle(()=>{
    const loader=Reflect.get(window,'modUtils')
    const calls:string[]=[],writes:string[]=[]
    const unsafe='PrivateToken'
    const load=loader.getModListName,lookup=loader.getMod
    const names=['SoftWetCompat-Sample','SoftWetCompat-Invalid','SoftWetCompat-Bad/Path',
      'SoftWetCompat-Twice','SoftWetCompat-Twice',unsafe]
    let unavailable=false,deny=false
    loader.version='file:///'+unsafe
    loader.getModListName=()=>{
      if(unavailable)throw Error(unsafe)
      return [...load.call(loader),...names]
    }
    loader.getMod=(id:string)=>{
      if(!names.includes(id))return lookup.call(loader,id)
      calls.push(id)
      const version=id.endsWith('Sample')?'1.3.5':'<img src='+unsafe+'>'
      return {name:id,version,bootJson:{name:id,version,scriptFileList:['soft-wet-compat-'+id.split('-')[1]!.toLowerCase()+'.js']}}
    }
    Object.defineProperty(navigator,'clipboard',{configurable:true,value:{writeText:async(value:string)=>{
      if(deny)throw Error(unsafe)
      writes.push(value)
    }}})
    return {read:()=>({calls,writes}),fail(){deny=true},missing(){unavailable=true}}
  })
  try{
    await p.locator('#sw-next-settings').click()
    const font=d.getByRole('slider',{name:'正文字号'})
    await font.fill('120')
    assert.deepEqual(await audit.evaluate(a=>a.read()),{calls:[],writes:[]})
    await entry.click()
    assert.ok(await info.isVisible())
    assert.deepEqual(await audit.evaluate(a=>a.read()),{calls:['SoftWetCompat-Sample','SoftWetCompat-Invalid'],writes:[]})
    assert.doesNotMatch(await info.innerText(),/PrivateToken|Bad|Twice|Invalid/)
    const row=info.locator('li')
    assert.match(await row.innerText(),/Sample 1.3.5 +已加载 · 页面与效果未知/)
    await p.evaluate(()=>{
      const session={[Symbol.for('soft-wet.compat.inspect.v1')]:()=>document.body.dataset.passage}
      Reflect.set(window,Symbol.for('soft-wet.compat.SoftWetCompat-Sample'),session)
    })
    for(const [code,label] of [['detached','未挂载'],['active','增强已生效'],['yielded','已让位'],
      ['shape','结构不匹配'],['conflict','发生冲突'],['PrivateToken','效果未知'],['waiting','尚未观察']] as const){
      await p.evaluate(code=>{document.body.dataset.passage=code},code)
      await row.filter({hasText:label}).waitFor()
      assert.doesNotMatch(await row.innerText(),/PrivateToken/)
    }
    assert.equal(await info.locator('.layout dd.current').count(),1)
    assert.ok(await info.evaluate(el=>{
      const ink=(selector:string)=>getComputedStyle(el.querySelector(selector)!).color
      return ink('dd')===ink('dt') && ink('.current')!==ink('.layout dd:not(.current)')
    }))
    const preview=await info.locator('dl div, h3:last-of-type, li, .report-note').evaluateAll(els=>els.map(el=>
      el.matches('div')?[...el.children].map(child=>child.textContent).join('  '):
      el.matches('h3')?'可选适配':el.textContent).join('\n'))
    await copy.click()
    assert.deepEqual((await audit.evaluate(a=>a.read())).writes,[preview])
    assert.match(preview,/商店  正在使用/)
    await audit.evaluate(a=>a.fail())
    await p.setViewportSize({width:320,height:270})
    await settle(p)
    await copy.click()
    const area=info.locator('textarea')
    assert.equal(await area.inputValue(),preview)
    assert.equal(await area.evaluate(el=>el instanceof HTMLTextAreaElement && el.selectionEnd-el.selectionStart),preview.length)
    await p.keyboard.press('Escape')
    assert.equal(await info.count(),0)
    assert.equal(await font.inputValue(),'120')
    assert.ok(await entry.evaluate(el=>el.matches(':focus')))
    await audit.evaluate(a=>a.missing())
    await entry.tap()
    assert.match(await info.innerText(),/无法读取加载清单/)
    assert.equal(await info.locator('li').count(),0)
    await close()
    await p.setViewportSize({width:1280,height:800})
    await p.goto(url+'?wardrobe')
    await p.locator('[data-swn-wardrobe-tools] [data-swn-original]').first().click()
    await open()
    assert.match(await info.locator('dl div').filter({hasText:'衣柜'}).innerText(),/已切回原版/)
    await close()
    console.log('PASS local report: explicit copy, exact preview, absent and invalid metadata, manual copy, original layout and draft')
  }finally{await audit.dispose()}
}
