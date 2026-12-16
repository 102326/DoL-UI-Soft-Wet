import type {Page} from 'playwright'

export const settle=(p:Page)=>p.evaluate(()=>new Promise<void>(ok=>requestAnimationFrame(()=>requestAnimationFrame(()=>ok()))))

export async function settings(page:Page,font:number,controls:number,solid=false){
  const toggle=page.locator('#ui-bar-toggle')
  // A folded desktop bar has the native toggle without sheet ARIA.
  if(await page.locator('#ui-bar.stowed').count())await toggle.tap()
  await page.locator('#sw-next-settings').click()
  const dialog=page.getByRole('dialog',{name:'界面设置'})
  await dialog.getByRole('slider',{name:'正文字号'}).fill(String(font))
  await dialog.getByRole('slider',{name:'按钮大小'}).fill(String(controls))
  await dialog.getByText('界面外观',{exact:true}).click()
  await dialog.getByRole('switch',{name:'Acrylic 玻璃'}).setChecked(!solid)
  await dialog.getByText(solid?'松绿':'潮蓝',{exact:true}).click()
  const save=dialog.getByRole('button',{name:'保存',exact:true})
  if(await save.isEnabled())await save.click()
  else await page.keyboard.press('Escape')
  await dialog.waitFor({state:'hidden'})
  await settle(page)
  if(await page.locator('[data-swn-shade]').count()){
    await page.keyboard.press('Escape')
    await page.locator('[data-swn-shade]').waitFor({state:'detached'})
  }
}
