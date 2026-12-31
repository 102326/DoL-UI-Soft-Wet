import assert from 'node:assert/strict'
import type {Page} from 'playwright'
import {prepareTabbed} from './overlay-edges.mts'
import {settle} from './desk-settings.mts'

export async function checkSaveEdges(p:Page,url:string){
  await p.goto(url+'?rail')
  await p.locator('#sw-next-settings').waitFor({state:'attached'})
  await prepareTabbed(p)
  await settle(p)
  await p.locator('#overlayButtons button').filter({hasText:/^存档$/}).click()
  await p.locator('#passages[data-swn-window=saves]').waitFor()
  const fixture=await p.evaluateHandle(()=>{
    let hits=0,foreign=0,wait=false,fail=false,resolve:(()=>void)|undefined
    const item=(slot:number)=>({slot,data:{id:'degrees-of-lewdity',date:1721234567890,
      metadata:{saveName:'值班员',saveId:1},title:'灯塔记录。'}})
    const content=document.querySelector('#customOverlayContent')!
    let existing:number[]=[]
    const db={active:true,lock:false,listPage:1,listLength:1,
      async getSaveDetails(){
        if(wait)await new Promise<void>(ok=>{resolve=ok})
        if(fail)throw Error('unavailable')
        return existing.map(item)
      }}
    Reflect.set(window,'idb',db)
    Reflect.set(window,'SugarCube',{State:{active:{},passage:'Station',variables:{saveName:'灯塔',saveId:3}}})
    function render(slots:number[]=[],addon=false){
      existing=slots
      const row=(i:number)=>{
        const filled=slots.includes(i)
        return '<div class="savesListRow"><div class="saveGroup"><div class="saveId">'+(i||'A')+'</div>'+
          '<div class="saveButton">'+(i?'<button>保存</button>':'')+'<button '+(filled?'':'disabled')+'>读取</button></div>'+
          '<div class="saveName">'+(filled?'值班员':'')+'</div><div class="saveDetails"><span>'+(filled?'灯塔记录。':'')+
          '</span><span class="datestamp">'+(filled?'2024/7/17':'')+'</span></div></div>'+
          '<button class="deleteButton" '+(filled?'':'disabled')+'>删除</button></div>'
      }
      content.innerHTML='<div id="saveList"><div id="saves-list-container"><div class="savesListRow"><div class="saveGroup">'+
        '<div class="saveId">#</div></div></div>'+row(0)+row(1)+'</div>'+
        '<ul class="buttons"><input value="1" id="pageNum" type="number" min="1" max="2">'+
        '<li><input value="1" id="pageLen" type="number" min="1" max="2"></li></ul>'+
        '<ul class="buttons"><li><button class="saves-clear">全部删除</button></li></ul></div>'
      for(const control of content.querySelectorAll('button'))control.onclick=()=>hits++
      if(addon){
        const extra=document.createElement('button')
        extra.textContent='云端记录'
        extra.onclick=()=>foreign++
        content.querySelector('.saveButton')!.append(extra)
      }
    }
    render()
    return {render,info:()=>({hits,foreign}),hold(){wait=true},release(){wait=false;resolve?.()},
      change(){existing=[1]},failure(){fail=true},repair(){fail=false}}
  })
  const deck=p.locator('[data-swn-saves]'),create=deck.locator('.swn-create')
  const list=p.locator('#saves-list-container')
  const dispatch=async()=>create.evaluate((n:HTMLButtonElement)=>{n.click();n.click()})
  const none=async()=>assert.equal(await fixture.evaluate(f=>f.info().hits),0)
  await create.waitFor()
  // A search box can fit its row while silently cropping the hint.
  const viewport=p.viewportSize()!
  for(const width of [320,402]){
    await p.setViewportSize({width,height:740})
    await settle(p)
    const hint=await deck.locator('.swn-slot-filters').evaluate(row=>{
      const input=row.querySelector('input')!
      const ctx=document.createElement('canvas').getContext('2d')!
      row.style.setProperty('--swn-action','1.4rem')
      const css=getComputedStyle(input)
      const glyphs=getComputedStyle(input,'::placeholder')
      ctx.font=glyphs.fontWeight+' '+glyphs.fontSize+' '+glyphs.fontFamily
      const text=ctx.measureText(input.placeholder).width
      const space=input.clientWidth-parseFloat(css.paddingLeft)-parseFloat(css.paddingRight)
      const scale=parseFloat(glyphs.fontSize)/parseFloat(getComputedStyle(document.documentElement).fontSize)
      row.style.removeProperty('--swn-action')
      return {text,space,scale}
    })
    assert.ok(Math.abs(hint.scale-1.4)<.01 && hint.text>0 && hint.text<=hint.space+1,'Save hint at '+width+' '+JSON.stringify(hint))
  }
  await p.setViewportSize(viewport)
  await settle(p)
  await fixture.evaluate(f=>f.change())
  await dispatch()
  await deck.getByText(/已停止/).waitFor()
  await none()
  await fixture.evaluate(f=>f.render([0,1,2]))
  await deck.locator('article[data-slot="1"] .swn-replace').waitFor()
  await dispatch()
  await deck.getByText(/没有空的手动槽/).waitFor()
  await none()
  await fixture.evaluate(f=>f.render([]))
  await deck.locator('article.empty[data-slot="1"]').waitFor()
  await fixture.evaluate(f=>f.failure())
  await dispatch()
  await deck.getByText(/已停止/).waitFor()
  await none()
  await fixture.evaluate(f=>{f.repair();f.hold()})
  await dispatch()
  await fixture.evaluate(f=>{f.render([],true);f.release()})
  await list.waitFor()
  await list.getByText('云端记录').click()
  await none()
  assert.equal(await fixture.evaluate(f=>f.info().foreign),1)
  await fixture.evaluate(f=>f.render([]))
  await create.waitFor()
  await dispatch()
  await deck.getByText(/操作已交给/).waitFor()
  await dispatch()
  assert.equal(await fixture.evaluate(f=>f.info().hits),1)
  await p.locator('.customOverlayClose').click()
  assert.equal(await p.locator('[data-swn-saves],[data-swn-slots],[data-swn-clear]').count(),0)
  console.log('PASS desk: full, occupied, failed and superseded save requests, cloud control retained, double activation once')
}
