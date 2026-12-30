import assert from 'node:assert/strict'
import type {Page} from 'playwright'

export type SocialProfile='bundled'|'mixed'|'patched'

// Optional input for isolated Thalia tests. Never installed by Next.
export const socialFix={
  name:'SocialAlias05138',version:'1.0.2',
  zip:'17027c8e2af25da55bcacb87c56af3e37815f4ba5a68e5f57530422d5dcbb7f9',
  preload:'3ea2496d4cf318158abf38400999632de05fb4130967d626cb800ca255a79e6f'
}

export async function checkSocialFix(p:Page){
  const state=await p.evaluate(async name=>{
    const loader=Reflect.get(window,'modUtils')
    const ids:string[]=loader.getModListName()
    const source=loader.getModZip(name)
    const bytes=await source.zip.file('migration.js').async('uint8array')
    const digest=new Uint8Array(await crypto.subtle.digest('SHA-256',bytes))
    return {
      after:ids.includes('ModI18N')&&ids.indexOf('ModI18N')<ids.indexOf(name),
      language:loader.getMod('ModI18N').version,
      scripts:source.modInfo.bootJson.scriptFileList_preload,
      preload:Array.from(digest,n=>n.toString(16).padStart(2,'0')).join('')
    }
  },socialFix.name)
  assert.deepEqual(state,{after:true,language:'1.0.0',scripts:['migration.js'],preload:socialFix.preload})
}

// Capture the widget before closing it. The native overlay removes its
// errors on dismissal, even when the Loader still holds the log entries.
export async function socialCheckpoint(p:Page,profile:SocialProfile='mixed'){
  const offset=await p.evaluate(()=>Reflect.get(window,'modModLoadController').logRecordBeforeAnyLogHookRegister.length)
  return async()=>{
    const view=p.locator('#customOverlayContainer:not(.hidden) #customOverlay[data-overlay="social"]')
    await view.waitFor()
    const data=await view.evaluate((host,offset)=>{
      const entries:{message:string}[]=Reflect.get(window,'modModLoadController').logRecordBeforeAnyLogHookRegister.slice(offset)
      const signature='setup.loveAlias[T.npcData.nam] is not a function'
      const errors=[...host.querySelectorAll('.error')]
      return {errors:errors.length,added:entries.length,
        alias:entries.filter(e=>String(e.message).includes(signature)).length,
        widgetAlias:errors.filter(n=>[n.textContent,n.getAttribute('title'),n.getAttribute('aria-label'),
          n.closest('.error-view')?.textContent].some(s=>s?.includes(signature))).length,
        relation:errors.filter(n=>n.textContent?.includes('<<social>>')&&n.textContent.includes('<<relation-box>>')).length}
    },offset)
    if(profile==='patched'){
      assert.deepEqual([data.errors,data.added],[0,0],'Unexpected error or Loader log after the social fix')
      // A hidden or empty relation list must not pass as a repaired page.
      const state=await view.evaluate(host=>{
        const v=Reflect.get(window,'SugarCube').State.variables
        const alias=Reflect.get(window,'setup').loveAlias
        const people:{nam:string}[]=v.NPCName
        const names=host.querySelectorAll(':is(.npc-relations,.secondary-npcs) .relation-box .relation-name')
        const visible=Array.from(names).filter(name=>{
          if(!name.textContent?.trim()||getComputedStyle(name).visibility!=='visible')return false
          // The card can keep its size with its label hidden. Measure
          // the text itself, including names in display:contents wrappers.
          const range=document.createRange()
          range.selectNodeContents(name)
          return Array.from(range.getClientRects()).some(r=>r.width>0&&r.height>0)
        }).length
        return {people:people.length,ids:v.NPCNameList.length,missing:people.filter(n=>typeof alias[n.nam]!=='function').length,
          visible}
      })
      assert.ok(state.people>0&&state.people===state.ids&&!state.missing&&state.visible>0,
        'Incomplete NPC data or social window '+JSON.stringify(state))
      return {...data,...state}
    }
    // The bundled game can render the same error without mirroring it to
    // the Loader. Require the exact widget signature in that separate arm.
    const known=data.errors===1 && (profile==='bundled'?
      data.added===0 && data.widgetAlias===1 : data.alias===34)
    assert.ok(data.added===data.alias && data.errors===data.relation &&
      (data.alias===0 && data.errors===0 || known),
      'Unexpected social widget or log signature '+JSON.stringify(data))
    return data
  }
}
