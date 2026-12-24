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
    const detailHover=()=>{
      const tip=document.querySelector('.tooltip-popup')
      if(!tip)return false
      const icon=document.querySelector('#clothes-list[data-swn-shop=split] > .clothing-details > .trait-description > span.noDivider[tooltip][tooltip-settings]:hover:has(> img.clothing-trait:only-child)')
      if(!icon || icon===n || !icon.getClientRects().length || $(icon).data('tooltip-instance')?.[0]!==tip)return false
      return bindings().some((b:{handler:unknown})=>b.handler===$(icon).data('resizeHandler'))
    }
    return {n,stop:()=>{observe.abort();remove()},read:()=>({detailHover:detailHover(),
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
    // A touch can leave a stationary pointer over the newly rendered
    // detail. Only its own live instance may contribute one new handler.
    const fresh=!hover && result.detailHover && result.visible===1 && result.bindings===result.initial+1
    assert.ok(!result.popup && (fresh || (!result.visible && result.bindings<=result.initial)),
      'Retained shop tooltip after redraw '+JSON.stringify(result))
  }finally{
    await state.evaluate(s=>s.stop())
    await state.dispose()
  }
}

// Hold a real detail popup across the start of a load. A removed
// .tooltip-popup alone cannot prove that its resize callback is gone.
export async function interruptHint(p:Page,restore:()=>Promise<void>){
  const icon=p.locator('#clothes-list > .clothing-details > .trait-description > span.noDivider[tooltip][tooltip-settings]:visible').first()
  await icon.hover()
  await p.waitForFunction(()=>document.querySelector('#clothes-list > .clothing-details > .trait-description > span[tooltip]:hover') &&
    document.querySelector('.tooltip-popup'))
  const probe=await icon.evaluateHandle(n=>{
    const $=Reflect.get(window,'jQuery')
    const own=$(n).data('resizeHandler')
    const popup=$(n).data('tooltip-instance')?.[0] as Element|undefined
    const other=()=>{}
    const has=(fn:unknown)=>($._data(window,'events')?.resize??[]).some(
      (r:{namespace:string;handler:unknown})=>r.namespace==='tooltip' && r.handler===fn)
    $(window).on('resize.tooltip',other)
    return {read:()=>[n.isConnected,!!popup?.isConnected,typeof own==='function'&&has(own),has(other)],
      stop:()=>{$(window).off('resize.tooltip',other)}}
  })
  try{
    assert.deepEqual(await probe.evaluate(s=>s.read()),[true,true,true,true])
    await restore()
    assert.deepEqual(await probe.evaluate(s=>s.read()),[false,false,false,true])
  }finally{
    await probe.evaluate(s=>s.stop())
    await probe.dispose()
    await p.mouse.move(1,1)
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
      const detail=document.querySelector('#clothes-list > .clothing-details')!
      const values=[]
      for(const region of [body,detail])for(const mode of ['valid','external','reassigned','child','shape','unbound','missing']){
        const traits=document.createElement('div')
        traits.className=region===body?'clothing-traits':'trait-description'
        traits.innerHTML='<span class="noDivider" tooltip-settings="" tooltip=""><img class="clothing-trait" alt=""></span>'
        const span=traits.firstElementChild!,icon=span.firstElementChild!
        if(mode==='shape')icon.removeAttribute('class')
        if(mode==='external')traits.setAttribute('data-sf-owner','')
        if(mode==='child')icon.setAttribute('data-sw-owner','')
        state.set(span,{'tooltip-settings':mode!=='missing','tooltip-instance':true,
          resizeHandler:mode==='unbound'?undefined:()=>{}})
        region.append(traits)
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
    assert.deepEqual(await probe.evaluate(api=>api.check()),[1,1,1,1,1,1,1,2,2,2,2,2,2,2])
    await original.click()
    assert.deepEqual(await probe.evaluate(api=>api.check()),Array(14).fill(2))
  }finally{
    await probe.evaluate(api=>api.restore())
    await probe.dispose()
  }
  console.log('PASS shop hints: missing handler, changed shape, foreign owner, transfer during hover and withdrawal')
}
