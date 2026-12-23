import assert from 'node:assert/strict'
import {readFileSync} from 'node:fs'
import type {Page} from 'playwright'
import {settle} from './desk-settings.mts'

// Hold a single test-file read on the offline desk. Restore the API even
// when the chooser or an assertion fails before the read starts.
async function holdRead(page:Page){
  assert.equal(new URL(page.url()).protocol,'file:')
  return page.evaluateHandle(()=>{
    const original=File.prototype.arrayBuffer
    let resume!:()=>void
    const pending=new Promise<void>(resolve=>{resume=resolve})
    File.prototype.arrayBuffer=async function(){
      File.prototype.arrayBuffer=original
      await pending
      return original.call(this)
    }
    return ()=>{File.prototype.arrayBuffer=original;resume()}
  })
}

// Supply a local test font explicitly. Never copy a machine font into the
// worktree, print its name, or send file contents outside the test page.
export async function checkTypeface(p:Page, reload:()=>Promise<void>, desk=false){
  const d=p.getByRole('dialog',{name:'界面设置'})
  const grip=p.locator('.grip')
  const button=(name:string)=>d.getByRole('button',{name,exact:true})
  const prefs=()=>p.evaluate(()=>localStorage.getItem('soft-wet.next.game.v1'))
  const count=()=>p.evaluate(()=>[...document.fonts].filter(f=>f.family.startsWith('swn-')).length)
  const article=p.locator('#passages > .passage:not(.passage-out)')
  // Thalia's header, reading area and footer are siblings. Inspect the
  // text the player reads, and independently check that both rails keep their face.
  const body=desk?article:article.locator(':scope > #passage-content')
  const siblings=()=>article.locator(':scope > :is(#passage-header,#passage-footer)').evaluateAll(nodes=>
    nodes.map(node=>getComputedStyle(node).fontFamily))
  const nativeFonts=await siblings()
  if(!desk)assert.equal(nativeFonts.length,2)
  const family=async()=>{
    assert.deepEqual(await siblings(),nativeFonts)
    return body.evaluate(n=>getComputedStyle(n).fontFamily)
  }
  async function open(){
    await grip.click()
    await p.locator('#shortcuts').getByText('界面设置').click()
    await d.locator('.reading-sheet').waitFor()
    await button('字体与列宽').click()
  }
  async function close(name:string){
    await button(name).click()
    await d.waitFor({state:'hidden'})
    await settle(p)
    assert.ok(await grip.evaluate(b=>b.matches(':focus')))
  }
  async function choose(buffer:Buffer){
    const event=p.waitForEvent('filechooser')
    await d.locator('.font-actions button').first().click()
    await (await event).setFiles({name:'sample.ttf',mimeType:'font/ttf',buffer})
  }
  const original=await family()
  const before=await prefs()
  await open()
  // A file input's cancel bubbles. It must not dismiss the enclosing dialog.
  await d.locator('input[type=file]').dispatchEvent('cancel',{bubbles:true})
  await settle(p)
  assert.ok(await d.isVisible() && await button('保存').isDisabled())
  const gate=desk?await holdRead(p):undefined
  try{
    const picker=d.locator('.font-actions > button').first()
    const width=await picker.evaluate(n=>n.getBoundingClientRect().width)
    await choose(Buffer.from('invalid font'))
    if(gate){
      await button('读取中…').waitFor()
      assert.equal(await picker.getAttribute('aria-busy'),'true')
      assert.ok(await picker.isDisabled()&&await button('保存').isDisabled())
      assert.equal(await picker.evaluate(n=>getComputedStyle(n).cursor),'progress')
      assert.equal(await picker.evaluate(n=>n.getBoundingClientRect().width),width)
    }
  }finally{
    if(gate){
      await gate.evaluate(release=>release())
      await gate.dispose()
    }
  }
  await d.getByRole('alert').waitFor()
  assert.ok(await button('选择本地字体').isEnabled())
  if(desk)assert.equal(await d.getByRole('alert').evaluate(n=>getComputedStyle(n).color),'rgb(255, 176, 168)')
  assert.equal(await count(),0)
  assert.equal(await prefs(),before)
  await close('取消')

  const path=process.env.DOL_NEXT_TEST_TTF
  if(!path)return false
  const bytes=readFileSync(path)
  await open()
  await choose(bytes)
  await button('更换字体').waitFor()
  assert.match(await family(),/^"?swn-/)
  assert.equal(await prefs(),before)
  await close('放弃更改')
  assert.equal(await family(),original)
  assert.equal(await count(),0)
  await open()
  await choose(bytes)
  await button('更换字体').waitFor()
  const trial=await family()
  if(desk){
    await p.evaluate(()=>{
      const write=Storage.prototype.setItem
      Storage.prototype.setItem=function(key,value){
        if(key!=='soft-wet.next.game.v1')return write.call(this,key,value)
        Storage.prototype.setItem=write
        throw Error('simulated full storage')
      }
    })
    await button('保存').click()
    await d.getByText('保存失败，请重试').waitFor()
    assert.equal(await prefs(),before)
    assert.equal(await family(),trial)
  }
  await close('保存')
  assert.equal(await family(),trial)
  const record=JSON.parse((await prefs())!)
  assert.match(record.typeface,/^[0-9a-f]{32}$/)
  assert.deepEqual(record,{...JSON.parse(before??'{}'),typeface:record.typeface})
  await reload()
  await p.waitForFunction(()=>[...document.fonts].some(f=>f.family.startsWith('swn-') && f.status==='loaded'))
  assert.equal(await family(),trial)
  assert.equal(await count(),1)
  await open()
  await button('使用系统字体').press('Enter')
  assert.ok(await button('选择本地字体').evaluate(el=>el.matches(':focus')))
  assert.equal(await family(),original)
  await close('放弃更改')
  assert.equal(await family(),trial)
  await open()
  await button('使用系统字体').click()
  await close('保存')
  assert.equal(await count(),0)
  assert.equal(await family(),original)
  assert.deepEqual(JSON.parse((await prefs())!),{...record,typeface:''})
  return true
}
