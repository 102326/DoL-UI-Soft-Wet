import assert from 'node:assert/strict'
import type {Page,Locator} from 'playwright'

// Use an actual meter twice. A tap can enqueue a hint just before the
// widget replaces the row. A desktop hover already has a mounted popup.
export async function selectMeter(p:Page,row:Locator,hover:boolean){
  const meter=row.locator('.clothing-integrity[tooltip]')
  const state=await meter.evaluateHandle(n=>{
    const $=Reflect.get(window,'jQuery')
    const bindings=()=>($._data(window,'events')?.resize??[]).filter((r:{namespace:string})=>r.namespace==='tooltip')
    const initial=bindings().length
    const anchor=$(n)
    let enters=0,clicks=0
    const observe=new AbortController()
    n.addEventListener('mouseover',()=>enters++,{signal:observe.signal})
    n.addEventListener('click',()=>clicks++,{signal:observe.signal})
    return {initial,stop:()=>observe.abort(),read:()=>({
      attached:n.isConnected,enters,clicks,bindings:bindings().length,
      popup:!!anchor.data('tooltip-instance'),visible:document.querySelectorAll('.tooltip-popup').length
    })}
  })
  try{
    if(hover){
      await meter.hover()
      await p.waitForFunction(s=>s.read().popup,state)
      const active=await state.evaluate(s=>s.read())
      assert.ok(active.visible&&active.attached&&active.bindings>0)
      await meter.click()
      // Re-entering this passage can otherwise hover the new meter at
      // the old pointer location before the tap observer is installed.
      await p.mouse.move(1,1)
    }else await meter.tap()
    await p.locator('#clothes-list[data-swn-shop=split]').waitFor()
    // A purely synchronous hide can pass before the obsolete timeout fires.
    await p.waitForTimeout(820)
    const result=await state.evaluate(s=>({initial:s.initial,...s.read()}))
    assert.ok(result.enters>0&&result.clicks===1&&!result.attached,
      'Expected the original meter and one native selection '+JSON.stringify({hover,...result}))
    assert.ok(result.bindings<=result.initial&&!result.popup&&!result.visible,
      'Retained shop tooltip '+JSON.stringify(result))
  }finally{
    await state.evaluate(s=>s.stop())
    await state.dispose()
  }
}
