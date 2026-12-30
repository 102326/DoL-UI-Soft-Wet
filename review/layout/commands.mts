import assert from 'node:assert/strict'
import type {Page} from 'playwright'
import {settle} from './desk-settings.mts'

export async function checkCommands(page:Page,url:string){
  await page.goto(url)
  await page.locator('#passages[data-sw-next]').waitFor()
  const panel=page.getByRole('dialog',{name:'界面设置'})
  const open=async()=>{
    await page.locator('.grip').tap()
    await page.locator('#shortcuts').getByText('界面设置').tap()
    await panel.waitFor()
  }
  const edit=async(save:boolean)=>{
    await open()
    await panel.getByRole('button',{name:'快捷工具'}).tap()
    await panel.getByRole('switch',{name:'正文指令区'}).tap()
    await panel.getByRole('button',{name:save?'保存':'放弃更改',exact:true}).tap()
    await panel.waitFor({state:'hidden'})
    await settle(page)
  }
  for(const [count,width,height,font,controls] of [
    [3,1280,700,100,100],[8,390,700,120,120],[22,360,700,150,140],[8,764,429,100,100],[3,412,700,50,85]
  ] as const){
    await page.setViewportSize({width,height})
    const sample=await page.evaluateHandle(count=>{
      const passage=document.querySelector<HTMLElement>('.passage:not(.passage-out)')!
      document.dispatchEvent(new Event(':passageinit'))
      passage.id='passage-bedroom'
      const body=document.createElement('div')
      body.id='passage-content'
      const hits:number[]=[]
      function link(id:number){
        const a=document.createElement('a')
        a.className='link-internal macro-link'
        a.setAttribute('role','link')
        a.tabIndex=0
        a.dataset.passage='Dock '+id
        a.textContent='('+(id%10)+') '+(id===2?'沿东岸栈道逐一核对新航标的位置和记录，再沿着堤岸走回候船厅 (0:25)':'查看航班 '+id)
        a.addEventListener('click',()=>hits.push(id))
        a.addEventListener('keydown',e=>{if(e.key==='Enter')hits.push(id)})
        return a
      }
      const br=()=>document.createElement('br')
      const inline=link(0),nested=link(-1),foreign=link(-2),disabled=link(-3)
      const aside=document.createElement('p')
      aside.append('查看',nested,'，或等下一班。')
      foreign.dataset.sfOwner='station'
      disabled.setAttribute('aria-disabled','true')
      body.append('潮水已经退去。',aside,br(),'你可以',inline,'。',br(),foreign,br(),disabled,br())
      const links=[]
      for(let i=1;i<=count;i++){
        const a=link(i)
        if(i===1){
          const img=document.createElement('img')
          img.className='icon'
          img.src='data:image/svg+xml,%3Csvg xmlns="http://www.w3.org/2000/svg" width="24" height="24"/%3E'
          const hook=document.createElement('div')
          hook.hidden=true
          hook.append('\n',' ','\t')
          body.append(hook,img,' ')
        }
        body.append(a,br())
        links.push(a)
      }
      passage.replaceChildren(body)
      const children=[...body.childNodes]
      document.dispatchEvent(new Event(':passageend'))
      return {body,hits,children,links,inline,nested,foreign,disabled,passage}
    },count)
    await settle(page)
    await open()
    await panel.getByRole('slider',{name:'正文字号'}).fill(String(font))
    await panel.getByRole('slider',{name:'按钮大小'}).fill(String(controls))
    const save=panel.getByRole('button',{name:'保存',exact:true})
    if(await save.isEnabled())await save.tap()
    else await page.keyboard.press('Escape')
    await panel.waitFor({state:'hidden'})
    await settle(page)
    const marked=page.locator('#passage-content > a[data-swn-choice]')
    assert.equal(await marked.count(),count)
    assert.ok(await sample.evaluate(({body,links,children,inline,nested,foreign,disabled})=>{
      return children.length===body.childNodes.length && children.every((n,i)=>body.childNodes[i]===n) &&
        [inline,nested,foreign,disabled].every(n=>!n.hasAttribute('data-swn-choice') && getComputedStyle(n).display==='inline') &&
        links.every(n=>!n.childElementCount && n.parentElement===body)
    }))
    const target=marked.nth(1)
    const {gap,heightDiff,scale}=await marked.first().evaluate(a=>{
      const icon=a.previousElementSibling!.getBoundingClientRect()
      const text=document.createRange()
      text.selectNodeContents(a)
      const first=text.getClientRects()[0]!
      return {gap:first.left-icon.right,heightDiff:Math.abs(first.top+first.height/2-icon.top-icon.height/2),
        scale:parseFloat(getComputedStyle(a).fontSize)}
    })
    assert.ok(gap>=4 && gap<=12 && heightDiff<2,'Icon must clear and follow the native hotkey '+[gap,heightDiff])
    assert.ok(Math.abs(scale-16*controls/100)<.01,'Use the saved control size')
    await target.tap()
    await target.press('Enter')
    assert.deepEqual(await sample.evaluate(s=>s.hits),[2,2])
    for(const i of [0,1,count-1]){
      const n=marked.nth(i)
      await n.evaluate(n=>n.scrollIntoView({block:'center',behavior:'instant'}))
      await settle(page)
      const ok=await n.evaluate(n=>{
        const r=n.getBoundingClientRect()
        return r.height>=44 && r.width>=44 && r.left>=0 && r.right<=innerWidth+1 &&
          n.scrollWidth<=n.clientWidth+1 && [8,r.width/2,r.width-8].every(x=>n.contains(document.elementFromPoint(r.x+x,r.top+r.height/2)))
      })
      assert.ok(ok,'command clipped or covered '+[width,i])
    }
    const extra=await sample.evaluateHandle(({links})=>{
      const note=document.createTextNode('临时提示')
      links[1]!.after(note)
      return note
    })
    await settle(page)
    assert.equal(await marked.count(),count-1)
    assert.equal(await sample.evaluate(({links})=>getComputedStyle(links[1]!).display),'inline')
    assert.equal(await marked.first().getAttribute('data-swn-choice'),'single')
    await extra.evaluate(n=>n.remove())
    await extra.dispose()
    await settle(page)
    assert.equal(await marked.count(),count)
    assert.equal(await marked.first().getAttribute('data-swn-choice'),'start')
    assert.equal(await marked.last().getAttribute('data-swn-choice'),'end')
    if(width===390){
      const copy=await sample.evaluateHandle(({links})=>{
        const node=links[1]!.cloneNode(true) as HTMLAnchorElement
        node.setAttribute('aria-disabled','true')
        links[1]!.replaceWith(node)
        return node
      })
      await settle(page)
      assert.equal(await marked.count(),count-1,'A copied mark cannot promote a disabled replacement')
      assert.equal(await sample.evaluate(({links})=>links[1]!.hasAttribute('data-swn-choice')),false)
      await sample.evaluate(({links},copy)=>copy.replaceWith(links[1]!),copy)
      await copy.dispose()
      await settle(page)
      assert.equal(await marked.count(),count)
      await sample.evaluate(({passage})=>{passage.inert=true})
      await settle(page)
      assert.equal(await marked.count(),0)
      await sample.evaluate(({passage})=>{passage.inert=false})
      await settle(page)
      assert.equal(await marked.count(),count,'Opening and closing a native sheet must leave commands available')
      await edit(false)
      assert.equal(await marked.count(),count)
      assert.equal(await page.locator('#passages[data-sw-next-commands]').count(),1)
      await edit(true)
      assert.equal(await marked.count(),0)
      assert.equal(await page.locator('#passages[data-sw-next-commands]').count(),0)
      assert.equal(await page.locator('[data-swn-choice-icon]').count(),0)
      assert.equal(await page.locator('[data-swn-commands],style[data-swn-module=choicesEnabled]').count(),0)
      // Without the observer the simple 2.2 CSS target must still work
      // synchronously, including immediate withdrawal on a disabled row.
      const plain=await sample.evaluate(({links})=>{
        const a=links[2]!
        const display=()=>getComputedStyle(a).display
        const row=display(),height=a.getBoundingClientRect().height
        a.setAttribute('aria-disabled','true')
        const disabled=display()
        a.removeAttribute('aria-disabled')
        return {row,height,disabled}
      })
      assert.equal(plain.row,'inline-flex')
      assert.ok(plain.height>=44)
      assert.equal(plain.disabled,'inline')
      await edit(true)
      assert.equal(await marked.count(),count)
      assert.equal(await page.locator('#passages[data-sw-next-commands]').count(),1)
    }
    await sample.evaluate(()=>document.dispatchEvent(new Event(':passageinit')))
    await settle(page)
    assert.equal(await page.locator('[data-swn-choice],[data-swn-commands],[data-swn-choice-icon],style[data-swn-command-insets]').count(),0)
    await sample.dispose()
  }
  console.log('PASS original command nodes, inline exclusions, live boundaries, pointer, keyboard and withdrawal')
}
