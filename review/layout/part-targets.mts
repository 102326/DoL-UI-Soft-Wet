import assert from 'node:assert/strict'
import type {Page} from 'playwright'
import {settle} from './desk-settings.mts'
import {checkTabMark} from './visual-style.mts'

// Test the whole group from the same viewpoint. Scrolling each locator to
// the centre individually would hide clipping of the last two buttons.
export async function checkPartTargets(p:Page){
  await p.evaluate(async()=>Promise.allSettled([...document.querySelectorAll('#story,#ui-bar')]
    .flatMap(n=>n.getAnimations().filter(a=>a instanceof CSSTransition).map(a=>a.finished))).then(()=>{}))
  await settle(p)
  const sample=await p.locator('#wardrobeLinks').evaluate(group=>{
    const rect=group.getBoundingClientRect()
    const buttons=[...group.querySelectorAll('a')].filter(el=>el.getClientRects().length && getComputedStyle(el).visibility==='visible')
    const names=buttons.map(el=>el.textContent.trim())
    const blocked=buttons.flatMap((el,i)=>{
      const r=el.getBoundingClientRect()
      const hit=document.elementFromPoint(r.x+r.width/2,r.y+r.height/2)
      const clear=r.left>=Math.max(rect.left,0)-1 && r.right<=Math.min(rect.right,innerWidth)+1 &&
        r.top>=Math.max(rect.top,0)-1 && r.bottom<=Math.min(rect.bottom,innerHeight)+1 &&
        r.width>=43.9 && r.height>=43.9 && el.contains(hit)
      return clear?[]:[{name:names[i],hit:hit?.localName,id:hit?.id,top:r.top,bottom:r.bottom}]
    })
    const selected=group.querySelector('a.selected')!
    const s=getComputedStyle(selected,'::after')
    const midpoint=parseFloat(s.left)+parseFloat(s.marginLeft)+parseFloat(s.width)/2
    const summary=document.querySelector('#clotheson')!
    // A high-font summary can wrap. Count only real text lines and still
    // reject an empty reserved row or the old fixed-height message box.
    const text=document.createRange()
    text.selectNodeContents(summary)
    const lines=new Set([...text.getClientRects()].filter(r=>r.width && r.height).map(r=>Math.round(r.top)))
    const frame=document.querySelector('#ui-bar')!
    const strip=frame.querySelector<HTMLElement>('#mobileStats')
    const status=strip?.getBoundingClientRect()
    const fixed=!frame.matches('.stowed[data-swn-fitting]') || !strip || !status?.height ||
      (strip.offsetParent===null && status.top>=0 && status.bottom<=innerHeight+1 &&
       status.left>=0 && status.right<=innerWidth+1 && getComputedStyle(strip).pointerEvents!=='none')
    const aux=[...document.querySelectorAll('[data-swn-more],#wardrobeList[data-swn-aux]')]
    return {names,blocked,fixed,mode:frame.getAttribute('data-swn-overview'),height:summary.clientHeight,
      compact:summary.textContent.trim().length>15 ||
        summary.clientHeight<=parseFloat(getComputedStyle(summary).lineHeight)*Math.max(lines.size,1)+22,
      centered:getComputedStyle(selected).justifyContent==='center' && parseFloat(s.width)>0 && Math.abs(midpoint-selected.clientWidth/2)<=1,
      outside:aux.every(n=>{
        const r=n.getBoundingClientRect()
        return !r.height || r.bottom<=rect.top+1 || r.top>=rect.bottom-1 || r.left>=rect.right-1 || r.right<=rect.left+1
      }),
      clear:!frame.matches('.stowed[data-swn-fitting]') || getComputedStyle(frame).backgroundColor==='rgba(0, 0, 0, 0)'}
  })
  await checkTabMark(p.locator('#wardrobeLinks a.selected'))
  assert.equal(sample.names.length,11,JSON.stringify(sample))
  assert.ok(['腿饰','鞋子'].every(label=>sample.names.includes(label)),JSON.stringify(sample))
  assert.deepEqual(sample.blocked,[],JSON.stringify(sample))
  assert.ok(sample.fixed && sample.centered && sample.compact && sample.outside && sample.clear,JSON.stringify(sample))
  return sample
}

// Some WebViews returned full-height hit boxes but squashed all glyphs
// above the rack. Compare text pixels in that strip only, in CSS pixels.
export async function checkShelfPaint(p:Page){
  const fields=['.swn-shelf-head strong','.swn-worn strong','.swn-find input','.swn-find button:first-of-type','.swn-refine']
  const {clip,regions}=await p.locator('[data-swn-inventory]').evaluate((shelf,fields)=>{
    const boxes=fields.map(field=>{
      const n=shelf.querySelector(field)!
      const {x,y,width,height}=n.getBoundingClientRect()
      return {field,x,y,width,height,font:parseFloat(getComputedStyle(n).fontSize)}
    })
    const x=Math.floor(Math.min(...boxes.map(b=>b.x))),y=Math.floor(Math.min(...boxes.map(b=>b.y)))
    const width=Math.ceil(Math.max(...boxes.map(b=>b.x+b.width)))-x
    const height=Math.ceil(Math.max(...boxes.map(b=>b.y+b.height)))-y
    if(x<0||y<0||x+width>innerWidth||y+height>innerHeight)throw Error('Shelf controls not in view')
    return {clip:{x,y,width,height},regions:boxes.map(b=>({...b,x:b.x-x,y:b.y-y}))}
  },fields)
  const style=fields.map(s=>'[data-swn-inventory] '+s+(s.endsWith('input')?'::placeholder':'')).join(',')+
    '{color:transparent!important;-webkit-text-fill-color:transparent!important;text-shadow:none!important}'
  const shot=async(style?:string)=>(await p.screenshot({clip,style,scale:'css'})).toString('base64')
  const actual=await shot(),hidden=await shot(style)
  const counts=await p.evaluate(async({actual,hidden,regions})=>{
    async function pixels(data:string){
      const png=new Blob([Uint8Array.from(atob(data),c=>c.charCodeAt(0))],{type:'image/png'})
      const image=await createImageBitmap(png)
      const canvas=document.createElement('canvas')
      canvas.width=image.width;canvas.height=image.height
      const ctx=canvas.getContext('2d')!
      try{ctx.drawImage(image,0,0)}finally{image.close()}
      return ctx.getImageData(0,0,canvas.width,canvas.height)
    }
    const a=await pixels(actual),b=await pixels(hidden)
    return regions.map(r=>{
      let rows=0
      for(let y=Math.ceil(r.y)+1;y<r.y+r.height-1;y++){
        for(let x=Math.ceil(r.x)+3;x<r.x+r.width-3;x++){
          const i=4*(y*a.width+x)
          if(Math.abs(a.data[i+1]!-b.data[i+1]!)>=32){rows++;break}
        }
      }
      return rows
    })
  },{actual,hidden,regions})
  for(const [i,r] of regions.entries())assert.ok(counts[i]!>=r.font*.5,r.field+' text rows '+counts[i]+' / '+r.font+'px')
  return counts
}
