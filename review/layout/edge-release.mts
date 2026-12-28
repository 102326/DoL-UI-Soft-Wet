import assert from 'node:assert/strict'
import type {Page} from 'playwright'

// In-place redraws can replace hidden native controls without a new
// passage, a focus change or even a resize. Keep the grip mounted.
export async function checkEdgeRelease(page:Page,url:string,withoutWeakRef=false){
  // Give only the test probe a weak reference in the fallback fixture.
  // The application must pick its fallback from the first render.
  if(withoutWeakRef)await page.addInitScript(()=>{
    Object.defineProperty(window,'__deskProbeRef',{value:WeakRef})
    Reflect.deleteProperty(window,'WeakRef')
  })
  await page.goto(url)
  await page.locator('.grip').waitFor()
  assert.equal(await page.evaluate(()=>typeof WeakRef),withoutWeakRef?'undefined':'function')
  const cdp=await page.context().newCDPSession(page)
  try{
    const sample=await page.evaluateHandle(async()=>{
      const frames=()=>new Promise<void>(done=>requestAnimationFrame(()=>requestAnimationFrame(()=>done())))
      const box=document.createElement('div')
      box.hidden=true
      document.querySelector('#passages .passage:not(.passage-out)')!.append(box)
      const button=document.createElement('button')
      box.append(button)
      let seen=0
      const original=ResizeObserver.prototype.observe
      try{
        ResizeObserver.prototype.observe=function(node,options){
          if(node===button)seen++
          original.call(this,node,options)
        }
        document.dispatchEvent(new Event(':passageend'))
        await frames()
      }finally{ResizeObserver.prototype.observe=original}
      box.replaceChildren(document.createElement('button'))
      const ProbeRef:WeakRefConstructor=Reflect.get(window,'__deskProbeRef')??WeakRef
      return {seen,old:new ProbeRef(button)}
    })
    try{
      assert.ok(await sample.evaluate(s=>s.seen>0),'the old control was observed')
      await page.evaluate(()=>new Promise<void>(done=>requestAnimationFrame(()=>requestAnimationFrame(()=>done()))))
      await cdp.send('HeapProfiler.collectGarbage')
      assert.ok(await sample.evaluate(s=>!s.old.deref()),'the grip released the old control during the same passage')
      assert.ok(await page.locator('.grip').isVisible())
    }finally{await sample.dispose()}
  }finally{await cdp.detach()}
}
