import assert from 'node:assert/strict'
import type {Page,Locator} from 'playwright'

// A tap can enqueue even a zero-delay hint just before the row is
// replaced. A desktop hover already has a mounted popup.
export async function selectHint(p:Page,target:Locator,hover:boolean){
  await target.scrollIntoViewIfNeeded()
  const state=await target.evaluateHandle(n=>{
    const $=Reflect.get(window,'jQuery')
    const bindings=()=>($._data(window,'events')?.resize??[]).filter((r:{namespace:string})=>r.namespace==='tooltip')
    const sentinel=()=>{}
    const retained=()=>bindings().some((b:{handler:unknown})=>b.handler===sentinel)
    const remove=()=>$(window).off('resize.tooltip',sentinel)
    let initial=-1,remaining=-1,intact=false
    const anchor=$(n)
    let enters=0,clicks=0
    const observe=new AbortController()
    // Bracket the root capture handler. A later mouseleave on a *new*
    // icon can make the native game clear the whole tooltip namespace.
    n.addEventListener('mouseover',()=>{
      if(enters++===0){
        initial=bindings().length
        $(window).on('resize.tooltip',sentinel)
      }
    },{capture:true,signal:observe.signal})
    n.addEventListener('click',()=>{
      clicks++
      intact=retained()
      remove()
      remaining=bindings().length
    },{capture:true,signal:observe.signal})
    return {n,stop:()=>{observe.abort();remove()},read:()=>({
      initial,remaining,intact,attached:n.isConnected,enters,clicks,bindings:bindings().length,retained:retained(),
      popup:!!anchor.data('tooltip-instance'),visible:document.querySelectorAll('.tooltip-popup').length
    })}
  })
  try{
    if(hover){
      await target.hover()
      await p.waitForFunction(s=>s.read().popup,state).catch(async error=>{
        const previous=await state.evaluate(s=>s.read())
        const now=await target.evaluate((n,s)=>({same:n===s.n,hover:n.matches(':hover'),
          active:!!Reflect.get(window,'jQuery')(n).data('tooltip-settings')}),state)
        throw Error('Missing original hover '+JSON.stringify({previous,now}),{cause:error})
      })
      const active=await state.evaluate(s=>s.read())
      assert.ok(active.visible&&active.attached&&active.retained&&active.bindings>=active.initial+2,JSON.stringify(active))
      await target.click()
      // Re-entering this passage can otherwise hover the new meter at
      // the old pointer location before the tap observer is installed.
      await p.mouse.move(1,1)
    }else await target.tap()
    await p.locator('#clothes-list[data-swn-shop=split]').waitFor()
    // A purely synchronous hide can pass before the obsolete timeout fires.
    await p.waitForTimeout(820)
    const result=await state.evaluate(s=>s.read())
    assert.ok(result.enters>0&&result.clicks===1&&!result.attached,
      'Expected the original hint target and one native selection '+JSON.stringify({hover,...result}))
    assert.ok(result.intact&&result.remaining===result.initial,'Other resize handlers at click '+JSON.stringify(result))
    assert.ok(result.bindings<=result.initial&&!result.popup&&!result.visible,
      'Retained shop tooltip after redraw '+JSON.stringify(result))
  }finally{
    await state.evaluate(s=>s.stop())
    await state.dispose()
  }
}

// The desk has no tooltip plug-in. Supply just its per-node state while
// toggling the real shop module, including a change of owner after hover.
export async function checkHintGuards(p:Page,url:string){
  await p.goto(url+'?shop')
  const original=p.locator('#shop-pagination').getByRole('button',{name:'原始布局'})
  await original.click()
  const probe=await p.evaluateHandle(()=>{
    const previous=Reflect.get(window,'jQuery')
    const state=new WeakMap<Element,Record<string,unknown>>()
    let hits=0
    const api=(node:Element)=>{
      const data=state.get(node)
      if(!data)return previous(node)
      return {data:(key:string)=>data[key],tooltip:(op:string)=>{if(op==='hide')hits++}}
    }
    api.fn={tooltip:()=>{}}
    Reflect.set(window,'jQuery',api)
    return {restore(){Reflect.set(window,'jQuery',previous)},check(){
      const body=document.querySelector('#shop-list-pages .clothing-item > .clothing-body')!
      const values=[]
      for(const mode of ['valid','external','reassigned','child','shape','unbound','missing']){
        const traits=document.createElement('div')
        traits.className='clothing-traits'
        traits.innerHTML='<span class="noDivider" tooltip-settings="" tooltip=""><img class="clothing-trait" alt=""></span>'
        const span=traits.firstElementChild!,icon=span.firstElementChild!
        if(mode==='shape')icon.removeAttribute('class')
        if(mode==='external')traits.setAttribute('data-sf-owner','')
        if(mode==='child')icon.setAttribute('data-sw-owner','')
        state.set(span,{'tooltip-settings':mode!=='missing','tooltip-instance':true,
          resizeHandler:mode==='unbound'?undefined:()=>{}})
        body.append(traits)
        icon.dispatchEvent(new MouseEvent('mouseover',{bubbles:true}))
        if(mode==='reassigned')span.setAttribute('data-sw-owner','')
        icon.addEventListener('click',e=>e.stopPropagation(),{once:true})
        icon.dispatchEvent(new MouseEvent('click',{bubbles:true}))
        traits.remove()
        values.push(hits)
      }
      return values
    }}
  })
  try{
    await p.getByRole('button',{name:'紧凑布局',exact:true}).click()
    await original.waitFor()
    assert.deepEqual(await probe.evaluate(api=>api.check()),[1,1,1,1,1,1,1])
    await original.click()
    assert.deepEqual(await probe.evaluate(api=>api.check()),[1,1,1,1,1,1,1])
  }finally{
    await probe.evaluate(api=>api.restore())
    await probe.dispose()
  }
  console.log('PASS shop hints: missing handler, changed shape, foreign owner, transfer during hover and withdrawal')
}
