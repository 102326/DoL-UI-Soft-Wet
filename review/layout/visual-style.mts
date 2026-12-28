import assert from 'node:assert/strict'
import type {Locator,Page} from 'playwright'

// Measure rendered values after the game's transitions. Do not infer coverage
// from a class name or the presence of a material variable on an ancestor.
export async function paint(nodes:Locator){
  return nodes.evaluateAll(elements=>{
    const ctx=new OffscreenCanvas(1,1).getContext('2d',{willReadFrequently:true})!
    function rgb(value:string){
      if(!CSS.supports('color',value))return ''
      ctx.clearRect(0,0,1,1)
      ctx.fillStyle=value
      ctx.fillRect(0,0,1,1)
      return [...ctx.getImageData(0,0,1,1).data].map(c=>c.toString(16).padStart(2,'0')).join('')
    }
    return elements.filter(n=>n.getClientRects().length&&getComputedStyle(n).visibility==='visible').map(n=>{
      const s=getComputedStyle(n),b=n.getBoundingClientRect()
      return {
        width:b.width,height:b.height,x:b.x,y:b.y,overflow:n.scrollWidth-n.clientWidth,
        font:s.fontFamily.split(',')[0],size:parseFloat(s.fontSize),weight:s.fontWeight,line:s.lineHeight,
        radius:s.borderRadius,border:parseFloat(s.borderTopWidth),dpr:devicePixelRatio,stroke:rgb(s.borderTopColor),
        color:rgb(s.color),fill:rgb(s.backgroundColor),opacity:Number(s.opacity),
        outline:parseFloat(s.outlineWidth),ring:rgb(s.outlineColor),accent:rgb(s.accentColor),
        shadow:s.boxShadow,disabled:n.matches(':disabled,[aria-disabled=true],.buttonDisabled'),
        rail:rgb('rgb('+s.getPropertyValue('--swn-rail')+')'),
        selected:n.matches('.tab-selected,.tab-selected > button,.bodywritingSelected > button,.buttonStartSelected > *,.buttonSettingsSelected > *,[aria-pressed=true]'),
        label:n.closest('label')?.getBoundingClientRect().height??0
      }
    })
  })
}
type Paint=Awaited<ReturnType<typeof paint>>[number]

export async function one(node:Locator){
  const samples=await paint(node)
  assert.equal(samples.length,1,String(node))
  return samples[0]!
}

// The shop reserves ::after for the category title. Read the painted
// marker itself so an accent-coloured caption alone cannot pass.
export async function checkTabMark(tab:Locator,pseudo:'::before'|'::after'='::after'){
  const mark=await tab.evaluate((el,pseudo)=>{
    const node=getComputedStyle(el),line=getComputedStyle(el,pseudo)
    const w=parseFloat(line.width),left=parseFloat(line.marginLeft)+parseFloat(line.left)
    const expected=Math.min(el.clientWidth*.48,3.25*parseFloat(getComputedStyle(document.documentElement).fontSize))
    return {picture:line.content==='""' && line.position==='absolute' && line.pointerEvents==='none',
      size:Math.abs(w-expected)<=1 && line.height==='3px',bottom:line.bottom,round:node.borderRadius,
      offset:Math.abs(2*left+w-el.clientWidth)/2,ink:line.backgroundColor,text:node.color,shadow:node.boxShadow}
  },pseudo)
  assert.ok(mark.picture && mark.size && mark.bottom==='0px' && mark.offset<=1 && mark.round==='10px' &&
    mark.ink===mark.text && mark.shadow.includes('inset'),'Tab selection '+JSON.stringify(mark))
}

function luminance(hex:string){
  const [r,g,b]=[0,2,4].map(start=>{
    const c=parseInt(hex.slice(start,start+2),16)/255
    return c<=.04045?c/12.92:((c+.055)/1.055)**2.4
  })
  return r!*.2126+g!*.7152+b!*.0722
}
export function contrastRatio(foreground:string,background:string){
  assert.match(foreground,/^[0-9a-f]{6}ff$/)
  assert.match(background,/^[0-9a-f]{6}ff$/)
  const a=luminance(background),b=luminance(foreground)
  return (Math.max(a,b)+.05)/(Math.min(a,b)+.05)
}
export function contrast(s:Paint){
  const ratio=contrastRatio(s.color,s.fill)
  assert.ok(ratio>=4.5,'Text contrast '+ratio.toFixed(2)+' '+s.color+' on '+s.fill)
  return ratio
}

function target(s:Paint,size:number){
  assert.equal(s.font,'system-ui')
  assert.ok(Math.abs(s.size-size)<.05,'Button size '+s.size+' vs '+size)
  assert.equal(s.radius,'10px')
  // Chromium snaps a 1 CSS px border down to a whole number of device
  // pixels. A 2.5× Android WebView therefore reports exactly 0.8 CSS px.
  assert.ok(Math.abs(s.border*s.dpr-Math.max(1,Math.floor(s.dpr)))<.01,'Border '+s.border+' at '+s.dpr+'×')
  assert.ok(s.width>=44&&s.height>=44&&s.overflow<=1,JSON.stringify(s))
  if(s.disabled)assert.ok(s.opacity<1)
}

