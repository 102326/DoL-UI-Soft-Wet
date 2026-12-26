import assert from 'node:assert/strict'
import type {Page} from 'playwright'
import {settle} from './desk-settings.mts'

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
    const frame=document.querySelector('#ui-bar')!
    const strip=frame.querySelector<HTMLElement>('#mobileStats')
    const status=strip?.getBoundingClientRect()
    const fixed=!frame.matches('.stowed[data-swn-fitting]') || !strip || !status?.height ||
      (strip.offsetParent===null && status.top>=0 && status.bottom<=innerHeight+1 &&
       status.left>=0 && status.right<=innerWidth+1 && getComputedStyle(strip).pointerEvents!=='none')
    const aux=[...document.querySelectorAll('[data-swn-more],#wardrobeList[data-swn-aux]')]
    return {names,blocked,fixed,mode:frame.getAttribute('data-swn-overview'),height:summary.clientHeight,
      compact:summary.textContent.trim().length>15 || summary.clientHeight<=parseFloat(getComputedStyle(summary).lineHeight)+22,
      centered:getComputedStyle(selected).justifyContent==='center' && parseFloat(s.width)>0 && Math.abs(midpoint-selected.clientWidth/2)<=1,
      outside:aux.every(n=>{
        const r=n.getBoundingClientRect()
        return !r.height || r.bottom<=rect.top+1 || r.top>=rect.bottom-1 || r.left>=rect.right-1 || r.right<=rect.left+1
      }),
      clear:!frame.matches('.stowed[data-swn-fitting]') || getComputedStyle(frame).backgroundColor==='rgba(0, 0, 0, 0)'}
  })
  assert.equal(sample.names.length,11,JSON.stringify(sample))
  assert.ok(['腿饰','鞋子'].every(label=>sample.names.includes(label)),JSON.stringify(sample))
  assert.deepEqual(sample.blocked,[],JSON.stringify(sample))
  assert.ok(sample.fixed && sample.centered && sample.compact && sample.outside && sample.clear,JSON.stringify(sample))
  return sample
}
