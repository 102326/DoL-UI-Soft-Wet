import assert from 'node:assert/strict'
import type {Page} from 'playwright'
import {settle} from './desk-settings.mts'

type Part='head'|'upper'

// Only for the starting outfit and the synthetic stock in save-cycle.
// Time the native click, excluding driver round trips. The additional frame
// is an opportunity to paint, not a measurement of display scan-out.
export async function measureTurn(p:Page,slot:Part,mode:'controls'|'legacy'='controls'){
  const probe=await p.evaluateHandle(({slot,mode})=>{
    const group=document.querySelector<HTMLElement>('#wardrobeLinks')!
    const tab=slot==='upper'?'上装':'头饰'
    const word=slot==='upper'?'校服衬衫':'发卡'
    const targets=[...group.querySelectorAll<HTMLAnchorElement>(':scope > a')].filter(a=>a.textContent.trim()===tab)
    const link=targets[0]
    if(!link || targets.length!==1 || link.matches('.selected'))throw Error('Unexpected start for '+tab)
    const centre=(node:Element)=>{
      const r=node.getBoundingClientRect()
      const x=r.left+r.width/2,y=r.top+r.height/2
      if(r.width && r.height && node.contains(document.elementFromPoint(x,y)))return {x,y}
    }
    const point=centre(link)
    if(!point)throw Error('Blocked wardrobe part '+tab)
    const pane=document.querySelector<HTMLElement>('[data-swn-inventory]')!
    const list=document.getElementById('wardrobeList')!
    const prev=pane.querySelector('.swn-rack [data-piece]')
    const stop=new AbortController()
    let raf=0,first=0,clicks=0,empty=0,pressed=0
    const cancel=()=>{stop.abort();cancelAnimationFrame(raf);clearTimeout(expiry)}
    const expiry=setTimeout(cancel,5000)
    // Keep pointer-down as a separate clock. Focus on press can move work
    // before the native click, so check both ends of the interaction.
    document.addEventListener('pointerdown',e=>{
      if(e.target instanceof Node && link.contains(e.target))pressed=performance.now()
    },{capture:true,signal:stop.signal})
    const done=new Promise<null|{first:number;ready:number;shown:number;press:number;clicks:number;empty:number;replaced:boolean;
      renewed:boolean;focus:boolean;search:number;scroll:number}>((resolve)=>{
      stop.signal.onabort=()=>resolve(null)
      document.addEventListener('click',event=>{
        if(!(event.target instanceof Element) || !event.target.closest('#wardrobeLinks > a'))return
        clicks++
        if(clicks>1 || !link.contains(event.target))return
        const start=performance.now()
        const matches=()=>{
          // Keep this reference arm separate. Reading the entire page
          // can force layout and match an unrelated piece of text.
          if(mode==='legacy')return document.body.innerText.includes(word)
          const rack=pane.querySelector('.swn-rack')
          if(!pane.isConnected || !rack?.querySelector('article,.swn-empty'))empty++
          if(!pane.isConnected || prev?.isConnected || !group.isConnected ||
            group.querySelector('a.selected')?.textContent.trim()!==tab ||
            Reflect.get(window,'SugarCube').State.variables.lastWardrobeSlot!==slot ||
            pane.querySelector('.swn-shelf-head strong')?.textContent.trim()!==tab)return false
          const row=pane.querySelector(slot==='upper'?'.swn-rack [data-piece]':'.swn-worn')
          const name=row?.querySelector(slot==='upper'?'.swn-name strong':'strong')
          const button=row?.querySelector<HTMLButtonElement>(slot==='upper'?'.swn-wear':'button:last-of-type')
          return name?.textContent.trim()===word && button && !button.disabled &&
            button.textContent.trim()===(slot==='upper'?'穿上':'脱掉') && !!centre(button)
        }
        const check=()=>{
          if(!first)first=performance.now()-start
          if(!matches()){raf=requestAnimationFrame(check);return}
          const ready=performance.now()-start
          raf=requestAnimationFrame(()=>{
            const shown=performance.now()-start
            resolve({first,ready,shown,press:pressed?shown+start-pressed:0,clicks,empty,replaced:!list.isConnected,renewed:!link.isConnected,
              focus:group.querySelector('a.selected')===document.activeElement,
              search:pane.querySelector('.swn-find')!.getBoundingClientRect().top,scroll:scrollY})
            cancel()
          })
        }
        raf=requestAnimationFrame(check)
      },{capture:true,signal:stop.signal})
    })
    return {point,done,cancel,android:/Android/.test(navigator.userAgent)}
  },{slot,mode})
  try{
    const {point:{x,y},android}=await probe.evaluate(v=>({point:v.point,android:v.android}))
    if(android)await p.touchscreen.tap(x,y)
    else await p.mouse.click(x,y)
    const result=await probe.evaluate(v=>v.done)
    assert.ok(result,'Wardrobe did not become actionable on '+slot)
    assert.equal(result.clicks,1)
    assert.ok(result.press>=result.shown,'Part activation missing pointer down')
    return {...result,slot}
  }finally{
    await probe.evaluate(v=>v.cancel())
    await probe.dispose()
  }
}

export async function checkPartTurns(p:Page){
  const before=await p.evaluate(()=>[document.querySelector('.swn-find')!.getBoundingClientRect().top,scrollY] as const)
  const samples=[]
  for(const slot of ['upper','head','upper','head'] as const){
    const s=await measureTurn(p,slot)
    assert.ok(s.renewed && s.focus && !s.empty && Math.abs(s.search-before[0])<=1 && Math.abs(s.scroll-before[1])<=1,
      'Part switch '+JSON.stringify(s))
    samples.push(Math.round(s.shown))
    await settle(p)
  }
  return samples
}
