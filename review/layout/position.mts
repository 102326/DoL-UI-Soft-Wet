import assert from 'node:assert/strict'
import type {Page} from 'playwright'

export async function checkPosition(p:Page,url:string){
  await p.goto(url)
  await p.locator('#passages[data-sw-next]').waitFor()
  const result=await p.evaluate(async()=>{
    const signal=(name:string)=>document.dispatchEvent(new Event(name))
    const frames=()=>new Promise<void>(done=>requestAnimationFrame(()=>requestAnimationFrame(()=>requestAnimationFrame(()=>done()))))
    const story=document.querySelector('#passages')!
    let page=story.querySelector<HTMLElement>('.passage')!
    document.documentElement.style.cssText='overflow-anchor:none;scroll-behavior:auto'
    page.id='passage-pier'
    const show=(start:number,remove=-1)=>{
      const items=[]
      for(let i=start;i<70;i++){
        if(i===remove)continue
        const row=document.createElement('p')
        row.style.cssText='margin:0;height:48px;line-height:36px'
        row.textContent='候船室，第 '+i+' 号座位。'
        row.dataset.row=String(i)
        items.push(row)
        if(i===22){
          const link=document.createElement('a')
          link.className='link-internal'
          link.dataset.passage='Pier'
          link.tabIndex=0
          link.textContent='查看班次'
          items.push(link)
        }
      }
      page.replaceChildren(...items)
    }
    const row=(n:number)=>page.querySelector<HTMLElement>('[data-row="'+n+'"]')!
    const y=(n:number)=>Math.round(row(n).getBoundingClientRect().y)
    show(0)
    await frames()
    page.querySelector('a')!.focus({preventScroll:true})
    window.scrollBy(0,y(20))
    await frames()
    const before=y(20)
    show(-5)
    await frames()
    const aligned=y(20),focused=document.activeElement?.textContent==='查看班次'
    const near=y(21)
    show(-9,20)
    await frames()
    const adjacent=y(21)
    signal(':passageinit')
    const next=document.createElement('div')
    next.id=page.id
    next.className='passage'
    page.replaceWith(next)
    page=next
    show(-14,20)
    window.scrollTo(0,0)
    signal(':passageend')
    await frames()
    const reload=y(21)
    show(-18,20)
    await Promise.resolve()
    window.dispatchEvent(new WheelEvent('wheel',{deltaY:90}))
    window.scrollBy(0,90)
    const intended=scrollY
    await frames()
    const manual=scrollY
    signal(':passageinit')
    page.id='passage-arrival'
    show(-19,20)
    window.scrollTo(0,0)
    signal(':passageend')
    await frames()
    return {before,aligned,focused,near,adjacent,reload,intended,manual,end:scrollY}
  })
  const {before,aligned,focused,near,adjacent,reload,intended,manual,end}=result
  assert.ok(Math.abs(before-aligned)<=1 && focused,JSON.stringify(result))
  assert.ok(Math.abs(near-adjacent)<=1 && Math.abs(near-reload)<=1,JSON.stringify(result))
  assert.equal(manual,intended)
  assert.equal(end,0)
  console.log('PASS same passage and inline redraw, active link, nearest paragraph, manual takeover and new location')
  await checkReflow(p)
}

async function checkReflow(p:Page){
  await p.setViewportSize({width:390,height:700})
  const result=await p.evaluate(async()=>{
    const page=document.querySelector<HTMLElement>('#passages > .passage')!
    const frames=async()=>{for(let i=0;i<6;i++)await new Promise(requestAnimationFrame)}
    const signal=(name:string)=>document.dispatchEvent(new Event(name))
    signal(':passageinit')
    page.id='passage-harbor'
    page.style.cssText='width:310px;max-width:100%;font:16px/1.6 sans-serif;transition:none'
    const intro=document.createElement('p')
    const prefix=document.createTextNode('潮水仍在上涨。')
    const note=document.createElement('a')
    note.textContent='潮汐表'
    note.href='#tides'
    intro.append(prefix,note,'。')
    const prose=document.createTextNode('沿着石阶下行，足音在空旷的候船厅里回响。'.repeat(16))
    const action=document.createElement('a')
    action.className='link-internal macro-link'
    action.dataset.passage='Quay'
    action.tabIndex=0
    action.textContent='前往岸边'
    const duplicate=action.cloneNode(true) as HTMLAnchorElement
    const tail=document.createElement('p')
    tail.textContent='远处传来船笛声。'.repeat(160)
    page.replaceChildren(intro,prose,document.createElement('br'),action,duplicate,tail)
    signal(':passageend')
    await frames()
    const char=(i:number)=>{
      const r=document.createRange()
      r.setStart(prose,i);r.setEnd(prose,i+1)
      return r.getBoundingClientRect()
    }
    duplicate.focus({preventScroll:true})
    window.scrollBy({top:char(137).top+2,behavior:'instant'})
    await frames()
    const offset=Array.from({length:prose.length},(_,i)=>i).find(i=>char(i).bottom>0)!
    const y=()=>char(offset).top
    const before=y()
    prefix.appendData('临时增开的航班已经靠岸。'.repeat(7))
    await frames()
    const nested=y()
    page.style.fontSize='20px'
    await frames()
    const font=y()
    page.style.fontSize='16px'
    await frames()
    const back=y()
    duplicate.remove()
    await frames()
    const wrongFocus=document.activeElement===action
    action.focus({preventScroll:true})
    await frames()
    action.replaceWith(action.cloneNode(true))
    await frames()
    const uniqueFocus=document.activeElement===page.querySelector('a[data-passage]')
    return {offset,before,nested,font,back,wrongFocus,uniqueFocus,inline:note.parentElement===intro}
  })
  const {offset,before,nested,font,back,wrongFocus,uniqueFocus,inline}=result
  assert.ok(offset>0 && [nested,font,back].every(top=>Math.abs(top-before)<=1),JSON.stringify(result))
  assert.ok(!wrongFocus && uniqueFocus && inline,JSON.stringify(result))
  console.log('PASS wrapped text growth and font reflow, ambiguous focus rejected on both sides of a redraw')
}
