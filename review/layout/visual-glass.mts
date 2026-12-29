import assert from 'node:assert/strict'
import type {Page} from 'playwright'
import {bedroom} from './native-clothes.mts'
import {once} from './save-cycle.mts'
import {rail,themes} from './visual-title.mts'
import {appearance,simulateWeather,weatherSettings,assertWeatherOff} from './weather.mts'
import {checkRainEdges,material} from './glass-edges.mts'

// A computed background colour alone misses the landscape, frosted layers
// and weather behind a translucent window. Keep layout intact and sample
// the composited background beneath each visible, enabled text fragment.
export async function measure(p:Page,target:'settings'|'meters'|'tools'|'fields'='settings'){
  const sheet=target==='meters'?'#ui-bar #storyCaptionContent > #statmeters':
    target==='tools'?'.anchor:not([inert]) > .tool-frame':'dialog.settings[open] .sheet'
  const rows=await p.locator(sheet).evaluate(root=>{
    const text=document.createTreeWalker(root,NodeFilter.SHOW_TEXT)
    const marks=[]
    const ctx=new OffscreenCanvas(1,1).getContext('2d',{willReadFrequently:true})!
    for(let t=text.nextNode();t;t=text.nextNode()){
      const owner=t.parentElement!,label=t.textContent!.trim()
      if(!label||owner.closest('svg,script,style,[hidden],[disabled],[aria-hidden=true],.hint:has([disabled])'))continue
      const style=getComputedStyle(owner)
      if(style.visibility!=='visible'||!owner.checkVisibility({opacityProperty:true}))continue
      ctx.clearRect(0,0,1,1)
      ctx.fillStyle=style.color
      ctx.fillRect(0,0,1,1)
      const color=Array.from(ctx.getImageData(0,0,1,1).data)
      const range=document.createRange()
      range.selectNodeContents(t)
      const hitTarget=owner.closest('button,label,span,legend,h1,h2,p,strong,small,output')??owner
      for(const b of range.getClientRects()){
        if(b.width<3||b.height<4||b.left<1||b.right>=innerWidth||b.top<1||b.bottom>=innerHeight)continue
        const hit=(owner.getRootNode() as Document|ShadowRoot).elementFromPoint(b.left+b.width/2,b.top+b.height/2)
        if(hitTarget.contains(hit))marks.push({label:label.slice(0,16),color,x:Math.ceil(b.left),y:Math.ceil(b.top+1),
          end:Math.floor(b.right),bottom:Math.floor(b.bottom-1)})
      }
    }
    return marks
  })
  if(target==='meters')assert.ok(rows.length>=4,'Missing status text in drawer')
  else if(target==='tools')assert.ok(rows.length>=5 && rows.some(r=>r.label==='界面设置'),'Missing shortcut labels')
  else if(target==='fields')assert.ok(rows.length>=15 && rows.some(r=>r.label==='界面外观'),'Missing settings tab')
  else assert.ok(rows.length>=15&&rows.some(r=>r.label.includes('Acrylic')),'Missing glass controls')
  const png=await p.screenshot({scale:'css',style:sheet+' *{-webkit-text-fill-color:transparent!important;text-shadow:none!important}'})
  return p.evaluate(async({png,rows})=>{
    const bytes=Uint8Array.from(atob(png),v=>v.charCodeAt(0))
    const image=await createImageBitmap(new Blob([bytes],{type:'image/png'}))
    const {width,height}=image
    const ctx=new OffscreenCanvas(width,height).getContext('2d')!
    try{ctx.drawImage(image,0,0)}finally{image.close()}
    const pixels=ctx.getImageData(0,0,width,height).data
    const channel=(v:number)=>v<=.04045?v/12.92:((v+.055)/1.055)**2.4
    const lum=(r:number,g:number,b:number)=>.2126*channel(r/255)+.7152*channel(g/255)+.0722*channel(b/255)
    let ratio=Infinity,at=''
    for(const row of rows){
      const [r,g,b,a]=row.color as [number,number,number,number]
      const alpha=a/255
      for(let y=row.y;y<row.bottom;y++)for(let x=row.x;x<row.end;x++){
        const i=(y*width+x)*4,red=pixels[i]!,green=pixels[i+1]!,blue=pixels[i+2]!
        const ink=lum(r*alpha+red*(1-alpha),g*alpha+green*(1-alpha),b*alpha+blue*(1-alpha))
        const bg=lum(red,green,blue)
        const value=(Math.max(ink,bg)+.05)/(Math.min(ink,bg)+.05)
        if(value<ratio){ratio=value;at=row.label}
      }
    }
    return {count:rows.length,at,ratio}
  },{rows,png:png.toString('base64')})
}

