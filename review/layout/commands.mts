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
    if(width===360){
      const state=await sample.evaluate(async({body,links,passage,hits})=>{
        const frame=()=>new Promise<void>(ok=>requestAnimationFrame(()=>ok()))
        const first=links[0]!
        const grade=document.createElement('span')
        grade.className='green'
        grade.textContent='+ 测量'
        first.after(' | ',grade)
        const tail=document.createElement('div')
        tail.id='append'
        const hidden=document.createElement('div')
        hidden.id='afterLinkZone'
        hidden.style.display='none'
        const last=links.at(-1)!
        last.nextSibling!.remove()
        last.after(tail,hidden)
        const note=()=>grade.hasAttribute('data-swn-choice-note')
        const good=()=>last.hasAttribute('data-swn-choice')
        await frame()
        const present=note()&&good()
        const clicks=hits.length
        grade.click()
        grade.dataset.swOwner='agent'
        tail.textContent='临时提示'
        await frame()
        const released=!note()&&!good()&&hits.length===clicks
        tail.textContent=''
        delete grade.dataset.swOwner
        await frame()
        const restored=note()&&good()
        const old=first.dataset.passage!
        first.dataset.passage='History Lesson Focus'
        const second=document.createElement('span')
        second.className='red'
        second.textContent='+ 难度'
        const pipe=document.createTextNode(' | ')
        grade.after(pipe,second)
        await frame()
        const both=grade.dataset.swnChoiceNote==='stack'&&second.dataset.swnChoiceNote==='stack'&&
          grade.getBoundingClientRect().top>=first.getBoundingClientRect().bottom-1
        pipe.data=' 与 '
        await frame()
        const prose=!note()&&!first.hasAttribute('data-swn-choice')&&!second.hasAttribute('data-swn-choice-note')
        pipe.remove()
        second.remove()
        first.dataset.passage=old
        grade.textContent='- - 难度'
        await frame()
        const double=grade.dataset.swnChoiceNote==='long'&&first.hasAttribute('data-swn-choice')
        passage.dataset.passage='Estate Blackjack'
        const row=body.appendChild(document.createElement('div'))
        row.className='left'
        row.innerHTML='<div class="card"><span class="suit"></span></div>'
        const box=body.appendChild(document.createElement('div'))
        box.id='blackjackChoicesDiv'
        const actions=Array.from({length:4},(_,i)=>{
          const a=document.createElement('a')
          a.className='macro-link link-internal'
          a.tabIndex=0
          a.setAttribute('role','link')
          a.textContent='核对项目 '+i
          if(i<2)a.dataset.passage='Estate Blackjack'
          if(i)box.append(' | ')
          box.append(a)
          return a
        })
        const marked=()=>box.hasAttribute('data-swn-card-actions')
        await frame()
        const ready=marked()&&actions.every(n=>n.getClientRects().length===1&&n.getBoundingClientRect().height>=44)
        actions[1]!.setAttribute('aria-disabled','true')
        await frame()
        const disabled=!marked()
        actions[1]!.removeAttribute('aria-disabled')
        const text=document.createTextNode('提示')
        actions[2]!.after(text)
        await frame()
        const fallback=!marked()
        text.remove()
        await frame()
        const live=marked()&&actions.every((n,i)=>box.children[i]===n)
        return {present,released,restored,both,prose,double,ready,disabled,fallback,live}
      })
      assert.deepEqual(state,{present:true,released:true,restored:true,both:true,prose:true,double:true,
        ready:true,disabled:true,fallback:true,live:true})
      await edit(true)
      assert.equal(await page.locator('[data-swn-choice-note],[data-swn-card-actions]').count(),0)
      await edit(true)
      assert.equal(await page.locator('[data-swn-choice-note],[data-swn-card-actions]').count(),2)
      await sample.evaluate(({passage})=>delete passage.dataset.passage)
    }
    await sample.evaluate(()=>document.dispatchEvent(new Event(':passageinit')))
    await settle(page)
    assert.equal(await page.locator('[data-swn-choice],[data-swn-commands],[data-swn-choice-icon],style[data-swn-command-insets]').count(),0)
    await sample.dispose()
  }
  console.log('PASS original command nodes, inline exclusions, live boundaries, pointer, keyboard and withdrawal')
  await checkIncludedProse(page)
  await checkVenues(page)
}

