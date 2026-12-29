import assert from 'node:assert/strict'
import type {Page} from 'playwright'
import {contrastRatio,paint} from './visual-style.mts'

const root='#ui-bar #storyCaptionContent > #statmeters'

export async function checkFoldedGrip(p:Page){
  const rail=p.locator('#ui-bar.stowed'),strip=rail.locator('#mobileStats')
  const grip=p.locator('[data-sw-next-tools] button.grip')
  const original=await strip.evaluate(n=>n.clientHeight)
  await grip.press('ArrowLeft')
  await p.locator('#ui-bar[data-swn-left-grip]').waitFor({state:'attached'})
  const handle=await grip.boundingBox(),stats=await strip.boundingBox()
  const tray=await rail.locator('#ui-bar-toggle').boundingBox()
  assert.ok(handle&&stats&&tray)
  assert.ok(handle.x===0&&handle.y>=stats.y+stats.height+4&&
    handle.y+handle.height+4<=tray.y,JSON.stringify({handle,stats,tray}))
  // Check a direct touch. A keyboard shortcut or a visible lip does not
  // prove the hit target is above the folded rail.
  await p.touchscreen.tap(handle.x+handle.width/2,handle.y+handle.height/2)
  const panel=p.locator('[data-sw-next-tools] #shortcuts')
  await panel.waitFor()
  assert.equal(await grip.getAttribute('aria-expanded'),'true')
  const hide=panel.getByRole('button',{name:'隐藏工具柄',exact:true})
  await hide.tap({trial:true})
  const last=await hide.boundingBox()
  assert.ok(last&&last.y+last.height<=tray.y,JSON.stringify({last,tray}))
  await grip.tap()
  await panel.waitFor({state:'hidden'})
  assert.equal(await grip.getAttribute('aria-expanded'),'false')
  if(await strip.evaluate(n=>n.scrollHeight>n.clientHeight))await checkFoldedMeters(p,true)
  await grip.press('ArrowRight')
  await p.locator('#ui-bar[data-swn-left-grip]').waitFor({state:'detached'})
  assert.equal(await strip.evaluate(n=>n.clientHeight),original)
  assert.ok((await grip.boundingBox())!.x>0)
}

export async function checkFoldedMeters(p:Page,short:boolean){
  const chips=p.locator('#ui-bar.stowed #mobileStats > .stat > mouse.tooltip-centertop:only-child')
  // The game delays visibility until the old caption leaves. At high
  // refresh rates two frames can still be inside that transition.
  await chips.first().waitFor({state:'visible'})
  const strip=p.locator('#ui-bar.stowed #mobileStats')
  const track=await strip.evaluate(n=>({
    width:n.clientWidth,outer:Math.round(n.getBoundingClientRect().width),content:n.scrollWidth,
    last:n.querySelector('.stat:last-child')!.getBoundingClientRect().width
  }))
  // In WebView a vertical scrollbar can steal a quarter of a chip,
  // triggering a second scrollbar under the last item.
  assert.ok(track.width===track.outer && track.content<=track.width+1 &&
    track.last>=track.width-1,JSON.stringify(track))
  if(short){
    // On a short screen the strip scrolls separately. The last chip must
    // clear the closed overview even when the entire strip cannot fit.
    assert.ok(await strip.evaluate(n=>{
      n.scrollTop=n.scrollHeight
      return n.scrollTop>0 && getComputedStyle(n).overflowY==='auto'
    }))
  }
  const result=await chips.evaluateAll(nodes=>nodes.map(n=>{
    const box=n.parentElement!.getBoundingClientRect()
    const xs=[box.left+2,box.left+box.width/2,box.right-2]
    const ys=[box.top+2,box.top+box.height/2,box.bottom-2]
    return {x:xs[0]!,y:ys[0]!,id:n.parentElement!.className,
      hits:xs.flatMap(x=>ys.map(y=>n.contains(document.elementFromPoint(x,y))))}
  }))
  assert.equal(result.length,10)
  const visible=short?result.slice(-1):result
  for(const chip of visible)assert.ok(chip.hits.every(Boolean),JSON.stringify(chip))
  const target=visible[0]!
  // A translated glyph can itself be wrapped in a display:contents span.
  // The game's floating readout is the final direct child.
  const item=short?chips.last():chips.first()
  const tip=item.locator(':scope > span:last-child')
  // A locator's trial click can move the simulated mouse onto the target,
  // masking the WebView's return to its previous pointer after a tap.
  await p.mouse.move(180,160)
  await p.touchscreen.tap(target.x,target.y)
  await strip.locator('[data-swn-readout]').waitFor({state:'attached'})
  await tip.waitFor()
  assert.equal(await strip.locator('[data-swn-readout]').count(),1)
  assert.equal(await tip.evaluate(n=>getComputedStyle(n).position),'fixed')
  await p.mouse.move(190,160)
  await strip.locator('[data-swn-readout]').waitFor({state:'detached'})
  await p.mouse.move(target.x,target.y)
  await tip.waitFor()
  const sample=await tip.evaluate(n=>{
    const r=n.getBoundingClientRect()
    const hit=document.elementFromPoint(r.x+r.width/2,r.y+r.height/2)
    return {position:getComputedStyle(n).position,visible:n.contains(hit),width:r.width,height:r.height,hit:hit?.tagName}
  })
  assert.ok(sample.position==='fixed' && sample.visible && sample.width>0 && sample.height>0,JSON.stringify(sample))
  await p.mouse.move(180,160)
  if(short)await strip.evaluate(n=>n.scrollTop=0)
}

