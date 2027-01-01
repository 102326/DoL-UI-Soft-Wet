import assert from 'node:assert/strict'
import {resolve} from 'node:path'
import type {Page} from 'playwright'
import {settle} from './desk-settings.mts'
import {checkTabMark} from './visual-style.mts'
import {checkFoldedGrip,checkFoldedMeters,checkMeterPaint,checkMeterVariants} from './status-meters.mts'

export async function appearanceNext(p:Page,url?:string){
  if(url)await p.goto(url)
  const d=p.getByRole('dialog',{name:'界面设置'})
  const open=async()=>{
    await p.locator('.grip').click()
    await p.locator('#shortcuts').getByText('界面设置').click()
    await d.waitFor()
    await d.evaluate(async n=>Promise.allSettled(n.getAnimations({subtree:true}).map(a=>a.finished)).then(()=>{}))
  }
  const button=(name:string)=>d.getByRole('button',{name,exact:true})
  const close=async(save:boolean)=>{
    if(save)await button('保存').click()
    else await p.keyboard.press('Escape')
    await d.waitFor({state:'hidden'})
    await settle(p)
  }
  const body=p.locator(url?'.passage':'#passage-bedroom > #passage-content')
  const text=()=>body.evaluate(n=>getComputedStyle(n).fontFamily)
  const width=()=>p.locator('#passages').evaluate(n=>n.getBoundingClientRect().width)
  const saved=()=>p.evaluate(()=>JSON.parse(localStorage.getItem('soft-wet.next.game.v1')??'{}'))
  const entry=button('字体与列宽')
  const name=d.getByLabel('本机字体名称')
  const scale=d.getByRole('slider',{name:'正文宽度'})
  const initial=await saved()
  const before=await text()
  const dbs=()=>p.evaluate(()=>indexedDB.databases().then(list=>list.map(d=>d.name).sort()))
  const stores=await dbs()
  const safe=async()=>assert.ok(await d.evaluate(dialog=>[dialog,...dialog.querySelectorAll('.fields,.body,.typeface,.position,nav')].every(n=>n.scrollWidth<=n.clientWidth+1)))
  await p.setViewportSize({width:390,height:700})
  await open()
  await entry.click()
  await name.fill('Arial')
  assert.match(await text(),/^"?Arial/)
  await name.fill('";display:none')
  assert.equal(await name.getAttribute('aria-invalid'),'true')
  assert.equal(await button('保存').isDisabled(),true)
  await name.fill('未知测试字体')
  assert.match(await text(),/system-ui/)
  await safe()
  await close(false)
  assert.equal(await text(),before)
  assert.deepEqual(await saved(),initial)
  await p.setViewportSize({width:1280,height:800})
  const old=await width()
  await open()
  await entry.click()
  await name.fill('Arial')
  await scale.fill('32')
  await d.getByRole('radio',{name:'居中',exact:true}).check()
  await safe()
  await close(true)
  assert.match(await text(),/^"?Arial/)
  assert.deepEqual(await dbs(),stores)
  assert.equal(await width(),512)
  const chosen=await saved()
  assert.deepEqual(chosen,{...initial,next2:{...initial.next2,fontName:'Arial',choiceAlign:'center',column:32}})
  if(url){
    await p.reload()
    await p.locator('#passages[data-sw-next]').waitFor()
    await body.evaluate(n=>{
      const a=document.createElement('a')
      a.className='link-internal macro-link'
      a.dataset.passage='Pier'
      a.role='link'
      a.tabIndex=0
      a.textContent='沿着栈桥往前走'
      n.append(document.createElement('br'),a,document.createElement('br'))
    })
  }
  const alignment=await body.evaluate(n=>{
    const box=n.getBoundingClientRect()
    const items=[...n.querySelectorAll(':scope > a[data-passage][role=link]')].filter(a=>
      !a.previousElementSibling?.matches('img.icon') && getComputedStyle(a).display==='inline-flex')
    return items.map(a=>{
      const range=document.createRange()
      range.selectNodeContents(a)
      const r=range.getBoundingClientRect()
      return Math.round(r.x+r.width/2-box.x-box.width/2)
    })
  })
  assert.ok(alignment.length && alignment.every(dx=>Math.abs(dx)<=2),JSON.stringify(alignment))
  if(!url){
    // In the Bedroom, settings and attitudes are standalone text. The
    // eight icon destinations should stay next to the original image.
    assert.equal(alignment.length,2)
    assert.equal(await body.locator(':scope > a[data-swn-choice]').count(),10)
    const pairs=await body.locator(':scope > img.icon + a[data-passage][role=link]').evaluateAll(links=>links.map(link=>{
      const icon=link.previousElementSibling!.getBoundingClientRect(),box=link.getBoundingClientRect()
      const text=document.createRange()
      text.selectNodeContents(link)
      const first=text.getClientRects()[0]!
      return first.left>=icon.right-1&&first.left-icon.right<12&&
        Math.abs(first.top+first.height/2-icon.top-icon.height/2)<2&&box.height>=44
    }))
    assert.ok(pairs.length===8&&pairs.every(Boolean),'Keep all icon links together at 32 rem '+JSON.stringify(pairs))
  }
  assert.equal(await body.locator('p a').evaluateAll(list=>list.some(n=>getComputedStyle(n).translate!=='none')),false)
  await open()
  await entry.click()
  await scale.press('End')
  assert.equal(await scale.getAttribute('aria-valuetext'),'铺满')
  assert.ok(await d.evaluate(dialog=>{
    const field=dialog.querySelector('.position')!,area=dialog.querySelector('.body')!
    return field.getBoundingClientRect().bottom<=area.getBoundingClientRect().bottom+1
  }))
  if(url)await d.screenshot({path:resolve('dist/desk-typography.png')})
  await close(true)
  assert.ok(await width()>old)
  await p.setViewportSize({width:320,height:505})
  await open()
  await entry.click()
  await safe()
  await button('返回排版').click()
  await button('恢复本页默认').click()
  await button('界面外观').click()
  const picker=d.locator('input[type=color]')
  for(const theme of ['墨线','松影','暮砂']){
    await d.getByText(theme,{exact:true}).click()
    for(const glass of [true,false]){
      await d.getByRole('switch',{name:'Acrylic 玻璃'}).setChecked(glass)
      for(const color of ['#ffffff','#0000ff','#00ff00','#ff0000','#000000']){
        await picker.fill(color)
        const contrast=await button('保存').evaluate(n=>{
          const canvas=document.createElement('canvas')
          canvas.width=canvas.height=1
          const ctx=canvas.getContext('2d')!
          function light(color:string){
            ctx.fillStyle=color
            ctx.fillRect(0,0,1,1)
            const channels=Array.from(ctx.getImageData(0,0,1,1).data).map(c=>c/255)
            return [.2126,.7152,.0722].reduce((s,f,i)=>{
              const v=channels[i]!
              return s+f*(v<=.04045?v/12.92:((v+.055)/1.055)**2.4)
            },.05)
          }
          const style=getComputedStyle(n)
          return light(style.backgroundColor)/light(style.color)
        })
        assert.ok(contrast>=4.5,JSON.stringify({theme,color,glass,contrast}))
      }
      const current=d.locator('nav button[aria-pressed=true]')
      await current.evaluate(async n=>{
        await Promise.allSettled(n.getAnimations().map(a=>a.finished))
      })
      await checkTabMark(current)
    }
  }
  await safe()
  await d.locator('.body').evaluate(n=>n.scrollTop=0)
  if(url)await d.screenshot({path:resolve('dist/desk-custom-color.png')})
  await close(true)
  const applied=await saved()
  assert.equal(applied.next2.customColor,'#000000')
  assert.equal(applied.next2.choiceAlign,'left')
  assert.equal(applied.next2.column,54)
  assert.notEqual(await p.locator('#passages').evaluate(n=>getComputedStyle(n).getPropertyValue('--swn-accent')),'#000000')
  await open()
  await button('界面外观').click()
  await d.getByText('松绿',{exact:true}).click()
  await close(true)
  assert.equal((await saved()).next2.customColor,'')
  assert.equal((await saved()).accent,'sage')
  console.log('PASS name preview, invalid and missing name, abort, no new DB, width, centered standalone options, reset and 30 save color combinations')
}

export async function checkCompactStats(p:Page){
  const toggle=p.locator('#ui-bar-toggle')
  const show=async()=>{
    if(await p.locator('#ui-bar.stowed').count())await toggle.click()
    await settle(p)
  }
  const meters=p.locator('#storyCaptionContent > #statmeters')
  const profile=()=>meters.evaluate(n=>({
    height:n.getBoundingClientRect().height,display:getComputedStyle(n).display,
    labels:[...n.children].map(c=>c.textContent),overflow:n.scrollWidth>n.clientWidth+1
  }))
  const dialog=p.getByRole('dialog',{name:'界面设置'})
  await p.setViewportSize({width:1280,height:800})
  await show()
  const before=await profile()
  assert.equal(before.labels.length,10)
  assert.ok(before.height<=310,'Ten standard status rows must fit in 310 CSS pixels')
  await checkMeterPaint(p)
  await p.locator('#sw-next-settings').click()
  await dialog.getByRole('slider',{name:'正文字号'}).fill('150')
  await dialog.getByRole('slider',{name:'按钮大小'}).fill('140')
  await dialog.getByRole('button',{name:'快捷工具'}).click()
  await dialog.getByText('页面增强',{exact:true}).click()
  await dialog.getByRole('switch',{name:'侧栏紧凑状态条'}).check()
  await dialog.getByRole('button',{name:'保存',exact:true}).click()
  await dialog.waitFor({state:'hidden'})
  await settle(p)
  const compact=await profile()
  await checkMeterPaint(p)
  assert.deepEqual(compact.labels,before.labels)
  assert.equal(compact.display,'grid')
  assert.ok(compact.height<before.height,JSON.stringify([before.height,compact.height]))
  console.log('Stat meters before and after',before.height,compact.height)
  for(const [width,height] of [[390,700],[320,505],[360,720],[402,826],[412,850],[844,390]] as const){
    await p.setViewportSize({width,height})
    await show()
    if(width===390){
      const passage=p.locator('#passages > .passage:not(.passage-out)')
      assert.ok(await passage.evaluate(n=>n.hasAttribute('inert') && getComputedStyle(n).isolation==='isolate'))
      await toggle.click()
      await settle(p)
      assert.ok(await passage.evaluate(n=>!n.hasAttribute('inert') && getComputedStyle(n).isolation==='auto'))
      assert.ok(await toggle.evaluate(n=>{
        const rect=n.getBoundingClientRect()
        const footer=document.querySelector('#gameVersionDisplay2')!.getBoundingClientRect()
        return [rect.left+16,rect.right-16].every(x=>n.contains(document.elementFromPoint(x,footer.top+footer.height/2)))
      }),'fixed footer over the closed overview')
      await checkFoldedMeters(p,false)
      await checkFoldedGrip(p)
      await show()
    }else if(width===320){
      await toggle.click()
      await checkFoldedMeters(p,true)
      await checkFoldedGrip(p)
      await show()
    }
    const current=await profile()
    assert.deepEqual(current.labels,before.labels)
    assert.equal(current.overflow,false)
    const last=p.locator('#sw-next-settings,#sf-choose:visible').last()
    await last.scrollIntoViewIfNeeded()
    assert.ok(await last.evaluate(n=>{
      const r=n.getBoundingClientRect()
      return n.contains(document.elementFromPoint(r.left+r.width/2,r.top+r.height/2))
    }),String(width))
  }
  await checkMeterVariants(p)
}
