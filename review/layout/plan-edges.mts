import assert from 'node:assert/strict'
import {checkLayoutProbe} from './diagnostics.mts'
import type {Page} from 'playwright'
import {settle} from './desk-settings.mts'
import {checkTone} from './tone.mts'

export async function checkPlanEdges(p:Page,url:string){
  await p.goto(url+'?round')
  await p.locator('[data-swn-round-summary]').waitFor()
  const record=await p.evaluateHandle(()=>{
    const page=document.querySelector('#passage-lighthouse')!
    page.id='passage-possessed-fight'
    const list=document.createElement('div')
    list.id='listContainer'
    for(const group of ['leftaction','rightaction','feetaction']){
      const n=document.createElement('div')
      n.id=group
      n.className='radioControl'
      n.innerHTML='<span class="gold">巡查</span><br>'+['南岸','东岸'].map((label,i)=>
        '<label><input class="macro-radiobutton" type="radio" name="radiobutton-'+group+'" id="radiobutton-'+group+'-'+i+'" '+(i?'':'checked')+'><span>'+label+'</span></label>').join('<br>')
      list.append(n)
    }
    const auxiliary=document.createElement('select')
    auxiliary.id=auxiliary.name='listbox-undresslefttarget'
    auxiliary.className='macro-listbox'
    auxiliary.add(new Option('海岸'))
    list.querySelector('#radiobutton-leftaction-1')!.parentElement!.append(auxiliary)
    const extra=document.createElement('button')
    extra.textContent='望远镜'
    const hits={submit:0,foreign:0}
    extra.onclick=()=>hits.foreign++
    list.lastElementChild!.append(extra)
    page.querySelector('fieldset')!.replaceWith(list)
    const next=page.querySelector<HTMLAnchorElement>('#next a')!
    next.className='link-internal macro-link'
    next.setAttribute('role','link')
    next.removeAttribute('aria-disabled')
    next.onclick=e=>{e.preventDefault();hits.submit++}
    return {hits,next,list,extra}
  })
  const bar=p.locator('[data-swn-round-plan]')
  const send=bar.getByText('提交本轮')
  await bar.waitFor()
  try{
    await checkLayoutProbe(p,{round:'expanded'})
    assert.equal(await bar.locator('[data-part]').count(),2)
    assert.deepEqual(await p.locator('#leftaction > label').evaluateAll(labels=>
      labels.map(n=>getComputedStyle(n).boxShadow.includes('inset'))),[true,false])
    await record.evaluate(r=>{
      const mouth=document.createElement('div')
      mouth.id='mouthaction'
      mouth.className='listsControl'
      mouth.innerHTML='<span class="gold">通讯</span><span class="red">前方有雾</span>'+
        '<span id="mouthactionSelect" class="flavorText">'+
        '<select class="macro-listbox" id="listbox-mouthaction" name="listbox-mouthaction"><option>报告</option></select></span>'+
        '<div id="mouthactionDifficulty"></div>'
      r.list.append(mouth)
    })
    const notice=bar.locator('[data-part=mouthaction]')
    await notice.waitFor()
    assert.match(await notice.innerText(),/有提醒/)
    assert.ok((await notice.getAttribute('title'))?.includes('前方有雾'))
    const warning=p.locator('#mouthaction > span.red')
    assert.ok(await warning.isVisible())
    await warning.evaluate(n=>n.append(document.createElement('button')))
    await notice.waitFor({state:'detached'})
    await bar.getByText('聚焦编辑').click()
    assert.ok(await warning.locator('button').isVisible())
    await p.locator('#mouthaction').evaluate(n=>n.remove())
    await bar.getByText('全部展开').click()
    await bar.getByText('聚焦编辑').click()
    await checkLayoutProbe(p,{round:'focused'})
    const right=p.locator('#rightaction')
    assert.ok(await right.isHidden())
    const foreign=p.getByText('望远镜')
    await foreign.click()
    await record.evaluate(r=>{
      const previous=r.list.querySelector('#rightaction')!
      const replacement=previous.cloneNode(true) as HTMLElement
      replacement.append(r.extra)
      previous.replaceWith(replacement)
    })
    await bar.locator('[data-part=rightaction]').waitFor({state:'detached'})
    assert.ok(await bar.locator('[data-part=feetaction]').isVisible())
    assert.ok(await right.isVisible())
    await foreign.click()
    await record.evaluate(r=>r.list.lastElementChild!.append(r.extra))
    await bar.waitFor()
    await bar.locator('[data-part=leftaction]').click()
    await p.locator('#radiobutton-leftaction-1').click()
    assert.equal(await bar.locator('[data-changed]').count(),1)
    await send.scrollIntoViewIfNeeded()
    await settle(p)
    await checkTone(send,'bevel')
    await send.evaluate((b,r)=>{
      const input=r.list.querySelector<HTMLInputElement>('#radiobutton-rightaction-1')!
      input.replaceWith(input.cloneNode(true))
      if(b instanceof HTMLButtonElement)b.click()
    },record)
    assert.deepEqual(await record.evaluate(r=>r.hits),{submit:0,foreign:2})
    await record.evaluate(r=>r.next.setAttribute('aria-disabled','true'))
    await settle(p)
    assert.ok(await send.isDisabled())
    await record.evaluate(r=>r.next.removeAttribute('aria-disabled'))
    await send.evaluate(b=>{
      const page=b.closest<HTMLElement>('.passage')!
      page.inert=true
      if(b instanceof HTMLButtonElement)b.click()
    })
    assert.deepEqual(await record.evaluate(r=>r.hits),{submit:0,foreign:2})
    await bar.evaluate(b=>{b.closest<HTMLElement>('.passage')!.inert=false})
    assert.equal(await bar.locator('[data-changed]').count(),1)
    await send.evaluate(b=>{if(b instanceof HTMLButtonElement){b.click();b.click()}})
    await bar.getByText('原始布局').click()
    await checkLayoutProbe(p,{round:'manual'})
    await p.locator('[data-swn-round-restore]').click()
    assert.ok(await send.isDisabled())
    assert.deepEqual(await record.evaluate(r=>r.hits),{submit:1,foreign:2})
    await record.evaluate(r=>{
      const page=r.list.closest<HTMLElement>('.passage')!
      page.dataset.passage='Native exercise'
      r.next.dataset.passage='Native exercise'
      // Matching links outside a native combat must not become shortcuts.
      Reflect.set(window,'SugarCube',{State:{passage:'Native exercise',variables:{combat:0}},
        Story:{get:()=>({domId:page.id})}})
    })
    await bar.waitFor({state:'detached'})
    assert.equal(await p.locator('[data-swn-actions],[data-swn-turns],[data-swn-round-next]').count(),0)
    assert.ok(await foreign.isVisible())
  }finally{await record.dispose()}
}
