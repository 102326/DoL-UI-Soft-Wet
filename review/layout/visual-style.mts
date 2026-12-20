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
        shadow:s.boxShadow,disabled:n.matches(':disabled,[aria-disabled=true]'),
        selected:n.matches('.tab-selected,.buttonStartSelected > *,.buttonSettingsSelected > *,[aria-pressed=true]'),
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

function luminance(hex:string){
  const [r,g,b]=[0,2,4].map(start=>{
    const c=parseInt(hex.slice(start,start+2),16)/255
    return c<=.04045?c/12.92:((c+.055)/1.055)**2.4
  })
  return r!*.2126+g!*.7152+b!*.0722
}
export function contrast(s:Paint){
  assert.match(s.fill,/^[0-9a-f]{6}ff$/)
  const a=luminance(s.fill),b=luminance(s.color)
  const ratio=(Math.max(a,b)+.05)/(Math.min(a,b)+.05)
  assert.ok(ratio>=4.5,'Text contrast '+ratio.toFixed(2)+' '+s.color+' on '+s.fill)
  return ratio
}

export function action(s:Paint,size:number){
  assert.equal(s.font,'system-ui')
  assert.ok(Math.abs(s.size-size)<.05,'Button size '+s.size+' vs '+size)
  assert.equal(s.radius,'10px')
  // Chromium snaps a 1 CSS px border down to a whole number of device
  // pixels. A 2.5× Android WebView therefore reports exactly 0.8 CSS px.
  assert.ok(Math.abs(s.border*s.dpr-Math.max(1,Math.floor(s.dpr)))<.01,'Border '+s.border+' at '+s.dpr+'×')
  assert.ok(s.width>=44&&s.height>=44&&s.overflow<=1,JSON.stringify(s))
  if(s.disabled)assert.ok(s.opacity<1)
  else contrast(s)
}

export function field(s:Paint,well:string){
  assert.equal(s.font,'system-ui')
  assert.equal(s.radius,'6px')
  assert.equal(s.fill,well)
  assert.match(s.shadow,/inset/)
  assert.ok(s.height>=44&&s.width>=44)
  contrast(s)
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
