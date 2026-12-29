import assert from 'node:assert/strict'
import type {Locator} from 'playwright'

// Compare a real control with and without its decorative ink. Corners
// outside a rounded hit area may already miss, so compare the pattern.
export async function checkTone(target:Locator,kind:'bevel'|'squircle'){
  const result=await target.evaluate(async (button,kind)=>{
    const root=button.getRootNode() as Document|ShadowRoot
    const container=root instanceof Document?root.head:root
    const anchor=button.closest('[data-swn-round-plan],.tool-frame')!
    await Promise.allSettled(anchor.getAnimations().map(a=>a.finished))
    const sample=()=>{
      const box=button.getBoundingClientRect()
      const hit=(x:number,y:number)=>button.contains(root.elementFromPoint(x,y))
      return {rect:[box.x,box.y,box.width,box.height],
        center:hit(box.x+box.width/2,box.y+box.height/2),
        corners:[1,4,8].flatMap(d=>[box.x+d,box.right-d].flatMap(x=>[box.y+d,box.bottom-d].map(y=>hit(x,y)))),
        outline:getComputedStyle(button).outline,order:button.tabIndex,focused:button.matches(':focus')}
    }
    const ink=getComputedStyle(button,'::before')
    const before=sample()
    const shape=ink.getPropertyValue('corner-shape')
    const evidence={before,shape,supported:CSS.supports('corner-shape',kind),radius:parseFloat(ink.borderRadius),
      control:getComputedStyle(button).getPropertyValue('corner-shape'),pointer:ink.pointerEvents,painted:ink.content}
    const style=document.createElement('style')
    style.textContent=':is([data-swn-round-plan],.tool-frame) button::before{content:none!important}'
    container.append(style)
    try{return {...evidence,after:sample(),without:getComputedStyle(button,'::before').content}}
    finally{style.remove()}
  },kind)
  assert.equal(result.pointer,'none')
  assert.equal(result.without,'none')
  assert.notEqual(result.painted,'none')
  assert.ok(result.radius>0 && result.before.center,JSON.stringify(result))
  if(result.supported)assert.notEqual(result.shape,result.control)
  assert.deepEqual(result.before,result.after,'Decoration changed a hit, bounds, focus or tab order')
}
