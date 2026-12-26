import assert from 'node:assert/strict'
import type {Page} from 'playwright'

// Exercise redraw and withdrawal without importing any game markup.
export async function checkFormEdges(p:Page,url:string){
  await p.goto(url)
  await p.locator('#passages[data-sw-next]').waitFor()
  const state=await p.evaluateHandle(()=>{
    const page=document.querySelector('#passages > .passage')!
    const start=()=>document.dispatchEvent(new Event(':passageinit'))
    const end=()=>document.dispatchEvent(new Event(':passageend'))
    start()
    page.id='passage-settings'
    page.innerHTML='<div id="passage-content"><div id="settingsOptions"></div><div id="settingsDiv"><div class="settingsGrid"></div></div></div>'
    const grid=page.querySelector('.settingsGrid')!
    let clicks=0
    function row(text:string,owner=false){
      const group=document.createElement('div')
      group.className='settingsToggleItemWide'
      if(owner)group.setAttribute('data-sf-owner','fixture')
      const original=document.createTextNode(text)
      const make=()=>{
        const label=document.createElement('label')
        const input=document.createElement('input')
        input.type='checkbox'
        input.className='macro-checkbox'
        input.onclick=()=>{clicks++}
        label.append(input,' 岸线')
        return label
      }
      const left=make(),right=make()
      group.append(left,' ',original,' ',right)
      grid.append(group)
      return {group,original,left,right}
    }
    const a=row(' | '),b=row(' | 注释'),c=row(' | ',true)
    end()
    return {start,end,a,b,c,row,count:()=>clicks}
  })
  try{
    await p.waitForFunction(s=>s.a.original.data===' ',state)
    await state.evaluate(s=>s.a.left.click())
    assert.deepEqual(await state.evaluate(s=>[s.count(),s.b.original.data,s.c.original.data]),[1,' | 注释',' | '])
    const next=await state.evaluateHandle(s=>{
      s.a.group.remove()
      const edited=s.row(' | '),fresh=s.row('  |')
      return {edited,fresh}
    })
    await p.waitForFunction(n=>n.fresh.original.data===' ',next)
    assert.equal(await state.evaluate(s=>s.a.original.data),' | ')
    await next.evaluate(n=>{
      n.edited.original.data='新说明'
      n.fresh.group.setAttribute('data-sw-owner','other')
    })
    await p.waitForFunction(n=>n.fresh.original.data==='  |',next)
    await next.evaluate(n=>n.fresh.group.removeAttribute('data-sw-owner'))
    await p.waitForFunction(n=>n.fresh.original.data===' ',next)
    await state.evaluate(s=>s.start())
    assert.deepEqual(await next.evaluate(n=>[
      n.edited.original.data,n.fresh.original.data,n.fresh.original.nextSibling?.nextSibling===n.fresh.right
    ]),['新说明','  |',true])
    await next.dispose()
  }finally{await state.dispose()}
}
