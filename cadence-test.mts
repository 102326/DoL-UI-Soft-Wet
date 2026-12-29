import assert from 'node:assert/strict'
import {resolve} from 'node:path'
import type {Browser} from 'playwright'
import type {mountGraphic} from './host/graphics'

// Exercise the built Host with synthetic frame opportunities. This measures
// dispatch decisions, not presentation, hardware refresh rate or GPU cost.
export async function checkCadence(browser:Browser,dist:string){
  const page=await browser.newPage({offline:true})
  try{
    await page.setContent('<main style="width:40px;height:20px"></main>')
    await page.addScriptTag({path:resolve(dist,'host.js')})
    const result=await page.evaluate(()=>{
      const mount:typeof mountGraphic=Reflect.get(window,'StoneFreeNext').mountGraphic
      const slot=document.querySelector('main')!
      const queue=new Map<number,FrameRequestCallback>()
      let seq=0,active=0
      // 0 is a valid request id. Keep cancellation visible even on wrap.
      window.requestAnimationFrame=fn=>{queue.set(seq,fn);return seq++}
      window.cancelAnimationFrame=id=>{queue.delete(id)}
      let observer=(_v:boolean)=>{}
      const media=Object.assign(new EventTarget(),{matches:false})
      Reflect.set(window,'matchMedia',()=>media)
      Reflect.set(window,'ResizeObserver',class{
        observe(){active++}
        disconnect(){active--}
      })
      Reflect.set(window,'IntersectionObserver',class{
        constructor(notify:(entries:{isIntersecting:boolean}[])=>void){
          observer=v=>notify([{isIntersecting:v}])
        }
        observe(){active++;observer(true)}
        disconnect(){active--}
      })
      const offer=(time:number)=>{
        const batch=[...queue.values()]
        queue.clear()
        for(const run of batch)run(time)
        return batch.length
      }
      const measure=(fps:number|undefined,segments:number[],jitter=false)=>{
        let peak=0,count=0,maxPending=0,now=0
        const handle=mount(slot,()=>({draw(){count++}}),()=>now/1000,fps)!
        offer(0)
        const counts=[]
        for(const hz of segments){
          const start=count
          for(let i=1;i<=hz;i++){
            const before=count
            offer(now+i*1000/hz+(jitter && i<hz ? .64*Math.sin(i*1.13) : 0))
            peak=Math.max(peak,count-before)
            maxPending=Math.max(maxPending,queue.size)
          }
          counts.push(count-start)
          now+=1000
        }
        handle.release()
        return {counts,peak,maxPending}
      }
      let calls=0,closed=0
      const handle=mount(slot,()=>({draw(){calls++},release(){closed++}}),()=>0)!
      const states:number[][]=[]
      const note=()=>states.push([calls,queue.size])
      handle.suspend(true)
      note()
      handle.suspend(false)
      offer(0);offer(6);note()
      offer(3507);offer(3510);note()
      handle.pause(true);offer(3511);note()
      handle.pause(false);offer(3512);note()
      observer(false);offer(3550);note()
      observer(true);offer(3551);note()
      media.matches=true;media.dispatchEvent(new Event('change'));offer(3552);note()
      media.matches=false;media.dispatchEvent(new Event('change'));offer(3553);note()
      Object.defineProperty(document,'hidden',{value:true,configurable:true})
      document.dispatchEvent(new Event('visibilitychange'));offer(5000);note()
      Object.defineProperty(document,'hidden',{value:false})
      document.dispatchEvent(new Event('visibilitychange'));offer(12345);offer(12348);note()
      slot.querySelector('canvas')!.dispatchEvent(new Event('contextlost'))
      handle.invalidate();handle.release();offer(13000);note()
      const matrix=[60,90,120,144].map(hz=>[undefined,60,120,144,Infinity].map(fps=>measure(fps,Array(10).fill(hz))))
      const changes=measure(60,[144,60,90,120,60,144],true)
      let draws=0
      const nested=mount(slot,()=>({draw(){if(++draws===1)nested.invalidate()}}),()=>0,Infinity)!
      offer(0)
      const pending=queue.size
      offer(1);nested.release()
      return {matrix,states,changes,closed,draws,pending,active,frames:queue.size,canvases:slot.childElementCount}
    })
    const totals=result.matrix.map(row=>row.map(cell=>cell.counts.reduce((a,b)=>a+b,0)))
    assert.deepEqual(totals,[60,90,120,144].map(hz=>[30,60,120,144,hz].map(fps=>10*Math.min(hz,fps))))
    for(const cell of result.matrix.flat()){
      assert.equal(cell.maxPending,1)
      assert.equal(cell.peak,1)
    }
    assert.deepEqual(result.changes.counts,[60,60,60,60,60,60])
    assert.deepEqual(result.states,[[0,0],[1,1],[2,1],[3,0],[4,1],[4,0],[5,1],[6,0],[7,1],[7,0],[8,1],[8,0]])
    assert.deepEqual([result.closed,result.draws,result.pending,result.active,result.frames,result.canvases],[1,2,1,0,0,0])
    console.log('PASS simulated cadence: 60/90/120/144, default and native, rate change, jitter, long pause, reentry, reduced motion and release')
  }finally{await page.close()}
}
