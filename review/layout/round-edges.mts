import assert from 'node:assert/strict'
import type {Page} from 'playwright'

export async function checkRoundChanges(p:Page){
  await p.reload()
  const source=p.locator('#passage-lighthouse')
  const choices=source.locator('fieldset input')
  const labels=source.locator('fieldset label')
  const note=source.locator('[data-swn-round-summary]')
  const locate=note.locator('button')
  const clear=async()=>assert.equal(await p.locator('[data-swn-round-summary],[data-swn-round-next],[data-swn-round-option],[data-swn-round-insets]').count(),0)
  const end=source.locator('#next')
  const point=choices.nth(1)
  await labels.nth(1).tap()
  await note.waitFor()
  // A native row may disappear between pointerdown and pointerup. A
  // replacement at the same position must not inherit the pending click.
  await end.scrollIntoViewIfNeeded()
  const box=await end.locator('a').boundingBox()
  assert.ok(box)
  await p.mouse.move(box.x+box.width/2,box.y+box.height/2)
  await p.mouse.down()
  await source.locator('details button').last().evaluate(n=>(n as HTMLButtonElement).click())
  await p.mouse.up()
  assert.equal(await p.locator('#log').textContent(),'已交班 0 次')
  assert.ok(await locate.isDisabled())
  await labels.nth(1).tap()
  // A ticking counter is neither a redraw nor a selection change. Count
  // actual geometry reads instead of attributing frame time to the adapter.
  const reads=await source.evaluate(async root=>{
    const timer=document.createElement('span')
    const widget=document.createElement('label')
    widget.dataset.sfOwner='sample'
    widget.append(timer)
    root.append(widget)
    await Promise.resolve()
    const node=root.querySelector<HTMLElement>('input:checked')!.closest('label')!
    const rects=node.getClientRects.bind(node)
    let reads=0
    node.getClientRects=()=>{reads++;return rects()}
    for(let i=0;i<20;i++){
      timer.style.opacity=String(.1+i*.03)
      timer.textContent=String(i)
      await Promise.resolve()
    }
    Reflect.deleteProperty(node,'getClientRects')
    widget.remove()
    return reads
  })
  assert.equal(reads,0,'unrelated updates must not remeasure the chosen row')

  // Silent native property changes are not observable with a mutation
  // observer. A locator still must not focus a stale or different target.
  await choices.first().evaluate(n=>{(n as HTMLInputElement).checked=true})
  await locate.tap()
  assert.match(await note.innerText(),/校准雾钟/)
  assert.equal(await source.locator('input:focus').count(),0)
  await locate.tap()
  assert.ok(await choices.first().evaluate(n=>n.matches(':focus:checked')))
  await labels.nth(1).tap()
  await point.evaluate(n=>n.setAttribute('aria-disabled','true'))
  assert.ok(await locate.isDisabled())
  await point.evaluate(n=>n.removeAttribute('aria-disabled'))
  await labels.nth(1).evaluate(n=>n.setAttribute('hidden',''))
  assert.ok(await labels.nth(1).isHidden())
  assert.ok(await locate.isDisabled())
  await labels.nth(1).evaluate(n=>n.removeAttribute('hidden'))
  assert.ok(await locate.isEnabled())
  await source.locator('fieldset').evaluate(n=>n.setAttribute('disabled',''))
  assert.ok(await locate.isDisabled())
  await source.locator('fieldset').evaluate(n=>n.removeAttribute('disabled'))
  await labels.nth(1).evaluate(n=>{n.lastChild!.textContent='调校北岬灯光'})
  assert.match(await note.innerText(),/调校北岬灯光/)
  assert.equal(await p.locator('#log').textContent(),'已交班 0 次')

  // Foreign nodes, an ambiguous Next and an unknown passage must all
  // remain native. Restore the exact nodes to exercise late reattachment.
  const widget=await source.evaluateHandle(root=>{
    const node=document.createElement('div')
    node.dataset.sfOwner='sample'
    node.innerHTML='<label style="color:rgb(248, 200, 128)"><input type="radio" name="private" id="radiobutton-leftaction-9">独立小工具</label>'
    root.append(node)
    return node
  })
  const extra=source.locator('[data-sf-owner] label')
  assert.ok(await extra.evaluate(n=>!n.hasAttribute('data-swn-round-option') && getComputedStyle(n).color==='rgb(248, 200, 128)'))
  await extra.tap()
  assert.ok(await point.isChecked())
  assert.match(await note.innerText(),/调校北岬灯光/)
  await widget.evaluate(n=>n.remove())
  await widget.dispose()
  await source.locator('.duties').evaluate(n=>n.setAttribute('data-sw-owner','module'))
  await clear()
  await source.locator('.duties').evaluate(n=>n.removeAttribute('data-sw-owner'))
  await note.waitFor()
  await end.evaluate(n=>n.append(n.firstElementChild!.cloneNode(true)))
  await clear()
  await end.locator('a').last().evaluate(n=>n.remove())
  await note.waitFor()
  await point.evaluate(n=>n.setAttribute('name','other'))
  await clear()
  await point.evaluate(n=>n.setAttribute('name','radiobutton-leftaction'))
  await note.waitFor()
  await source.evaluate(n=>{(n as HTMLElement).dataset.passage='Ordinary'})
  await clear()
  await source.evaluate(n=>{(n as HTMLElement).dataset.passage='Possessed Fight'})
  await note.waitFor()
  await end.evaluate(n=>n.setAttribute('hidden',''))
  await clear()
  await end.evaluate(n=>n.removeAttribute('hidden'))
  await note.waitFor()
  const style=await p.addStyleTag({content:'.closed-duty{display:none}'})
  await labels.nth(1).evaluate(n=>n.classList.add('closed-duty'))
  assert.ok(await labels.nth(1).isHidden())
  assert.ok(await locate.isDisabled())
  await labels.nth(1).evaluate(n=>n.classList.remove('closed-duty'))
  await style.evaluate(n=>n.parentNode!.removeChild(n))
  assert.ok(await locate.isEnabled())
  await source.evaluate(n=>{
    const header=document.createElement('div')
    header.id='passage-header'
    n.prepend(header)
  })
  await clear()
  await source.locator('#passage-header').evaluate(n=>n.remove())
  await note.waitFor()
  await source.locator('.duties').evaluate(n=>n.replaceWith(n.cloneNode(true)))
  assert.equal(await note.count(),1)
  await locate.tap()
  assert.ok(await point.evaluate(n=>n.matches(':focus:checked')))

  // The same content wrapped in three zones must exclude the two ends.
  await source.evaluate(page=>{
    const parts=['header','content','footer'].map(id=>{
      const n=document.createElement('div')
      n.id='passage-'+id
      return n
    })
    parts[0]!.innerHTML='<label><input type="radio" name="pre" id="radiobutton-leftaction-8">站台</label>'
    parts[1]!.append(...page.childNodes)
    parts[2]!.innerHTML='<span id="next"><a data-passage="Possessed Fight">站外</a></span>'
    page.append(...parts)
  })
  assert.equal(await source.locator('#passage-content [data-swn-round-option]').count(),4)
  assert.equal(await source.locator('#passage-header [data-swn-round-option],#passage-footer [data-swn-round-next]').count(),0)
  await source.locator('#passage-footer').evaluate(n=>n.remove())
  await clear()
  await source.evaluate(n=>{const el=document.createElement('div');el.id='passage-footer';n.append(el)})
  await note.waitFor()
  const retired=await locate.elementHandle()
  assert.ok(retired)
  await p.evaluate(()=>document.dispatchEvent(new Event(':passageinit')))
  await clear()
  await retired.evaluate(button=>(button as HTMLButtonElement).click())
  await retired.dispose()
  await clear()
  await labels.first().tap()
  assert.ok(await choices.first().isChecked())
  await p.evaluate(()=>document.dispatchEvent(new Event(':passageend')))
  await note.waitFor()
  assert.equal(await note.count(),1)
  await source.getByText('回到栈道',{exact:true}).tap()
  await clear()
  assert.equal(await p.locator('#passage-content').count(),1)
  await p.reload()
  await note.waitFor()
  const mounted=await source.elementHandle()
  assert.ok(mounted)
  await mounted.evaluate(n=>n.remove())
  await clear()
  assert.equal(await mounted.evaluate(n=>n.querySelectorAll('[data-swn-round-option],[data-swn-round-summary],[data-swn-round-next]').length),0)
  await mounted.evaluate(n=>{
    document.querySelector('#passages')!.append(n)
    document.dispatchEvent(new Event(':passageend'))
  })
  await mounted.dispose()
  assert.equal(await note.count(),1,'a previously detached source can be entered again')
  await p.evaluate(()=>window.dispatchEvent(new PageTransitionEvent('pagehide')))
  await clear()
  assert.equal(await p.locator('#sw-next-settings').count(),0)
  await labels.first().tap()
  assert.ok(await choices.first().isChecked())
  await clear()
}
