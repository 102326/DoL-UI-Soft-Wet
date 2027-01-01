import assert from 'node:assert/strict'
import type {Page} from 'playwright'
import {exerciseOverlay} from './overlay-path.mts'
import {makeInventory,once,saveCycle} from './save-cycle.mts'
import {socialCheckpoint} from './social-health.mts'
import {settle} from './desk-settings.mts'

export async function checkPageFind(p:Page,report:(line:string)=>void){
  const owner=await makeInventory(p)
  const area=p.locator('#customOverlayContent')
  const find=p.locator('[data-swn-find]')
  const input=find.locator('input')
  const count=find.locator('output')
  const cycle=await saveCycle(p,owner)
  const people=()=>area.locator('.relation-box .relation-name').evaluateAll(list=>
    list.filter(n=>n.getClientRects().length).map(n=>[n.textContent.trim(),n.closest('.relation-box')?.textContent]))
  async function test(kind:'social'|'journal'){
    const inspect=await socialCheckpoint(p,'patched')
    let snapshot:Awaited<ReturnType<typeof people>>=[]
    await exerciseOverlay(p,kind,'rail',async()=>{
      if(kind==='social'){
        await inspect()
        snapshot=await people()
        assert.ok(snapshot.length)
      }
      await settle(p)
      const query=kind==='journal'?'收藏品':snapshot.at(-1)![0]!
      const notes=area.locator('textarea')
      const original=await notes.evaluateAll(rows=>rows.map(n=>(n as HTMLTextAreaElement).value))
      await area.evaluate(n=>n.scrollTop=40)
      const top=await area.evaluate(n=>n.scrollTop)
      await once(find.getByRole('button',{name:'本页查找'}))
      assert.equal(await input.inputValue(),'')
      assert.ok(await input.evaluate(n=>n.matches(':focus')))
      await input.dispatchEvent('compositionstart')
      await input.fill(query)
      await input.press('Enter')
      assert.equal(await count.textContent(),'0/0')
      await input.dispatchEvent('compositionend')
      assert.match(await count.innerText(),/^1\/[1-9]/)
      assert.ok(await area.evaluate((n,q)=>{
        const r=CSS.highlights.get('swn-page-match')?.values().next().value as Range|undefined
        if(!r||!n.contains(r.startContainer)||r.toString()!==q)return false
        const rect=r.getBoundingClientRect(),box=n.getBoundingClientRect()
        return rect.height>0 && rect.bottom>box.top && rect.top<box.bottom
      },query))
      const originalSize=p.viewportSize()!
      for(const size of [{width:390,height:600},{width:320,height:420},originalSize]){
        await p.setViewportSize(size)
        await settle(p)
        const measured=await find.evaluate(n=>{
          const input=n.shadowRoot!.querySelector('input')!
          const button=n.shadowRoot!.querySelector('button:last-child')!
          const field=input.getBoundingClientRect(),end=button.getBoundingClientRect()
          const r=CSS.highlights.get('swn-page-match')?.values().next().value as Range
          const rect=r.getBoundingClientRect()
          const box=document.querySelector('#customOverlayContent')!.getBoundingClientRect()
          return {focus:input.matches(':focus'),fits:field.width>=44 && field.left>=0 &&
            end.right<=innerWidth && end.bottom<=innerHeight,visible:rect.bottom>box.top && rect.top<Math.min(box.bottom,innerHeight)}
        })
        assert.deepEqual(measured,{focus:true,fits:true,visible:true},kind+' '+size.width+' '+JSON.stringify(measured))
      }
      // A second visible occurrence and an owned control in this real window.
      const probe=await area.evaluateHandle((n,q)=>{
        const group=document.createElement('details')
        const summary=document.createElement('summary')
        summary.textContent='测试分组'
        const text=document.createElement('span')
        text.textContent=q
        const privateNode=document.createElement('span')
        privateNode.dataset.swnPrivate='probe'
        privateNode.textContent=q
        group.append(summary,text,privateNode)
        n.append(group)
        return {group,text}
      },query)
      await settle(p)
      const total=Number((await count.innerText()).split('/')[1])
      await probe.evaluate(({group})=>group.open=true)
      await settle(p)
      assert.equal(await count.innerText(),'1/'+(total+1))
      await input.press('Shift+Enter')
      assert.ok(await probe.evaluate(({text})=>{
        const range=CSS.highlights.get('swn-page-match')?.values().next().value as Range
        return text.contains(range.startContainer)
      }))
      await once(find.getByRole('button',{name:'下一个匹配'}))
      assert.equal(await count.innerText(),'1/'+(total+1))
      await probe.evaluate(({group})=>group.remove())
      await probe.dispose()
      await settle(p)
      assert.equal(await count.innerText(),'1/'+total)
      await input.fill('不应存在的条件……')
      assert.equal(await count.textContent(),'0/0')
      await input.fill(query)
      await input.press('Escape')
      await settle(p)
      assert.ok(await find.locator('button').evaluate(n=>n.matches(':focus')))
      assert.ok(Math.abs((await area.evaluate(n=>n.scrollTop))-top)<=1)
      assert.deepEqual(await notes.evaluateAll(rows=>rows.map(n=>(n as HTMLTextAreaElement).value)),original)
      if(kind==='social')assert.deepEqual(await people(),snapshot)
      const other=await area.evaluateHandle(n=>{
        const owner=document.createElement('span')
        owner.dataset.sfOwner='probe'
        return n.appendChild(owner)
      })
      await find.waitFor({state:'detached'})
      await other.evaluate(n=>n.remove())
      await other.dispose()
    })
    assert.equal(await find.count(),0)
    assert.ok(!await p.evaluate(()=>CSS.highlights.has('swn-page-match')))
    return snapshot
  }
  try{
    await test('journal')
    const before=await test('social')
    report('Journal and social: IME, native text, result bounds, empty result, notes, scroll and focus')
    await cycle.save()
    await cycle.load('direct')
    await settle(p)
    assert.deepEqual(await test('social'),before)
    await test('journal')
    report('One verified save/load, same visible names and relations, clean reopening and return to original buttons')
  }finally{await cycle.close()}
}
