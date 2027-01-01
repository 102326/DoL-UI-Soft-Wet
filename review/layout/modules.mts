import assert from 'node:assert/strict'
import {checkLayoutProbe} from './diagnostics.mts'
import type {Page} from 'playwright'
import {settle} from './desk-settings.mts'

export async function checkModules(p:Page,url:string){
  const panel=p.getByRole('dialog',{name:'界面设置'})
  const option=(name:string)=>panel.getByRole('switch',{name,exact:true})
  const tool=async()=>{
    await p.locator('.grip').tap()
    await p.locator('#shortcuts').getByText('界面设置').tap()
    await panel.getByRole('button',{name:'快捷工具'}).tap()
  }
  async function save(){
    await panel.getByRole('button',{name:'保存',exact:true}).tap()
    await panel.waitFor({state:'hidden'})
    await settle(p)
    assert.equal(await p.locator('#passages[inert],[data-swn-shade],:popover-open').count(),0)
  }
  const cdp=await p.context().newCDPSession(p)
  async function listeners(selector:string,event:string){
    const {result}=await cdp.send('Runtime.evaluate',{expression:'document.querySelector('+JSON.stringify(selector)+')'})
    assert.ok(result.objectId,selector)
    try{
      const {listeners}=await cdp.send('DOMDebugger.getEventListeners',{objectId:result.objectId})
      return listeners.filter(l=>l.type===event && l.useCapture).length
    }finally{await cdp.send('Runtime.releaseObject',{objectId:result.objectId})}
  }
  try{
    for(const [suffix,key,name,marker,source,event] of [
      ['shop','shop','商店','[data-swn-shop]','#clothingShop-div','click'],
      ['wardrobe','wardrobe','衣柜','[data-swn-wardrobe-tools]','#passage-wardrobe','keydown'],
      ['round','round','战斗','[data-swn-round-summary]','.passage','change'],
      ['rail','overlays','原生弹窗','style[data-swn-module=overlaysEnabled]','#story-caption','click']
    ] as const){
      await p.goto(url+'?'+suffix)
      const check=async(on:boolean)=>{
        await p.locator(marker).first().waitFor({state:on?'attached':'detached'})
        assert.equal(await p.locator('style[data-swn-module='+key+'Enabled]').count(),Number(on))
        assert.equal(await p.locator('style[data-swn-module$=Enabled]').count(),on?5:4)
        assert.equal(await p.locator(marker).count(),Number(on))
        if(key==='shop' || key==='wardrobe')await checkLayoutProbe(p,{[key]:on?(key==='shop'?'browse':'wide'):'style-absent'})
        if(key==='round'){
          assert.equal(await p.locator('style[data-swn-round-insets]').count(),Number(on))
          await checkLayoutProbe(p,{round:on?'summary':'style-absent'})
        }
        if(key==='overlays'){
          const button=p.locator('#overlayButtons button').filter({hasText:/^属性$/})
          await button.tap()
          await p.locator('#customOverlayContainer[open]').waitFor()
          assert.equal(await p.locator('[data-swn-window=characteristics]').count(),Number(on))
          await checkLayoutProbe(p,{overlay:on?'marked':'native-only'})
          await p.locator('.customOverlayClose').tap()
          await p.locator('#customOverlayContainer[open]').waitFor({state:'detached'})
        }
        return listeners(source,event)
      }
      const count=await check(true)
      for(const on of [false,true,false,true]){
        await tool()
        await panel.getByText('页面增强',{exact:true}).click()
        assert.equal(await option(name).isChecked(),!on)
        await option(name).setChecked(on)
        await save()
        const active=await check(on)
        assert.ok(on?active===count:active<count,JSON.stringify({key,on,count,active}))
        if(!on){
          await p.reload()
          await p.locator('.grip').waitFor()
          assert.equal(await check(false),active)
        }
      }
      console.log('PASS '+name+' disabled, original controls retained, reloaded twice and one listener set restored')
    }
  }finally{await cdp.detach()}
}
