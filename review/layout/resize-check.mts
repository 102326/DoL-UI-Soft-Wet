import assert from 'node:assert/strict'
import type {Page} from 'playwright'

// Chromium can report an undelivered ResizeObserver notification on window
// without Playwright emitting pageerror. Thalia may also open a blocking
// alert. Observe the original event without cancelling it.
export async function watchResizeErrors(page:Page){
  const observed=await page.evaluateHandle(()=>{
    const errors:string[]=[]
    const listen=(e:ErrorEvent)=>{
      if(e.message?.includes('ResizeObserver')){
        const passage=document.querySelector('.passage:not(.passage-out)')?.id??''
        errors.push(passage+' '+innerWidth+'×'+innerHeight+' '+e.message)
      }
    }
    window.addEventListener('error',listen,true)
    return ()=>{window.removeEventListener('error',listen,true);return errors}
  })
  return async ()=>{
    const errors=await observed.evaluate(stop=>stop())
    await observed.dispose()
    assert.deepEqual(errors,[])
  }
}
