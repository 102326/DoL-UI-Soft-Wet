import type {Page} from 'playwright'
import assert from 'node:assert/strict'

const item='crowbar'
const request='img/clothes/handheld/street_crowbar/right-hold.png'
const main='#img > canvas.mainCanvas'

// Check the original Loader image, the selected frame in the renderer
// cache and the composited pixels separately. Only return counts.
async function layer(page:Page){
  const match=await page.evaluate(async path=>{
    const renderer=Reflect.get(window,'Renderer')
    const canvas=document.querySelector<HTMLCanvasElement>('#img > canvas.mainCanvas')!
    const chosen=renderer.lastCall[1].filter((x:{src?:string;show?:boolean})=>x.src===path&&x.show)
    const cache:HTMLCanvasElement=renderer.ImageCaches[path]
    if(chosen.length!==1 || chosen[0].image!==cache || renderer.lastCall[0].canvas!==canvas ||
       renderer.lastModel.canvas.canvas!==canvas || chosen[0].frames[0]!==0)throw Error('Wrong active handheld layer')
    const file=Reflect.get(window,'modUtils').getModZip('deadwood-reblooms').zip.file(path)
    const bmp=await createImageBitmap(new Blob([await file.async('uint8array')],{type:'image/png'}))
    const size=[bmp.width,bmp.height,cache.width,cache.height,canvas.width,canvas.height]
    const tmp=new OffscreenCanvas(cache.width,cache.height).getContext('2d')!
    tmp.imageSmoothingEnabled=false
    tmp.drawImage(bmp,0,0,cache.width,cache.height)
    bmp.close()
    const {width,height}=canvas
    const original=tmp.getImageData(0,0,width,height).data
    const cached=cache.getContext('2d')!.getImageData(0,0,width,height).data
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
    return {name:chosen[0].name,z:chosen[0].z,size,mismatches,opaque,visible}
  },request)
  assert.deepEqual(match,{name:'handheld_right',z:131,size:[256,128,512,256,256,256],mismatches:0,opaque:332,visible:324})
  return match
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
    if(expected)return layer(page)
  }
  await state('none')
  await link(/^\s*撬棍\s*$/).click()
  const right=await state('right')
  await link(/换手/).click()
  // This upstream version continues to display the original right layer
  // with this item in the left hand too. Do not mirror or add a second one.
  assert.deepEqual(await state('left'),right)
  await link(/换手/).click()
  assert.deepEqual(await state('right'),right)
  await link(/脱掉/).click()
  await state('none')
  await link(/^\s*撬棍\s*$/).waitFor()
  assert.equal(await page.locator('#wardrobeList .error').count(),0)
}
