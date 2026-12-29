import assert from 'node:assert/strict'
import type {Page} from 'playwright'
import {settle} from '../layout/desk-settings.mts'
import {installTrial,type Route} from './study.mts'
import type {Film} from './film.mts'

export const routes:Route[]=['A','B1','B2','B3','C1','C1 shift','C2','C3 hold','C3 blend','C3 motion']

// The host harness opens the real settings sheet and fixes the theme,
// weather and background. Never capture the game or save data here.
export async function compare(p:Page,data:Film,ids:(Route|'off'|'history')[],
  sampleMs=1200,record?:(name:string)=>Promise<void>){
  const sheet=p.locator('dialog.settings[open] .sheet')
  const slider=sheet.getByRole('slider',{name:'正文字号',exact:true})
  const base=await slider.inputValue()
  const opening=await sheet.evaluate(n=>{
    const b=n.getBoundingClientRect()
    return {width:b.width,height:b.height,dpr:devicePixelRatio}
  })
  const results=[]
  for(const [index,id] of ids.entries()){
    const handle=id==='off'||id==='history'?undefined:await installTrial(p,id,data,'test-'+index)
    try{
      const initial=await handle?.evaluate(async x=>x.still(886))
      await settle(p)
      const hit=await slider.evaluate(n=>{
        const root=n.getRootNode() as ShadowRoot
        const b=n.getBoundingClientRect()
        return n.contains(root.elementFromPoint(b.x+b.width/2,b.y+b.height/2))
      })
      assert.ok(hit,id+' missed slider')
      if(record)await record(id)
      const counters=await slider.evaluateHandle(n=>{
        let last=0
        const intervals:number[]=[],delays:number[]=[]
        const controller=new AbortController()
        const events:string[]=[]
        n.addEventListener('input',()=>{
          const begin=performance.now()
          events.push((n as HTMLInputElement).value)
          requestAnimationFrame(()=>delays.push(performance.now()-begin))
        },{signal:controller.signal})
        let frame=0
        function sample(t:number){
          if(last && t>last)intervals.push(t-last)
          last=t
          frame=requestAnimationFrame(sample)
        }
        frame=requestAnimationFrame(sample)
        const start=performance.now()
        return {stop(){
          controller.abort()
          cancelAnimationFrame(frame)
          return {intervals,delays,events,duration:performance.now()-start}
        }}
      })
      let measure
      try{
        await handle?.evaluate(x=>x.play(886))
        await p.waitForTimeout(sampleMs/3)
        await slider.press('ArrowRight')
        await p.waitForTimeout(sampleMs/3)
        await slider.press('ArrowLeft')
        await p.waitForTimeout(sampleMs/3)
        await settle(p)
      }finally{
        measure=await counters.evaluate(c=>c.stop())
        await counters.dispose()
      }
      const last=await handle?.evaluate(async x=>x.still(886))
      assert.equal(measure.events.length,2,JSON.stringify(measure.events))
      assert.equal(measure.delays.length,2)
      assert.notEqual(measure.events[0],base)
      assert.equal(measure.events[1],base)
      assert.equal(await slider.inputValue(),base)
      const frames=measure.intervals.slice().sort((a,b)=>a-b)
      assert.ok(frames.length>0,id+' has no frame intervals')
      const pct=(n:number)=>Number(frames[Math.floor(n*(frames.length-1))]!.toFixed(2))
      const summary={id,calls:last?.calls,p50:pct(.5),p95:pct(.95),max:pct(1),
        delay:measure.delays.map(n=>Math.round(n*10)/10),issue:last?.failure??''}
      console.log('rim',JSON.stringify(summary))
      results.push({opening,initial,last,measure,summary})
    }finally{
      if(handle){
        const end=await handle.evaluate(x=>{x.release();x.release();return x.state()})
        await handle.dispose()
        assert.ok(end.done && !end.scheduled && !end.canvases && !end.animations && !end.threads)
      }
      assert.equal(await p.locator('[data-rim-study]').count(),0)
      await settle(p)
    }
  }
  return results
}