async function checkIncludedProse(page:Page){
  for(const mode of ['native','renamed','mismatch','foreign','panel','busy','mixed','hidden','deeper','competing']){
    const scene=await page.evaluateHandle(mode=>{
      const scene=document.querySelector<HTMLElement>('.passage:not(.passage-out)')!
      document.dispatchEvent(new Event(':passageinit'))
      scene.innerHTML='<div id="passage-header"></div><div id="passage-content">'+
        '<div id="passage-content">天色渐亮。<br><a class="link-internal macro-link" tabindex="0" '+
        'role="link" data-passage="Pier">前往码头</a><br></div>'+
        '<div id="append"></div><div id="afterLinkZone"></div></div><div id="passage-footer"></div>'
      const outer=scene.children[1] as HTMLElement,inner=outer.firstElementChild as HTMLElement
      const link=inner.querySelector('a')!
      if(mode==='renamed'){
        outer.id=inner.id='passage-tide'
        outer.lastElementChild!.id='shore'
        outer.prepend(outer.lastElementChild!)
      }
      if(mode==='mismatch')inner.id='passage-test'
      if(mode==='competing')scene.append(outer.cloneNode(true))
      if(mode==='foreign')outer.dataset.sfOwner='partner'
      if(mode==='panel')inner.setAttribute('role','dialog')
      if(mode==='hidden')inner.hidden=true
      if(mode==='busy')outer.lastElementChild!.append(document.createElement('button'))
      if(mode==='mixed')outer.append(inner.cloneNode(true))
      if(mode==='deeper')inner.replaceChildren(inner.cloneNode(true))
      document.dispatchEvent(new Event(':passageend'))
      return {scene,outer,inner,link}
    },mode)
    await settle(page)
    const flags=await scene.evaluate(({scene,outer,inner,link})=>{
      const size=(el:Element)=>parseFloat(getComputedStyle(el).fontSize)
      return {marked:inner.hasAttribute('data-swn-prose'),choice:link.hasAttribute('data-swn-choice'),
        isolated:!outer.hasAttribute('data-swn-prose')&&size(outer)===size(scene)&&
          size(outer.lastElementChild!)===size(scene)&&size(scene.lastElementChild!)===size(scene),
        factor:size(inner)/size(outer)}
    })
    const live=mode==='native'||mode==='renamed'
    assert.deepEqual(flags,{marked:live,choice:live,isolated:true,factor:live ? .5 : 1},mode)
    await page.evaluate(()=>document.dispatchEvent(new Event(':passageinit')))
    await settle(page)
    assert.equal(await scene.evaluate(({scene})=>scene.querySelector('[data-swn-prose],[data-swn-choice]')===null),true)
    await scene.dispose()
  }
  console.log('PASS included prose: one scaled layer, unscaled slots, ambiguous and owned fallbacks, teardown')
}

