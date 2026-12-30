import assert from 'node:assert/strict'
import type {Page} from 'playwright'

// Capture the widget before closing it. The native overlay removes its
// errors on dismissal, even when the Loader still holds the log entries.
export async function socialCheckpoint(p:Page,profile:'bundled'|'mixed'='mixed'){
  const offset=await p.evaluate(()=>Reflect.get(window,'modModLoadController').logRecordBeforeAnyLogHookRegister.length)
  return async()=>{
    const view=p.locator('#customOverlayContainer:not(.hidden) #customOverlay[data-overlay="social"]')
    await view.waitFor()
    const data=await view.evaluate((host,offset)=>{
      const entries:{message:string}[]=Reflect.get(window,'modModLoadController').logRecordBeforeAnyLogHookRegister.slice(offset)
      const signature='setup.loveAlias[T.npcData.nam] is not a function'
      const errors=[...host.querySelectorAll('.error')]
      return {errors:errors.length,added:entries.length,
        alias:entries.filter(e=>String(e.message).includes(signature)).length,
        widgetAlias:errors.filter(n=>[n.textContent,n.getAttribute('title'),n.getAttribute('aria-label'),
          n.closest('.error-view')?.textContent].some(s=>s?.includes(signature))).length,
        relation:errors.filter(n=>n.textContent?.includes('<<social>>')&&n.textContent.includes('<<relation-box>>')).length}
    },offset)
    // The bundled game can render the same error without mirroring it to
    // the Loader. Require the exact widget signature in that separate arm.
    const known=data.errors===1 && (profile==='bundled'?
      data.added===0 && data.widgetAlias===1 : data.alias===34)
    assert.ok(data.added===data.alias && data.errors===data.relation &&
      (data.alias===0 && data.errors===0 || known),
      'Unexpected social widget or log signature '+JSON.stringify(data))
    return data
  }
}