// Compare live colours against the track and the opaque theme rail, including
// zero-width fills. A glass screenshot still needs a separate visual check.
export async function checkMeterPaint(p:Page){
  const group=p.locator(root)
  const labels=await paint(group.locator(':scope > div > div:first-child'))
  const messages=await paint(group.locator(':scope > div > div:first-child :is(.green,.teal,.purple,.blue,.lblue,.pink,.red)'))
  const tracks=await paint(group.locator(':scope > div > .meter'))
  const fills=await paint(group.locator(':scope > div > .meter > div'))
  assert.ok(labels.length>=10 && tracks.length===labels.length && messages.length>0 && fills.length>0)
  assert.ok(labels.every(n=>Math.abs(n.x-labels[0]!.x)<1 && n.size>=14 && n.overflow<=1))
  assert.ok(tracks.every(n=>Math.abs(n.height-5)<.5 && parseFloat(n.radius)>=2 && n.fill===tracks[0]!.fill))
  for(const n of [...labels,...messages])assert.ok(contrastRatio(n.color,n.rail)>=4.5,n.color+' on '+n.rail)
  for(const n of fills)assert.ok(contrastRatio(n.fill,tracks[0]!.fill)>=3,n.fill+' on '+tracks[0]!.fill)
}

// Compare the painted centre of the rail, not just the declared background.
// Two zeroes have different native markup. In compact mode a true 1% fill
// can be less than one CSS pixel wide.
async function checkLowReadings(p:Page){
  const sample=await p.locator(root).evaluate(group=>{
    const read=(id:string)=>{
      const track=group.querySelector('#'+id+'caption > :is(.meter,.rightMeter)')!
      const box=track.getBoundingClientRect()
      if(box.y<0||box.bottom>innerHeight)throw Error('Reading outside the viewport: '+id)
      const fill=track.firstElementChild
      return {width:box.width,amount:fill?.getBoundingClientRect().width??null,
        x:Math.round(box.x),y:Math.floor(box.y+box.height/2)}
    }
    return ['pain','tiredness','arousal','stress'].map(read)
  })
  const [zero,empty,low,small]=sample
  assert.equal(zero!.amount,0)
  assert.equal(empty!.amount,null)
  for(const [r,part] of [[low!,.01],[small!,.03]] as const){
    assert.ok(r.amount!==null&&Math.abs(r.amount-r.width*part)<.03,JSON.stringify(r))
  }
  const png=await p.screenshot({scale:'css'})
  const rows=await p.evaluate(async({png,sample})=>{
    const image=await createImageBitmap(new Blob([Uint8Array.from(atob(png),c=>c.charCodeAt(0))],{type:'image/png'}))
    const ctx=new OffscreenCanvas(image.width,image.height).getContext('2d',{willReadFrequently:true})!
    try{ctx.drawImage(image,0,0)}finally{image.close()}
    const pixel=(x:number,y:number)=>Array.from(ctx.getImageData(x,y,1,1).data,c=>c.toString(16).padStart(2,'0')).join('')
    return sample.map(({x,y,width})=>({start:pixel(x,y),middle:pixel(x+Math.floor(width/2),y)}))
  },{png:png.toString('base64'),sample})
  assert.equal(rows[0]!.middle,rows[1]!.middle)
  assert.equal(rows[2]!.middle,rows[3]!.middle)
  assert.notEqual(rows[0]!.middle,rows[2]!.middle)
  for(const r of rows.slice(2))assert.ok(contrastRatio(r.start,r.middle)>=3,JSON.stringify(rows))
}

