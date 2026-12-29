// Run after npm run build. Local, neutral, no game, no saved profile.
import assert from 'node:assert/strict'
import {resolve} from 'node:path'
import {pathToFileURL} from 'node:url'
import {chromium} from 'playwright'
import {bakeFilm} from './film.mts'
import {installTrial,type Route} from './study.mts'
import {compare,routes} from './compare.mts'
import {renderBands} from './driver.mts'
import {liquid} from './material.mts'

const browser=await chromium.launch({channel:'chrome'})
try{
  const page=await browser.newPage({offline:true,viewport:{width:1280,height:800}})
  const errors:string[]=[]
  page.on('pageerror',e=>errors.push(e.message))
  const url=pathToFileURL(resolve(import.meta.dirname,'../../dist/index.html')).href+'?closed'
  await page.goto(url)
  const entry=page.locator('#settings')
  await entry.click()
  const sheet=page.locator('dialog.settings[open] .sheet')
  await sheet.waitFor()
  // The live pane uses a 28px drawing buffer plus the full 56px of CSS
  // dust. Preserve all visible colour and alpha samples from the study.
  const render=await page.evaluateHandle('('+renderBands.toString()+')')
  const extents=await page.evaluate(({render,source})=>{
    const ends:number[]=[]
    for(const density of [1,1.25,1.5]){
      function buffer(width:number){
        const c=document.createElement('canvas')
        c.width=width*density
        c.height=768*density
        const plane=(render as typeof renderBands)([c],source,density,[],0)
        const gl=c.getContext('webgl2')!
        const data=new Uint8Array(c.width*c.height*4)
        return {c,release:plane.release,read(t:number){
          plane.draw(t)
          gl.readPixels(0,0,c.width,c.height,gl.RGBA,gl.UNSIGNED_BYTE,data)
          if(gl.getError()!==gl.NO_ERROR)throw Error('Rain strip readback failed')
          return data
        }}
      }
      const a=buffer(56),b=buffer(28)
      let end=0
      try{
        for(let frame=0;frame<120;frame++){
          const t=frame*4000/120,full=a.read(t),half=b.read(t)
          for(let y=0;y<a.c.height;y++)for(let x=0;x<a.c.width;x++){
            const i=4*(y*a.c.width+x),j=4*(y*b.c.width+x)
            if(full[i+3])end=Math.max(end,x+1)
            if(x>=b.c.width){
              if(full[i+3])throw Error('Clipped rain')
            }else if(full[i+3]!==half[j+3] || full[i+3] &&
              (full[i]!==half[j] || full[i+1]!==half[j+1] || full[i+2]!==half[j+2]))throw Error('Different rain')
          }
        }
        ends.push(end/density)
      }finally{a.release();b.release()}
    }
    return ends
  },{render,source:liquid}).finally(()=>render.dispose())
  assert.ok(extents.every(x=>x>10 && x<=28))
  console.log('Visible extent in the 28px buffer',extents)
  const film=await page.evaluate(bakeFilm,[50,530,990,1110,1150,1980,3060,3920,3970,3999])
  const matrix=await compare(page,film,['off',...routes],820)
  for(const row of matrix){
    if(!row.initial)continue
    assert.ok(!row.initial.failure && !row.last?.failure,JSON.stringify(row.summary))
    if(row.initial.id==='B3')assert.equal(row.initial.threads,1)
    if(row.initial.canvases)assert.ok(row.initial.canvases===2 && row.last!.calls>1)
  }
  // Two methods for C1. The cropped content must start at the same
  // place, travel at the same speed and match through a tile boundary.
  const positions:number[][]=[]
  for(const id of ['C1','C1 shift'] as const){
    const trial=await installTrial(page,id,film,id)
    const readings:number[]=[]
    try{
      for(const t of [0,886,2449,2450,3999,4000]){
        await trial.evaluate((x,ms)=>x.still(ms),t)
        readings.push(...await sheet.locator('[data-rim-study] :is(.tile,.far)').evaluateAll(nodes=>
          nodes.map(n=>{
            const style=getComputedStyle(n)
            const parent=n.parentElement!.getBoundingClientRect(),box=n.getBoundingClientRect()
            if(box.top>parent.top+.01 || box.bottom<parent.bottom-.01)throw Error('Uncovered rim')
            return (384+parseFloat(style.backgroundPositionY)+box.top-parent.top)%384
          })))
      }
      assert.equal(readings.length,24)
      positions.push(readings)
    }finally{await trial.evaluate(x=>x.release());await trial.dispose()}
  }
  for(const [i,y] of positions[0]!.entries()){
    const delta=Math.abs(positions[1]![i]!-y)
    assert.ok(Math.min(delta,384-delta)<.02,'Tile position '+i+' differs by '+delta)
  }
  // Compare the optical near field only. sampleFilm() writes straight
  // alpha; compare premultiplied intensities in the first 24 CSS px.
  for(const id of ['C3 hold','C3 blend','C3 motion'] as const){
    const handle=await installTrial(page,id,film,id)
    try{
      const target=await sheet.locator('[data-rim-study] canvas').first().elementHandle()
      assert.ok(target)
      const errors=await handle.evaluate(async (trial,{canvas,refs})=>{
        if(!(canvas instanceof HTMLCanvasElement))throw Error('missing canvas')
        const gl=canvas.getContext('webgl2')!
        const values=new Uint8Array(56*384*4)
        const rows=[]
        for(const {ms,pixels} of refs){
          const result=await trial.still(ms)
          if(result.failure)throw Error(result.failure)
          gl.readPixels(0,canvas.height-384,56,384,gl.RGBA,gl.UNSIGNED_BYTE,values)
          if(gl.getError()!==gl.NO_ERROR)throw Error('film readback')
          const expected=atob(pixels)
          let sum=0,covered=0,lit=0
          for(let y=0;y<384;y++)for(let x=0;x<24;x++){
            const at=(y*56+x)*4,k=((383-y)*56+x)*4
            const a=expected.charCodeAt(at+3),b=values[k+3]!
            if(a+b<5)continue
            if(b>50)lit++
            covered++
            sum+=Math.abs(expected.charCodeAt(at+1)*a-values[k+1]!*b)/255
          }
          if(!lit || !covered)throw Error('missing film')
          rows.push(Number((sum/covered).toFixed(2)))
        }
        return rows
      },{canvas:target,refs:film.references}).finally(()=>target.dispose())
      console.log('Near-field green MAE on non-transparent union',id,JSON.stringify(errors))
    }finally{await handle.evaluate(x=>x.release());await handle.dispose()}
  }
  // Lose one of two contexts mid-frame. Both strips must leave the
  // document and the slider must remain available over the static fallback.
  const lost=await installTrial(page,'B2',film,'loss')
  try{
    await lost.evaluate(x=>x.play(8))
    await sheet.locator('[data-rim-study] canvas').first().evaluate(canvas=>{
      const ext=(canvas as HTMLCanvasElement).getContext('webgl2')?.getExtension('WEBGL_lose_context')
      if(!ext)throw Error('No loss injection')
      ext.loseContext()
    })
    await page.waitForFunction(trial=>trial.state().failure==='context lost',lost)
    const status=await lost.evaluate(x=>x.state())
    assert.ok(!status.scheduled && !status.canvases && !status.threads)
    assert.equal(await sheet.locator('[data-rim-study] .fall').count(),2)
    await sheet.getByRole('slider',{name:'正文字号',exact:true}).click({trial:true})
  }finally{await lost.evaluate(x=>x.release());await lost.dispose()}
  for(const route of ['B2','B3'] as Route[]){
    const h=await installTrial(page,route,film,route)
    await h.evaluate(x=>x.play(0))
    await page.keyboard.press('Escape')
    await sheet.waitFor({state:'hidden'})
    await page.waitForFunction(trial=>trial.state().done,h)
    const end=await h.evaluate(x=>x.state())
    assert.ok(end.done && !end.scheduled && !end.canvases && !end.threads)
    await h.dispose()
    await entry.click()
    await sheet.waitFor()
    assert.equal(await page.locator('[data-rim-study]').count(),0)
  }
  await page.keyboard.press('Escape')
  await sheet.waitFor({state:'hidden'})
  assert.ok(await entry.evaluate(n=>n.matches(':focus')))
  assert.deepEqual(errors,[])
  console.log('PASS neutral settings, three rain routes, same-sized main and worker rendering, interruption, cleanup and focus')
}finally{await browser.close()}