// Neither a particular wrapper name nor a mod is required. A competing
// owner or a second possible body must leave the native link alone.
async function checkVenues(page:Page){
  await page.setViewportSize({width:390,height:700})
  for(const name of ['School Library Shop','School Pool Wardrobe','Museum Look around','Avery Cards Fetch',
    'Estate Cards Intro','Estate Cards Intro 2','Pharmacy','Lake Shore']){
    for(const mode of ['bare','wrapped','owned','ambiguous']){
      const el=await page.evaluateHandle(({name,mode})=>{
        const page=document.querySelector<HTMLElement>('.passage:not(.passage-out)')!
        document.dispatchEvent(new Event(':passageinit'))
        page.dataset.passage=name
        page.id='passage-'+name.toLowerCase().replaceAll(' ','-')
        page.replaceChildren()
        const body=mode==='bare'?page:page.appendChild(document.createElement('div'))
        if(body!==page)body.id='passage-test-body'
        if(mode==='owned')body.dataset.swOwner='example'
        body.append(document.createElement('br'))
        if(name==='School Library Shop'){
          body.insertAdjacentHTML('beforeend','<div id="clothingShop-div" class="main-shop-div"><div id="tryonstats-div"></div>'+
            '<img class="icon"><a class="link-internal macro-link" role="link" tabindex="0">货架</a><br></div>')
        }else if(name==='Lake Shore'){
          body.insertAdjacentHTML('beforeend','<span class="icon-container icon infront"><span><img class="icon"></span></span>'+
            '<span class="water-outdoor-day"><img class="icon"></span>'+
            '<a class="link-internal macro-link" role="link" tabindex="0" data-passage="Lake Waterfall">步行</a><br>')
        }else if(name.startsWith('Estate Cards Intro')||name==='Pharmacy'){
          const shop=name==='Pharmacy'
          const dest=shop?'Pharmacy Sale':name==='Estate Cards Intro'?'Estate Cards Intro 2':'Estate Blackjack'
          body.insertAdjacentHTML('beforeend',(shop?'':'<img class="icon infront">')+
            '<span class="clothes-red"><img class="icon"></span>'+
            '<a class="link-internal macro-link" role="link" tabindex="0" data-passage="'+dest+'">继续</a>'+
            (shop?'<span class="gold">10</span>':'<br>'))
        }else if(name==='Avery Cards Fetch'){
          body.insertAdjacentHTML('beforeend','<label><img class="icon">茶<input type="radio" class="macro-radiobutton" '+
            'name="radiobutton-avery-cardsdrinkavery"><span class="sub">偏好</span></label>')
        }else if(name==='School Pool Wardrobe'){
          body.insertAdjacentHTML('beforeend','<div id="wardrobeExits"></div><div id="wardrobeLinks"><a id="dynamic-1">柜台</a></div><div id="wardrobeList"></div>')
          body.querySelector('a')!.setAttribute('onclick','/* $lastWardrobeSlot */')
        }else{
          body.insertAdjacentHTML('beforeend','<details class="journal"><summary class="journal">馆藏</summary>'+
            '<div class="itemCollectible"><div class="item"><img class="icon"></div></div></details>')
        }
        if(mode==='ambiguous'){
          const copy=body.cloneNode(true) as HTMLElement
          copy.id='passage-other-body'
          page.append(copy)
        }
        document.dispatchEvent(new Event(':passageend'))
        return body.querySelector<HTMLElement>('a,summary,label')!
      },{name,mode})
      await settle(page)
      assert.equal(await el.evaluate(n=>getComputedStyle(n).minHeight==='44px'),mode==='wrapped'||mode==='bare',name+' '+mode)
      if((name.startsWith('Estate Cards Intro')||name==='Pharmacy'||name==='Lake Shore')&&mode==='wrapped'){
        const fallback=await el.evaluate(a=>{
          const icon=a.previousElementSibling!.querySelector('img')!
          const active=()=>getComputedStyle(a).minHeight==='44px'
          a.setAttribute('aria-disabled','true')
          const disabled=active()
          a.removeAttribute('aria-disabled')
          icon.dataset.sfOwner='other'
          const owned=active()
          delete icon.dataset.sfOwner
          const restored=active()
          icon.after(document.createElement('button'))
          return {disabled,owned,restored,extra:active()}
        })
        assert.deepEqual(fallback,{disabled:false,owned:false,restored:true,extra:false},name)
      }
      if(name==='Avery Cards Fetch'&&mode==='wrapped'){
        const fallback=await el.evaluate(n=>{
          const input=n.querySelector('input')!
          const active=()=>getComputedStyle(n).minHeight==='44px'
          input.disabled=true
          const disabled=active()
          input.disabled=false
          input.dataset.sfOwner='other'
          const owned=active()
          delete input.dataset.sfOwner
          const restored=active()
          n.append(document.createElement('button'))
          return {disabled,owned,restored,extra:active()}
        })
        assert.deepEqual(fallback,{disabled:false,owned:false,restored:true,extra:false})
      }
      await el.dispose()
    }
  }
  console.log('PASS venue targets on plain and wrapped pages, owner and ambiguous fallback')
}
