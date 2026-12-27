import assert from 'node:assert/strict'
import type {Page} from 'playwright'
import {settle} from './desk-settings.mts'
import {exerciseOverlay} from './overlay-path.mts'

export async function checkJumps(p:Page,report:(s:string)=>void){
  const area=p.locator('#customOverlayContent')
  const strip=p.locator('#customOverlay #overlayTabs > [data-swn-jumps]')
  const close=p.locator('#customOverlayTitle .customOverlayClose')
  for(const [kind,selector,name,count] of [
    ['social','.relation-display > span.gold','知名度',4],
    ['characteristics','.characteristics-display > span.gold','学校成绩',6],
    ['journal',':scope > h1','收藏品',2],
    ['options',':scope > .settingsGrid > .settingsHeader','地图',5]
  ] as const){
    await exerciseOverlay(p,kind,'rail',async()=>{
      await strip.waitFor({timeout:2200}).catch(async e=>{
        const facts=await area.evaluate(n=>[n.clientHeight,n.scrollHeight,n.parentElement?.dataset.overlay,
          document.querySelector('#passages')?.getAttribute('data-swn-window'),n.querySelectorAll(':scope > h1').length,n.closest('[hidden],.hidden,[inert],[aria-hidden=true]')?.id])
        throw Error(kind+' jump strip '+JSON.stringify(facts),{cause:e})
      })
      const target=area.locator(selector).filter({hasText:name})
      const jump=strip.getByRole('button',{name:'跳至'+name,exact:true})
      const home=strip.getByRole('button',{name:'回顶'})
      const n=await strip.locator('div button').count()
      assert.ok(n>=count,kind+' headings '+n)
      const record=await target.evaluateHandle(node=>{
        const hits={clicks:0}
        const events=new AbortController()
        node.addEventListener('click',()=>hits.clicks++,{signal:events.signal})
        return {node,hits,events}
      })
      try{
        for(const width of [1280,320] as const){
          const small=width===320
          await p.emulateMedia({reducedMotion:small?'reduce':'no-preference'})
          await p.setViewportSize({width,height:small?700:800})
          await settle(p)
          const initial=await p.evaluate(()=>window.scrollY)
          if(small && kind==='journal'){
            const fits=await strip.evaluate(header=>{
              const row=header.querySelector('div')!
              const end=row.getBoundingClientRect().right
              return [...row.querySelectorAll('button')].slice(0,2).every(button=>{
                const r=button.getBoundingClientRect()
                return r.width>=44 && r.height>=44 && r.right<=end+1 &&
                  button.contains(document.elementFromPoint(r.left+r.width/2,r.top+r.height/2))
              })
            })
            assert.ok(fits,'The first two journal jumps should fit beside the fixed return button')
          }
          await jump.tap()
          if(!small)await p.waitForFunction(r=>{
            const area=r.node.closest('#customOverlayContent')!
            const top=area.getBoundingClientRect().top
            return area.scrollTop>0 && (r.node.getBoundingClientRect().top-top<10 || area.scrollTop>=area.scrollHeight-area.clientHeight-1)
          },record)
          await settle(p)
          const check=await strip.evaluate((header,r)=>{
            const node=r.node.getBoundingClientRect(),bar=header.getBoundingClientRect()
            const area=header.closest('#customOverlay')!.lastElementChild!,box=area.getBoundingClientRect()
            return {first:Math.round(node.top-bar.bottom),last:Math.round(box.bottom-node.bottom),
              origin:Math.round(box.top-bar.bottom),overflow:area.scrollWidth-area.clientWidth,
              inner:header.querySelector('div')!.scrollWidth-header.querySelector('div')!.clientWidth,
              click:r.hits.clicks,top:area.scrollTop}
          },record)
          assert.ok(check.first>=0 && check.last>=0 && check.origin>=0 && check.origin<=24 &&
            check.overflow<=1 && check.click===0 && check.top>0,kind+' '+width+' '+JSON.stringify(check))
          if(small && count>=4)assert.ok(check.inner>0)
          assert.ok(await close.evaluate(el=>{
            const r=el.getBoundingClientRect()
            return el.contains(document.elementFromPoint(r.x+r.width/2,r.y+r.height/2))
          }))
          await home.tap()
          if(!small)await p.waitForFunction(()=>document.querySelector('#customOverlayContent')?.scrollTop===0)
          assert.equal(await area.evaluate(el=>el.scrollTop),0)
          assert.equal(await p.evaluate(()=>window.scrollY),initial)
        }
        if(kind==='journal'){
          const retired=await jump.elementHandle()
          await p.locator('#overlayTabs > button').nth(1).tap()
          await p.locator('#journalNotesTextarea').waitFor()
          await settle(p)
          assert.equal(await strip.getByRole('button',{name:'跳至'+name}).count(),0)
          await retired!.evaluate(b=>{if(b instanceof HTMLButtonElement)b.click()})
          assert.equal(await area.evaluate(n=>n.scrollTop),0)
          await retired!.dispose()
        }
        report(kind+' · '+n+' original headings, 1280 / 320 px at 120%, inner scroll, reduced motion, no title click')
      }finally{
        await record.evaluate(r=>r.events.abort())
        await record.dispose()
        await p.setViewportSize({width:1280,height:800})
        await p.emulateMedia({reducedMotion:'no-preference'})
        await settle(p)
      }
    })
    assert.equal(await p.locator('[data-swn-jumps]').count(),0)
  }
}
