// Neutral file-only author page. Does not execute SugarCube or load game data.
import assert from 'node:assert/strict'
import {resolve} from 'node:path'
import {pathToFileURL} from 'node:url'
import {chromium} from 'playwright'

const folder=resolve(import.meta.dirname,'dist')
const browser=await chromium.launch({channel:'chrome'})
try{
  const p=await browser.newPage({offline:true,viewport:{width:1240,height:780}})
  const errors:string[]=[]
  p.on('pageerror',e=>errors.push(e.message))
  p.on('request',r=>{if(/^https?:/.test(r.url()))errors.push('Unexpected network request')})
  p.setDefaultTimeout(4000)
  await p.goto(pathToFileURL(resolve(folder,'authors.html')).href)
  assert.deepEqual(await p.evaluate(()=>Reflect.get(window,'modUtils').getModListName()),
    ['SoftWetNext','SFPlainReader','SFPostcard'])
  assert.equal(await p.locator('#sf-dependency').count(),0)
  const card=p.locator('#sf-postcard')
  const modal=p.locator('dialog[open]')
  const photo=async(s:string)=>{
    await p.screenshot({path:resolve(folder,'authors-'+s+'.png'),animations:'disabled'})
  }
  const preview=async (skin:string,accent:string)=>{
    assert.equal(await p.locator('#mode').textContent(),skin)
    assert.equal(await p.locator('#sw-next-settings').count(),Number(skin==='Soft & Wet'))
    assert.equal(await p.locator('#sf-reader-mode').count(),Number(skin==='纸页阅读'))
    await card.click()
    const text=modal.getByRole('textbox')
    await text.fill('海雾散了。')
    assert.equal(await modal.evaluate(el=>getComputedStyle(el).getPropertyValue('--sf-accent').trim()),accent)
    await p.keyboard.press('Escape')
    await modal.waitFor({state:'hidden'})
    assert.equal(await card.evaluate(el=>el.matches(':focus')),true)
    await card.click()
    assert.equal(await text.inputValue(),'海雾散了。')
    await modal.getByRole('button',{name:'写在背面'}).click()
    await modal.waitFor({state:'hidden'})
    assert.equal(await p.locator('#message').textContent(),'海雾散了。')
    await p.locator('#next').click()
    assert.equal(await p.locator('h1').textContent(),'第一束光')
    assert.equal(await card.count(),1)
    await p.locator('#next').click()
  }
  async function choose(id:string){
    await p.locator('#sf-choose').click()
    await modal.getByRole('combobox').selectOption(id)
    await modal.getByRole('button',{name:'下次启动生效'}).click()
    await Promise.all([
      p.waitForEvent('load'),
      modal.getByRole('button',{name:'已保留进度，立即重载'}).click()
    ])
    await card.waitFor()
  }
  await preview('原版布局','#aad0eb')
  await choose('SoftWetNext')
  await preview('Soft & Wet','#8fc9fc')
  assert.equal(await p.locator('#ui-bar').evaluate(n=>n.getBoundingClientRect().bottom===innerHeight),true)
  await photo('softwet')
  await card.click()
  await photo('postcard')
  await p.setViewportSize({width:390,height:760})
  await modal.waitFor()
  assert.equal(await modal.getByRole('textbox').inputValue(),'海雾散了。')
  assert.ok(await modal.evaluate(e=>e.scrollWidth<=e.clientWidth&&Math.abs(e.getBoundingClientRect().bottom-innerHeight)<1))
  await photo('mobile')
  await p.keyboard.press('Escape')
  await modal.waitFor({state:'hidden'})
  await p.locator('#sw-next-settings').click()
  await modal.locator('.close').click()
  await modal.waitFor({state:'hidden'})
  await choose('SFPlainReader')
  await preview('纸页阅读','#f6ca91')
  await p.locator('#sf-reader-mode').click()
  assert.equal(await p.locator('#passages').getAttribute('data-sf-paper'),'wide')
  assert.ok(await p.evaluate(()=>document.documentElement.scrollWidth<=innerWidth))
  await choose('native')
  assert.equal(await p.locator('#mode').textContent(),'原版布局')
  assert.deepEqual(errors,[])
  console.log('PASS offline: embedded Host with independent TS panel, three interfaces, draft, focus, 390px, navigation, reload')
}finally{await browser.close()}