export function action(s:Paint,size:number){
  target(s,size)
  if(!s.disabled)contrast(s)
}

export function navigation(s:Paint,size:number){
  target(s,size)
  assert.equal(s.fill,'00000000')
  assert.equal(s.stroke,'00000000')
  assert.equal(s.shadow,'none')
  if(!s.disabled)contrast({...s,fill:s.rail})
}

export function field(s:Paint,well:string){
  assert.equal(s.font,'system-ui')
  assert.equal(s.radius,'6px')
  assert.equal(s.fill,well)
  assert.match(s.shadow,/inset/)
  assert.ok(s.height>=44&&s.width>=44)
  contrast(s)
}

// The game sets appearance:none and paints a separate thumb. The input's
// accent-color and even its computed pseudo-style can disagree with the
// painted thumb. Ask Chromium for the style on the actual range part.
export async function sliders(nodes:Locator,accent:string){
  const ranges=nodes.filter({visible:true})
  const colors=await paint(ranges)
  assert.ok(colors.length,String(nodes))
  for(const s of colors)assert.ok(s.height>=44&&s.accent===accent)
  const ids=await ranges.evaluateAll(ns=>ns.map(n=>{
    if(!n.id||document.getElementById(n.id)!==n)throw Error('Unidentified slider')
    return '#'+CSS.escape(n.id)
  }))
  const p=nodes.page()
  const c=await p.context().newCDPSession(p)
  try{
    await c.send('DOM.enable')
    await c.send('CSS.enable')
    const {root}=await c.send('DOM.getDocument',{depth:0})
    const rgb='rgb('+accent.slice(0,6).match(/../g)!.map(n=>parseInt(n,16)).join(', ')+')'
    for(const selector of ids){
      const {nodeId}=await c.send('DOM.querySelector',{nodeId:root.nodeId,selector})
      const {node}=await c.send('DOM.describeNode',{nodeId,depth:6,pierce:true})
      const pending=[...(node.shadowRoots??[])]
      const thumbs=[]
      for(const part of pending){
        if(part.attributes?.includes('thumb'))thumbs.push(part.backendNodeId)
        pending.push(...(part.children??[]))
      }
      assert.equal(thumbs.length,1,selector)
      const {nodeIds}=await c.send('DOM.pushNodesByBackendIdsToFrontend',{backendNodeIds:thumbs})
      const {computedStyle}=await c.send('CSS.getComputedStyleForNode',{nodeId:nodeIds[0]!})
      const style=Object.fromEntries(computedStyle.map(s=>[s.name,s.value]))
      assert.equal(style['background-color'],rgb,selector+' thumb')
      assert.equal(style.width,'18px',selector+' thumb width')
      assert.equal(style.height,'18px',selector+' thumb height')
      assert.equal(style['border-top-left-radius'],'50%',selector+' thumb shape')
    }
  }finally{await c.detach()}
}

// Chromium ellipsizes its localized file status inside the input without
// reporting horizontal overflow. Reserve both labels on the Chinese target.
export async function emptyPicker(picker:Locator){
  assert.equal(await picker.inputValue(),'')
  const box=await picker.evaluate(n=>{
    const host=getComputedStyle(n),button=getComputedStyle(n,'::file-selector-button')
    const ctx=new OffscreenCanvas(1,1).getContext('2d')!
    const space=(s:CSSStyleDeclaration)=>parseFloat(s.paddingLeft)+parseFloat(s.paddingRight)
    ctx.font=button.font
    const action=ctx.measureText('选择文件').width+space(button)+parseFloat(button.borderLeftWidth)+
      parseFloat(button.borderRightWidth)+parseFloat(button.marginRight)
    ctx.font=host.font
    return {needed:action+ctx.measureText('未选择任何文件').width,available:n.clientWidth-space(host)}
  })
  assert.ok(box.needed<=box.available,'Empty file status '+JSON.stringify(box))
}

export async function checkPointer(p:Page,control:Locator,accent:string){
  assert.ok(await p.evaluate(()=>matchMedia('(hover:hover)').matches))
  await control.evaluate(n=>n.scrollIntoView({block:'center',behavior:'instant'}))
  await p.mouse.move(1,1)
  await p.waitForTimeout(320)
  const initial=await one(control)
  await control.hover()
  await p.waitForTimeout(220)
  const hover=await one(control)
  assert.notEqual(hover.fill,initial.fill)
  assert.equal(hover.stroke,accent)
  contrast(hover)
  await p.mouse.down()
  try{
    await p.waitForTimeout(220)
    const pressed=await one(control)
    assert.notEqual(pressed.fill,hover.fill)
    assert.deepEqual([pressed.width,pressed.height],[initial.width,initial.height])
    contrast(pressed)
  }finally{
    // Release off the control to avoid triggering the underlying action.
    await p.mouse.move(1,1)
    await p.mouse.up()
  }
  await control.focus()
  await p.keyboard.press('Tab')
  await p.keyboard.press('Shift+Tab')
  assert.ok(await control.evaluate(n=>n.matches(':focus-visible')))
  const focus=await one(control)
  assert.equal(focus.ring,accent)
  assert.ok(focus.outline>=2)
}