// Read the game's colour decisions. A 125% first fill and its red overlay
// remain two native layers. The second layer must not recolour the label.
export async function checkMeterSignals(p:Page,expected:string[]){
  const marked=await p.locator(root).evaluate(group=>{
    const rows=[...group.children]
    const marker=(n:Element)=>getComputedStyle(n).backgroundImage.startsWith('linear-gradient(')
    const profile=()=>[...document.querySelectorAll('#ui-bar #img,#ui-bar canvas,#ui-bar-toggle'),
      ...rows,...group.querySelectorAll('.meter,.rightMeter,.meter > div,.rightMeter > div')].map(n=>{
        const r=n.getBoundingClientRect()
        return [r.x,r.y,r.width,r.height]
      })
    const before=profile()
    const active=rows.filter(marker).map(n=>{
      const fill=n.lastElementChild!.firstElementChild!
      const text=n.firstElementChild!.firstElementChild
      const ink=getComputedStyle(fill).backgroundColor
      return [n.id,getComputedStyle(n).boxShadow.includes(ink),
        !text || getComputedStyle(text).getPropertyValue('--swn-meter-tone')===
        getComputedStyle(fill).getPropertyValue('--swn-meter-tone')]
    })
    const style=document.createElement('style')
    style.textContent='#ui-bar #statmeters > div{background-image:none!important;box-shadow:none!important}'
    document.head.append(style)
    try{
      return {active,still:rows.some(marker),stable:JSON.stringify(before)===JSON.stringify(profile())}
    }finally{style.remove()}
  })
  assert.deepEqual(marked,{active:expected.map(n=>[n+'caption',true,true]),still:false,stable:true})
}

// At the end of --appearance only, let the game draw both caption types
// from disposable progress. These values are never saved.
export async function checkMeterVariants(p:Page){
  const group=p.locator(root)
  await p.setViewportSize({width:1280,height:800})
  async function render(show:boolean,tiny=false){
    await p.evaluate(({show,tiny})=>{
      const game=Reflect.get(window,'SugarCube')
      const values=game.State.variables
      Object.assign(values,tiny?{pain:0,stress:300,tiredness:0,arousal:100}
        :{pain:125,stress:9900,tiredness:1240,arousal:9900,trauma:2500,control:700})
      values.options.showCaptionText=show
      game.Engine.play('Bedroom')
    },{show,tiny})
    await group.locator('#paincaption > '+(show?'.meter':'.rightMeter')+' > '+(tiny?'.greenbar':'.redbar')).waitFor({state:'attached'})
    if(await p.locator('#ui-bar.stowed').count())await p.locator('#ui-bar-toggle').click()
    await group.scrollIntoViewIfNeeded()
    assert.equal(await group.evaluate(n=>n.scrollWidth>n.clientWidth+1),false)
  }
  await render(true)
  await checkMeterPaint(p)
  await checkMeterSignals(p,['pain','stress'])
  const layers=await group.locator('#paincaption > .meter').evaluate(track=>{
    const box=track.getBoundingClientRect()
    return [...track.children].map(n=>{
      const r=n.getBoundingClientRect(),style=getComputedStyle(n)
      return {width:r.width/box.width,start:r.left-box.left,position:style.position,boundary:style.boxShadow}
    })
  })
  assert.equal(layers.length,2)
  assert.ok(layers.every(n=>Math.abs(n.start)<.5 && n.position==='absolute'))
  assert.ok(Math.abs(layers[0]!.width-1)<.01&&Math.abs(layers[1]!.width-.25)<.01)
  assert.notEqual(layers[1]!.boundary,'none')
  await render(false)
  await checkMeterSignals(p,['pain','stress'])
  const small=await paint(group.locator(':scope > div > .rightMeter'))
  assert.equal(small.length,10)
  assert.ok(small[1]!.x>small[0]!.x+small[0]!.width&&Math.abs(small[1]!.y-small[0]!.y)<1)
  assert.ok(small.every(n=>n.width>=36&&Math.abs(n.height-5)<.5))
  for(const descriptions of [true,false]){
    await render(descriptions,true)
    await checkMeterSignals(p,[])
    await checkLowReadings(p)
  }
  console.log('PASS two native empty states, 1% and 3% fill lengths and pixels with and without descriptions')
}
