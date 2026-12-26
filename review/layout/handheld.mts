import type {Page} from 'playwright'
import assert from 'node:assert/strict'

const item='crowbar'
const request='img/clothes/handheld/street_crowbar/right-hold.png'
const main='#img > canvas.mainCanvas'

// The item has two animated frames. Renderer advances the frame number
// before compositing it. Require the same phase across a paint, then read
// the cache and live canvas synchronously. Never retry a pixel mismatch.
async function layer(page:Page,index:0|1){
  const reference=await page.evaluateHandle(async path=>{
    const file=Reflect.get(window,'modUtils').getModZip('deadwood-reblooms').zip.file(path)
    const bmp=await createImageBitmap(new Blob([await file.async('uint8array')],{type:'image/png'}))
    const {width,height}=bmp
    const ctx=new OffscreenCanvas(width*2,height*2).getContext('2d')!
    ctx.imageSmoothingEnabled=false
    ctx.drawImage(bmp,0,0,width*2,height*2)
    bmp.close()
    return {ctx,width,height,consecutive:0}
  },request)
  try{
    const sample=await page.waitForFunction(({path,index,reference})=>{
      const renderer=Reflect.get(window,'Renderer')
      const chosen=renderer.lastCall[1].filter((x:{src?:string;show?:boolean})=>x.src===path&&x.show)
      if(chosen[0]?.frames?.[0]!==index){
        reference.consecutive=0
        return false
      }
      if(++reference.consecutive<3)return false
      const canvas=document.querySelector<HTMLCanvasElement>('#img > canvas.mainCanvas')!
      const cache:HTMLCanvasElement=renderer.ImageCaches[path]
      if(chosen.length!==1 || !cache || chosen[0].image!==cache || renderer.lastCall[0].canvas!==canvas ||
         renderer.lastModel.canvas.canvas!==canvas)throw Error('Wrong active handheld layer')
      const {width,height}=canvas
      const size=[reference.width,reference.height,cache.width,cache.height,width,height]
      const x=index*width
      const original=reference.ctx.getImageData(x,0,width,height).data
      const cached=cache.getContext('2d')!.getImageData(x,0,width,height).data
      const frame=canvas.getContext('2d')!.getImageData(0,0,width,height).data
      let mismatches=0,opaque=0,visible=0
      for(let i=0;i<original.length;i+=4){
        if(original[i]!==cached[i] || original[i+1]!==cached[i+1] ||
           original[i+2]!==cached[i+2] || original[i+3]!==cached[i+3])mismatches++
        if(original[i+3]===255){
          opaque++
          if(original[i]===frame[i] && original[i+1]===frame[i+1] &&
             original[i+2]===frame[i+2] && frame[i+3]===255)visible++
        }
      }
      return {name:chosen[0].name,z:chosen[0].z,index,size,mismatches,opaque,visible}
    },{path:request,index,reference},{polling:'raf'})
    const match=await sample.jsonValue().finally(()=>sample.dispose())
    assert.deepEqual(match,{name:'handheld_right',z:131,index,size:[256,128,512,256,256,256],
      mismatches:0,opaque:332,visible:index===0?324:332})
    return match
  }finally{await reference.dispose()}
}

export async function heldItem(page:Page,next:boolean){
  // Seed exactly one copy in this throwaway bedroom. All changes after
  // arrival go through the actual wardrobe links, including swapping hands.
  await page.evaluate(name=>{
    const v=Reflect.get(window,'SugarCube').State.variables
    const source=Reflect.get(window,'setup').clothes.handheld.filter((c:{name:string})=>c.name===name)
    if(source.length!==1 || source[0].variable!=='street_crowbar' ||
       v.wardrobe.handheld.some((c:{name:string})=>c.name===name))throw Error('Unexpected equipment fixture')
    v.wardrobe.handheld.push(structuredClone(source[0]))
  },item)
  await page.locator('.passage:not(.passage-out) a[data-passage=Wardrobe]').click()
  await page.locator('#passage-wardrobe').waitFor()
  if(next)await page.locator('#passage-content[data-swn-wardrobe]').waitFor()
  const part=page.locator('#wardrobeLinks a').filter({hasText:'手持物品'})
  await part.click()
  // A missing equipment adapter no longer implies a missing UI. Use the
  // visible item card on that path. With the adapter, also exercise the
  // one-tap route back to the original list.
  const rack=page.locator('[data-swn-inventory]')
  if(next && await rack.count())
    await page.locator('[data-swn-more] summary').click()
  const list=page.locator('#wardrobeList')
  const link=(text:RegExp)=>list.locator('a').filter({hasText:text})
  async function state(side:'none'|'left'|'right'){
    const expected=side!=='none'
    await page.waitForFunction(({path,expected})=>{
      const renderer=Reflect.get(window,'Renderer')
      const c=document.querySelector('#img > canvas.mainCanvas')
      return !!c && renderer.lastCall[0]?.canvas===c &&
        renderer.lastCall[1]?.some((x:{show?:boolean;src?:string})=>x.show&&x.src===path)===expected
    },{path:request,expected})
    const items=await page.evaluate(name=>{
      const v=Reflect.get(window,'SugarCube').State.variables
      return [v.worn.handheld.name,v.worn.handheld_left.name,
        v.wardrobe.handheld.filter((c:{name:string})=>c.name===name).length]
    },item)
    assert.deepEqual(items,[side==='right'?item:'naked',side==='left'?item:'naked',Number(!expected)])
    assert.equal(await page.locator(main).count(),1)
    if(expected)return [await layer(page,0),await layer(page,1)]
  }
  await state('none')
  const card=rack.locator('article[data-piece]').filter({hasText:'撬棍'})
  const inShelf=await rack.count()===1
  if(inShelf){
    const wear=card.getByRole('button',{name:'穿上',exact:true})
    await wear.waitFor()
    const native=await link(/^\s*撬棍\s*$/).evaluateHandle(el=>{
      let count=0
      el.addEventListener('click',()=>count++,true)
      return ()=>count
    })
    try{
      await wear.click()
      assert.equal(await native.evaluate(fn=>fn()),1)
    }finally{await native.dispose()}
  }else await link(/^\s*撬棍\s*$/).click()
  const right=await state('right')
  const more=page.locator('details[data-swn-more] summary')
  if(inShelf){
    await link(/换手/).waitFor({state:'attached'})
    assert.ok(!await link(/换手/).isVisible())
    await more.click()
    await rack.waitFor({state:'detached'})
  }
  await link(/换手/).click()
  // This upstream version continues to display the original right layer
  // with this item in the left hand too. Do not mirror or add a second one.
  assert.deepEqual(await state('left'),right)
  await link(/换手/).click()
  assert.deepEqual(await state('right'),right)
  if(inShelf){
    await more.click()
    await rack.waitFor()
  }
  const off=rack.getByRole('button',{name:'脱掉',exact:true})
  if(await off.isVisible())await off.click()
  else await link(/脱掉/).click()
  await state('none')
  if(inShelf)await card.getByRole('button',{name:'穿上',exact:true}).waitFor()
  await link(/^\s*撬棍\s*$/).waitFor({state:inShelf?'attached':'visible'})
  assert.equal(await page.locator('#wardrobeList .error').count(),0)
}