// The travelling highlight crosses different lines of text. Freeze a
// few points of the real motion, including the fork and the loop edge.
export async function movingRain(p:Page,theme:string,record:(s:string)=>void){
  const dialog=p.locator('dialog.settings[open]')
  const group=dialog.getByRole('radiogroup',{name:'天气氛围'})
  const still=group.getByRole('radio',{name:'静态',exact:true})
  assert.ok(await still.isChecked())
  await group.getByRole('radio',{name:'轻动态',exact:true}).tap()
  await material(p,'rain')
  const sheet=dialog.locator('.sheet')
  for(const index of [0,24,42,74,111,149]){
    const position=await sheet.evaluate((n,index)=>{
      const a=n.getAnimations({subtree:true}).filter(
        a=>a instanceof CSSAnimation && a.animationName==='swn-glass-rain')
      for(const side of a){
        side.pause()
        side.currentTime=5000*(index+.25)/150
      }
      const x=getComputedStyle(n,'::before').backgroundPositionX
      return {count:a.length,offset:parseFloat(x.split(',')[1]!)}
    },index)
    assert.deepEqual(position,{count:2,offset:-224-index*24})
    const {count,at,ratio}=await measure(p)
    const result=['WebP',theme,index,count,at,ratio.toFixed(3)].join(' · ')
    record(result)
    assert.ok(at&&ratio>=4.5,result)
  }
  // The WebP film above is not the optional two-context renderer.
  // Sample its live phases without treating CSS animation counts as GL proof.
  const flow=dialog.getByRole('switch',{name:'雨滴汇流'})
  await flow.tap()
  await checkRainEdges(dialog)
  await dialog.getByRole('button',{name:'界面外观',exact:true}).focus()
  await dialog.locator('.body').evaluate(n=>n.scrollTo({top:0,behavior:'instant'}))
  let previous:number[]=[]
  for(let i=0;i<4;i++){
    await p.waitForTimeout(i?235:470)
    const phases=await dialog.locator('[data-swn-flow] canvas').evaluateAll(nodes=>nodes.map(n=>{
      const gl=(n as HTMLCanvasElement).getContext('webgl2')!
      const program=gl.getParameter(gl.CURRENT_PROGRAM)
      if(!program || gl.isContextLost())throw Error('Rain program not active')
      return Number(gl.getUniform(program,gl.getUniformLocation(program,'time')!))
    }))
    assert.ok(phases.length===2 && phases.every((v,j)=>Number.isFinite(v) && v!==previous[j]),JSON.stringify(phases))
    previous=phases
    const {count,at,ratio}=await measure(p)
    const result=['B2',theme,phases.map(n=>n.toFixed(3)).join('/'),count,at,ratio.toFixed(3)].join(' · ')
    record(result)
    assert.ok(at&&ratio>=4.5,result)
  }
  await flow.tap()
  await still.tap()
  await dialog.locator('.body').evaluate(n=>n.scrollTo({top:0,behavior:'instant'}))
  assert.ok(await still.isChecked())
}

export async function checkGlassContrast(p:Page,record:(s:string)=>void){
  const dialog=p.locator('dialog.settings[open]')
  const glass=dialog.getByRole('switch',{name:'Acrylic 玻璃'})
  const level=dialog.getByRole('slider',{name:'玻璃通透度'})
  for(const backdrop of ['title','indoor snow','snow','fog','rain'] as const){
    if(backdrop==='indoor snow')await bedroom(p)
    if(backdrop==='snow'){
      await p.locator('#passage-bedroom a[data-passage="Domus Street"]').first().tap()
      await p.locator('#passages > .passage:not(.passage-out)[data-passage="Domus Street"]').waitFor()
    }
    if(backdrop==='rain'){
      await p.evaluate(()=>Reflect.get(window,'SugarCube').Engine.play('Bedroom'))
      await p.locator('#passage-bedroom').waitFor()
    }
    await rail(p,true,node=>node.tap())
    if(backdrop!=='title'){
      if(backdrop==='fog')await simulateWeather(p,'clear',14,.65)
      else await simulateWeather(p,'heavyPrecipitation',backdrop==='rain'?22.5:-15,0)
      if(backdrop==='indoor snow')await weatherSettings(p,'静态',100)
    }
    await appearance(p)
    if(backdrop!=='title')await material(p,backdrop==='indoor snow'?'snow':backdrop)
    for(const theme of themes){
      await once(dialog.getByText(theme.name,{exact:true}))
      await once(dialog.getByText(theme.accent,{exact:true}))
      const clarity=backdrop==='rain'||backdrop==='title'?[64,100,0,'off'] as const:[64,100] as const
      for(const value of clarity){
        if(await glass.isChecked()!==(value!=='off'))await once(glass)
        if(value!=='off')await level.fill(String(value))
        await p.waitForTimeout(500)
        assert.equal(await level.isEnabled(),value!=='off')
        const {count,at,ratio}=await measure(p)
        const result=[backdrop,theme.name,value,count,at,ratio.toFixed(3)].join(' · ')
        record(result)
        assert.ok(at&&ratio>=4.5,result)
        if(backdrop==='rain'&&value===100)await movingRain(p,theme.name,record)
      }
    }
    await once(dialog.locator('button.close'))
    await dialog.waitFor({state:'hidden'})
  }
  // Save the preview before sampling the real drawer. A modal on top of
  // the strip changes the background and the hit-test result.
  await p.setViewportSize({width:390,height:700})
  const meters=p.locator('#ui-bar #storyCaptionContent > #statmeters')
  for(const theme of themes){
    await rail(p,true,node=>node.tap())
    await appearance(p)
    await once(dialog.getByText(theme.name,{exact:true}))
    if(!await glass.isChecked())await once(glass)
    await level.fill('100')
    await once(dialog.getByRole('button',{name:'保存',exact:true}))
    await dialog.waitFor({state:'hidden'})
    await rail(p,true,node=>node.tap())
    await assertWeatherOff(p)
    assert.ok(await p.locator('#ui-bar').evaluate(n=>getComputedStyle(n).backdropFilter.includes('blur')))
    for(const end of [false,true]){
      await meters.evaluate((n,end)=>{
        if(!(n instanceof HTMLElement))throw Error('Missing HTML meter group')
        const pane=n.parentElement!
        pane.scrollTop=n.offsetTop-(end?pane.clientHeight-n.offsetHeight-4:4)
      },end)
      await p.waitForTimeout(250)
      const {count,at,ratio}=await measure(p,'meters')
      const result=['Status drawer',theme.name,end?'last':'first',count,ratio.toFixed(3)].join(' · ')
      record(result)
      assert.ok(at&&ratio>=4.5,result)
    }
  }
  await weatherSettings(p,'关闭')
  await assertWeatherOff(p)
}
