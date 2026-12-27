import assert from 'node:assert/strict'
import type {Page} from 'playwright'

// Capture the widget before closing it. The native overlay removes its
// errors on dismissal, even when the Loader still holds the log entries.
export async function socialCheckpoint(p:Page){
  const offset=await p.evaluate(()=>Reflect.get(window,'modModLoadController').logRecordBeforeAnyLogHookRegister.length)
  return async()=>{
    const view=p.locator('#customOverlayContainer:not(.hidden) #customOverlay[data-overlay="social"]')
    await view.waitFor()
    const data=await view.evaluate((host,offset)=>{
      const entries:{message:string}[]=Reflect.get(window,'modModLoadController').logRecordBeforeAnyLogHookRegister.slice(offset)
      const signature='setup.loveAlias[T.npcData.nam] is not a function'
      const errors=[...host.querySelectorAll('.error')].map(n=>n.textContent??'')
      return {errors:errors.length,added:entries.length,
        alias:entries.filter(e=>String(e.message).includes(signature)).length,
        relation:errors.filter(text=>text.includes('<<social>>')&&text.includes('<<relation-box>>')).length}
    },offset)
    assert.ok(data.added===data.alias && data.errors===data.relation &&
      (data.alias===0 && data.errors===0 || data.alias===34 && data.errors===1),
      'Unexpected social widget or log signature '+JSON.stringify(data))
    return data
  }
}
