import assert from 'node:assert/strict'
import type {Page,Locator} from 'playwright'

// A tap can enqueue even a zero-delay hint just before the detail changes.
// A desktop hover already has a mounted popup.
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
    const pages=n.closest('#shop-list-pages'),row=n.closest('.clothing-item')
    const tools=document.querySelector('#clothes-list > .optionsBar')
    const categories=document.querySelector('#clothes-list > #shopCategories')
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
    // Following a touch, the browser can restore a desktop cursor to
    // its last coordinates. Require a *new* mouseover after the click,
    // and the live owner of both the actual popup and its resize callback.
    let next:Element|null=null
    document.addEventListener('mouseover',e=>{
      if(clicks)next=e.target instanceof Element?e.target.closest('[tooltip]'):null
    },{capture:true,signal:observe.signal})
    const currentHover=()=>{
      const tip=document.querySelector('.tooltip-popup')
      if(!tip || !next || next===n || !next.matches('[tooltip]:hover') || !next.getClientRects().length ||
        next.closest('[data-sf-owner],[data-sw-owner]') || $(next).data('tooltip-instance')?.[0]!==tip)return false
      const root='#clothes-list[data-swn-shop=split] > '
      const icon=root+'.clothing-details > .trait-description > span.noDivider[tooltip-settings]:has(> img.clothing-trait:only-child)'
      const meter=root+'#shop-list-pages .clothing-item.div-link > .clothing-body > :is(.clothing-integrity,.clothing-reveal,.clothing-warmth)'
      const handler=$(next).data('resizeHandler')
      return (next.matches(icon) || next.matches(meter)) && typeof handler==='function' &&
        bindings().some((b:{handler:unknown})=>b.handler===handler)
    }
    return {n,stop:()=>{observe.abort();remove()},read:()=>({currentHover:currentHover(),
      initial,remaining,intact,attached:n.isConnected,enters,clicks,bindings:bindings().length,retained:retained(),
      stable:!!(pages?.isConnected && row?.hasAttribute('data-swn-chosen') && tools?.isConnected && categories?.isConnected),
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
    assert.ok(result.enters>0&&result.clicks===1&&result.attached&&result.stable,
      'Expected the original hint target and one native selection '+JSON.stringify({hover,...result}))
    assert.ok(result.intact&&result.remaining===result.initial,'Other resize handlers at click '+JSON.stringify(result))
    const fresh=!hover && result.currentHover && result.visible===1 && result.bindings===result.initial+1
    assert.ok(!result.popup && (fresh || (!result.visible && result.bindings<=result.initial)),
      'Retained shop tooltip after redraw '+JSON.stringify(result))
    if(fresh){
      await p.mouse.move(1,1)
      await p.waitForFunction(s=>{
        const r=s.read()
        return !r.popup && !r.visible && r.bindings<=r.initial
      },state)
    }
  }finally{
    await state.evaluate(s=>s.stop())
    await state.dispose()
  }
}

// Hold a real detail popup across the start of a load. A removed
// .tooltip-popup alone cannot prove that its resize callback is gone.
const detailTargets={
  icon:'.trait-description > span.noDivider[tooltip][tooltip-settings]',
  caption:'.trait-description > div > span.tooltip-anchor[tooltip]',
  warmth:'.warmth-scale-container > img.warmth-indicator[tooltip]'
}
export async function interruptHint(p:Page,kind:keyof typeof detailTargets,restore:()=>Promise<void>){
  const target=p.locator('#clothes-list > .clothing-details > '+detailTargets[kind]+':visible').first()
  await target.hover()
  const handle=await target.elementHandle()
  assert.ok(handle)
  try{
    await p.waitForFunction(n=>n.matches(':hover') &&
      !!Reflect.get(window,'jQuery')(n).data('tooltip-instance')?.[0]?.isConnected,handle)
  }finally{await handle.dispose()}
  const probe=await target.evaluateHandle(n=>{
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
      const values:string[]=[]
      for(const kind of ['row','detail','caption']){
        const modes=['valid','external','reassigned','child','shape','unbound','missing']
        if(kind==='caption')modes.push('action','parent','markup')
        for(const mode of modes){
          const traits=document.createElement('div')
          traits.className=kind==='row'?'clothing-traits':'trait-description'
          traits.innerHTML='<span class="noDivider" tooltip-settings="" tooltip=""><img class="clothing-trait" alt=""></span>'+
            (kind==='caption'?'<br><div><span class="tooltip-anchor" tooltip="">说明</span></div>':'')
          const span=traits.firstElementChild!,icon=span.firstElementChild!
          const anchor=kind==='caption'?traits.querySelector('.tooltip-anchor')!:span
          const hit=kind==='caption'?anchor:icon
          if(mode==='shape')icon.removeAttribute('class')
          if(mode==='external')traits.setAttribute('data-sf-owner','')
          if(mode==='child')icon.setAttribute('data-sw-owner','')
          if(mode==='action')anchor.setAttribute('role','button')
          if(mode==='parent')traits.querySelector('br')!.remove()
          if(mode==='markup')anchor.append(document.createElement('button'))
          state.set(anchor,{'tooltip-settings':mode!=='missing','tooltip-instance':true,
            resizeHandler:mode==='unbound'?undefined:()=>{}})
          const before=hits
          const region=kind==='row'?body:detail
          region.append(traits)
          hit.dispatchEvent(new MouseEvent('mouseover',{bubbles:true}))
          if(mode==='reassigned')anchor.setAttribute('data-sw-owner','')
          hit.addEventListener('click',e=>e.stopPropagation(),{once:true})
          hit.dispatchEvent(new MouseEvent('click',{bubbles:true}))
          traits.remove()
          if(hits!==before)values.push([kind,mode,hits-before].join('/'))
        }
      }
      return values
    }}
  })
  try{
    await p.getByRole('button',{name:'紧凑布局',exact:true}).click()
    await original.waitFor()
    assert.deepEqual(await probe.evaluate(api=>api.check()),['row/valid/1','detail/valid/1','caption/valid/1'])
    await original.click()
    assert.deepEqual(await probe.evaluate(api=>api.check()),[])
  }finally{
    await probe.evaluate(api=>api.restore())
    await probe.dispose()
  }
  console.log('PASS shop hints: row, detail, caption, missing handler, changed shape, foreign owner, transfer during hover and withdrawal')
}
