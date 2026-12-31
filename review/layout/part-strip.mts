import assert from 'node:assert/strict'
import type {Page} from 'playwright'
import {settle} from './desk-settings.mts'
import {swipeTabs} from './input-check.mts'
import {wholeTabs,fitText} from './phone-fit.mts'

// Drive the strip from the player's current viewpoint. No locator action
// may auto-scroll the next category into view before the centre check.
export async function checkPartStrip(p:Page){
  const initial=await p.evaluate(()=>({width:innerWidth,height:innerHeight}))
  const bar=p.locator('#wardrobeLinks')
  const next=p.locator('[data-swn-part-next]')
  const turns=await bar.evaluateHandle(group=>{
    const labels:string[]=[]
    const track=(e:Event)=>{
      const tab=e.target instanceof Element && e.target.closest('#wardrobeLinks > a')
      if(tab)labels.push(tab.textContent.trim())
    }
    group.addEventListener('click',track,true)
    return {labels,clear:()=>group.removeEventListener('click',track,true)}
  })
  try{
    await p.setViewportSize({width:390,height:700})
    await p.locator('[data-swn-part-bar][data-swn-wardrobe=compact]').waitFor()
    if(await p.locator('[data-swn-shade]').count())await p.keyboard.press('Escape')
    await p.locator('#ui-bar.stowed[data-swn-overview=sheet]').waitFor()
    await p.locator('[data-swn-shade]').waitFor({state:'detached'})
    await p.evaluate(()=>window.scrollTo({top:0,behavior:'instant'}))
    await settle(p)
    const header=async()=>p.evaluate(()=>{
      const rect=(s:string)=>document.querySelector(s)!.getBoundingClientRect()
      return [scrollY,rect('#wardrobeLinks').top,rect('.swn-worn').top,rect('.swn-find').top]
    })
    const before=await header()
    await fitText(bar.locator('a'),2)
    await swipeTabs(bar,'left')
    await swipeTabs(bar,'right')
    assert.equal(await p.locator('[data-swn-shade]').count(),0)
    const seen=new Set<string>()
    for(let i=0;i<13;i++){
      await wholeTabs(bar,'a')
      const names=await bar.evaluate(el=>{
        const r=el.getBoundingClientRect()
        return [...el.querySelectorAll('a')].filter(a=>{
          const b=a.getBoundingClientRect()
          return b.width>=44 && b.height>=44 && b.left>=r.left-1 && b.right<=r.right+1 &&
            a.contains(document.elementFromPoint(b.x+b.width/2,b.y+b.height/2))
        }).map(a=>a.textContent.trim())
      })
      for(const name of names)seen.add(name)
      const end=await next.evaluate(n=>n.hasAttribute('data-end'))
      await next.tap()
      await settle(p)
      if(end)break
    }
    assert.equal(seen.size,11,[...seen].join(','))
    assert.equal(await bar.evaluate(n=>n.scrollLeft),0)
    const active=bar.locator('a.selected')
    await active.focus()
    const focused=async()=>bar.evaluate(group=>{
      const tab=document.activeElement!
      const r=tab.getBoundingClientRect(),view=group.getBoundingClientRect()
      if(!group.contains(tab) || r.left<view.left-1 || r.right>view.right+1 ||
        !tab.contains(document.elementFromPoint(r.x+r.width/2,r.y+r.height/2)))return null
      return tab.textContent.trim()
    })
    assert.equal(await focused(),'头饰')
    await p.keyboard.press('End')
    await settle(p)
    assert.equal(await focused(),'鞋子')
    await p.keyboard.press('ArrowLeft')
    assert.equal(await focused(),'腿饰')
    assert.deepEqual(await turns.evaluate(t=>t.labels),[])
    for(const [key,name,apply] of [['ArrowRight','鞋子','Enter'],['Home','头饰','Space']] as const){
      await p.keyboard.press(key)
      assert.equal(await focused(),name)
      await p.keyboard.press(apply)
      await p.locator('.swn-shelf-head strong').filter({hasText:name}).waitFor()
      await settle(p)
      assert.equal(await focused(),name)
      assert.equal(await active.textContent(),name)
      const after=await header()
      assert.ok(after.every((v,i)=>Math.abs(v-before[i]!)<=1),JSON.stringify({before,after}))
    }
    assert.deepEqual(await turns.evaluate(t=>t.labels),['鞋子','头饰'])
  }finally{
    await turns.evaluate(t=>t.clear())
    await turns.dispose()
    await p.setViewportSize(initial)
    await p.locator('[data-swn-part-bar][data-swn-wardrobe=wide]').waitFor()
    if(await p.locator('#ui-bar.stowed').count())await p.locator('#ui-bar-toggle').tap()
    await p.locator('#ui-bar:not(.stowed)[data-swn-overview=desk]').waitFor()
    await settle(p)
  }
}
