import assert from 'node:assert/strict'
import type {Page} from 'playwright'
import {once} from './save-cycle.mts'
import {rail} from './visual-title.mts'
import {settle} from './desk-settings.mts'

// Enter through the opening story. The test battle does not have the
// auxiliary target lists present in the first round of the tutorial.
export async function checkTutorial(p:Page,report:(s:string)=>void,fixed=false){
  const page=p.locator('#passages > .passage:not(.passage-out)')
  const panel=page.locator('[data-swn-round-plan]')
  const jump=page.locator('[data-swn-round-jump]')
  const menu=page.locator('#cbtToggleMenu > .cbtToggle')
  const pref=page.locator('#listbox-optionscombatcontrols')
  const groups=page.locator('#listContainer > [data-swn-actions]')
  const changed=panel.locator('[data-changed]')
  const types=['radio','columnRadio','lists','limitedLists']
  await once(page.locator('a[data-passage="Domus Street"]'))
  await once(page.locator('a[data-passage="Tutorial"]'))
  await jump.waitFor()
  const ledger=await p.evaluateHandle(()=>{
    let changes=0,turns=0
    const events=new AbortController()
    document.addEventListener('change',e=>{
      if(e.target instanceof Element && e.target.closest('#listContainer'))changes++
    },{capture:true,signal:events.signal})
    document.addEventListener('click',e=>{
      if(e.target instanceof Element && e.target.closest('#next > a[data-passage="Tutorial"]'))turns++
    },{capture:true,signal:events.signal})
    return {events,read:()=>[changes,turns]}
  })
  const read=()=>ledger.evaluate(r=>r.read())
  try{
    for(const [i,mode] of types.entries()){
      const list=page.locator('#listContainer > #leftaction.'+mode+'Control')
      await list.waitFor()
      await jump.waitFor()
      await settle(p)
      assert.equal(await page.getAttribute('id'),'passage-tutorial')
      assert.equal(await page.locator('.error').count(),0)
      const ids=await page.locator('#listContainer > div').evaluateAll(nodes=>nodes.map(n=>[n.id,n.className,n.hasAttribute('data-swn-actions')]))
      assert.equal(await groups.count(),6,JSON.stringify(ids))
      assert.equal(await panel.locator('[data-part]').count(),6)
      assert.equal(await changed.count(),0)
      assert.ok(await jump.evaluate(n=>{
        const r=n.getBoundingClientRect()
        return r.height>=44 && r.top>=0 && r.bottom<=innerHeight &&
          n.contains(document.elementFromPoint(r.x+r.width/2,r.y+r.height/2))
      }),'Round entry must be reachable on the first screen')
      const before=await read()
      await once(jump)
      assert.ok(await panel.evaluate(n=>n.contains(document.activeElement) &&
        n.getBoundingClientRect().top>=-1 && n.getBoundingClientRect().bottom<innerHeight))
      if(i===0){
        assert.equal(await page.locator('#listbox-undresslefttarget,#listbox-undressrighttarget').count(),2)
        await once(panel.getByText('原始布局'))
        assert.equal(await page.locator('[data-swn-round-plan],[data-swn-round-jump],[data-swn-turns],[data-swn-actions]').count(),0)
        await once(page.locator('[data-swn-round-restore]'))
      }
      const left=panel.locator('[data-part=leftaction]')
      await once(panel.getByText('聚焦编辑'))
      await once(left)
      assert.equal(await page.locator('[data-swn-actions=closed]').count(),5)
      if(i<2){
        const controls=list.locator(':scope > label > input[type=radio]')
        const checkHighlight=async()=>{
          const mismatches=await controls.evaluateAll(fields=>fields.filter(el=>{
            const label=el.closest('label')!
            return getComputedStyle(label).boxShadow.includes('inset')!==(el as HTMLInputElement).checked
          }).map(el=>el.id))
          assert.deepEqual(mismatches,[],mode+' highlight must follow the radio, not a selected option')
        }
        const initial=controls.and(page.locator(':checked'))
        const old=await initial.getAttribute('id')
        assert.ok(old)
        await checkHighlight()
        await once(controls.and(page.locator(':enabled:not(:checked)')).first())
        assert.equal(await changed.count(),1)
        await checkHighlight()
        await once(list.locator('#'+old))
        await checkHighlight()
      }else{
        const field=list.locator('select#listbox-leftaction')
        const original=await field.evaluate(n=>(n as HTMLSelectElement).selectedIndex)
        const index=await field.evaluate(n=>[...(n as HTMLSelectElement).options].findIndex(o=>!o.selected && !o.disabled))
        assert.ok(original>=0 && index>=0)
        await field.selectOption({index})
        assert.equal(await changed.count(),1)
        assert.equal(await left.locator('span').innerText(),(await field.locator('option:checked').innerText()).trim())
        await field.selectOption({index:original})
      }
      assert.equal(await changed.count(),0)
      assert.deepEqual(await read(),[before[0]!+2,i])
      await once(panel.getByText('全部展开'))
      if(!fixed){
        await p.setViewportSize({width:320,height:480})
        await rail(p,false,once)
        await settle(p)
        assert.ok(await p.evaluate(()=>document.documentElement.scrollWidth<=innerWidth))
        const bad=await groups.evaluateAll(ns=>ns.filter(n=>n.scrollWidth>n.clientWidth+1).map(n=>n.id))
        assert.deepEqual(bad,[],mode+' narrow groups')
        await once(panel.locator('[data-part=rightaction]'))
        assert.ok(await page.locator('#rightaction').evaluate(el=>{
          const active=document.activeElement
          if(!active || !el.contains(active))return false
          const r=active.getBoundingClientRect()
          return active.contains(document.elementFromPoint(r.x+r.width/2,r.y+r.height/2))
        }),mode+' focused action behind the planner or footer')
        await p.setViewportSize({width:1280,height:800})
        await settle(p)
      }
      if(i<types.length-1){
        await once(menu)
        await pref.selectOption({index:i+1})
        if(await pref.isVisible())await once(menu)
      }
      const old=await panel.elementHandle()
      await once(panel.getByText('提交本轮'))
      await p.waitForFunction(n=>!n.isConnected,old)
      await old?.dispose()
      assert.deepEqual(await read(),[before[0]!+2,i+1])
      report('Opening tutorial · '+mode+', six groups, first-screen jump, edit and revert, one native turn')
    }
  }finally{
    await ledger.evaluate(r=>r.events.abort())
    await ledger.dispose()
  }
}
