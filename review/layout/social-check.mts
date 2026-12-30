import assert from 'node:assert/strict'
import type {Page} from 'playwright'
import {socialCheckpoint} from './social-health.mts'

// The bundled game can show an error without a corresponding Loader log.
// Exercise the probe on a blank page without loading a game or save.
export async function checkSocialProbe(p:Page){
  await p.setContent(`<div id="customOverlayContainer"><div id="customOverlay" data-overlay="social">
    <div class="npc-relations"><div class="relation-box" style="min-height:48px">
      <span class="relation-name">Sample</span>
    </div></div>
  </div></div>`)
  await p.evaluate(()=>{
    Reflect.set(window,'modModLoadController',{logRecordBeforeAnyLogHookRegister:[]})
    Reflect.set(window,'SugarCube',{State:{variables:{NPCNameList:['a'],NPCName:[{nam:'a'}]}}})
    Reflect.set(window,'setup',{loveAlias:{a:()=>true}})
  })
  const check=await socialCheckpoint(p,'patched')
  const name=p.locator('.relation-name')
  for(const style of ['display:none','visibility:hidden','font-size:0']){
    await name.evaluate((node,css)=>node.setAttribute('style',css),style)
    await assert.rejects(check(),/Incomplete NPC data/,style)
  }
  await name.evaluate(node=>node.setAttribute('style','display:contents'))
  await check()
  await name.evaluate(node=>{node.textContent=' '})
  await assert.rejects(check(),/Incomplete NPC data/)
  await name.evaluate(node=>{node.textContent='Sample'})
  const bundled=await socialCheckpoint(p,'bundled')
  const mixed=await socialCheckpoint(p,'mixed')
  await p.evaluate(()=>{
    const error=document.createElement('div')
    error.className='error'
    error.textContent='<<social>> <<relation-box>> setup.loveAlias[T.npcData.nam] is not a function'
    document.getElementById('customOverlay')!.append(error)
  })
  assert.equal((await bundled()).errors,1)
  await assert.rejects(mixed(),/Unexpected social widget/)
  await assert.rejects(check(),/Unexpected error or Loader log/)
}
