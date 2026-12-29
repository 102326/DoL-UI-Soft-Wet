import assert from 'node:assert/strict'
import type {Page} from 'playwright'
import {measure} from '../review/layout/visual-glass.mts'
import {appearance} from '../review/layout/weather.mts'
import {settle} from '../review/layout/desk-settings.mts'

// Deliberately harsher than the real game. Place a light or dark backing
// behind the actual glass, including the quick panel without a backdrop.
export async function contrastTest(p:Page,inject:()=>Promise<void>){
  await p.setViewportSize({width:1280,height:800})
  await p.emulateMedia({reducedMotion:'reduce'})
  await inject()
  for(const [palette,customColor] of [['ink','#000000'],['pine','#ffffff'],['dusk','#070400']] as const){
    await p.evaluate(({palette,customColor})=>{
      localStorage.setItem('soft-wet.next.game.v1',JSON.stringify({palette,glass:true,clarity:100,
        next2:{customColor,weatherStrength:100,weatherMode:'static'}}))
    },{palette,customColor})
    await inject()
    for(const background of ['#fff','#050505']){
      const cover=await p.addStyleTag({content:'body::after{content:"";position:fixed;inset:0;'+
        'background:'+background+';z-index:2;pointer-events:none}'})
      const results:string[]=[]
      const check=async(target:'settings'|'tools'|'fields',name:string)=>{
        await settle(p)
        const {count,at,ratio}=await measure(p,target)
        const item=[name,at,count,ratio.toFixed(3)].join('/')
        assert.ok(at && ratio>=4.5,[palette,background,item].join(' '))
        results.push(item)
      }
      await p.locator('.grip').tap()
      await p.locator('#shortcuts').waitFor()
      await p.locator('style[data-swn-light]').waitFor({state:'attached'})
      await check('tools','工具柄')
      await p.keyboard.press('Escape')
      await p.locator('#shortcuts').waitFor({state:'hidden'})
      const dialog=await appearance(p)
      assert.equal(await dialog.getByRole('slider',{name:'玻璃通透度'}).inputValue(),'100')
      await check('settings','外观')
      await dialog.locator('.body').evaluate(n=>n.scrollTo({top:n.scrollHeight,behavior:'instant'}))
      await check('fields','反馈')
      for(const name of ['阅读排版','快捷工具']){
        await dialog.getByRole('button',{name,exact:true}).tap()
        await check('fields',name)
      }
      await dialog.locator('button.close').tap()
      await dialog.waitFor({state:'hidden'})
      await p.locator('style[data-swn-light]').waitFor({state:'detached'})
      await cover.evaluate(n=>n.parentNode!.removeChild(n))
      await cover.dispose()
      console.log('Backdrop',background,palette,customColor,results.join(' '))
    }
  }
}
