import {passageBody} from './reading'

const captions=new Map([
  ['meat','肉类'],['fruit','水果'],['seafood','海鲜'],['ingredient','烹饪原料'],
  ['vegetable','蔬菜'],['vegetables','蔬菜'],['dairy','乳制品']
])
const foreign='[data-sw-owner],[data-sf-owner]'

// Some translated builds emit just the arrow. Only label a blank native
// header when every visible-list entry confirms the same in-stock category.
function description(group:HTMLElement){
  const body=group.nextElementSibling
  if(!body?.matches('.foldoutBody') || group.textContent.trim() || group.hasAttribute('aria-label') ||
     !group.querySelector(':scope > .foldoutToggle:only-child') || group.parentElement?.querySelector(foreign))return
  const game=Reflect.get(window,'SugarCube')
  const goods=game?.setup?.foodstuff
  const current=game?.State?.variables?.foodstuff
  if(!goods || !current || game?.State?.passage!=='Supermarket')return
  const entries=body.querySelectorAll(':scope > .item')
  let caption:string|undefined
  for(const item of entries){
    const key=item.id
    if(!Object.hasOwn(goods,key) || !Object.hasOwn(current,key) ||
       !Number.isFinite(current[key]?.supermarket) || current[key].supermarket<=0)return
    const label=captions.get(goods[key]?.category)
    if(!label || (caption && caption!==label))return
    caption=label
  }
  return caption
}

export function stockLabels(page:HTMLElement){
  if(page.id!=='passage-supermarket')return
  const panel=passageBody(page)?.querySelector<HTMLElement>(':scope > #supermarketDisplay.food_ui.no-numberify')
  if(!panel || panel.closest(foreign) || !panel.querySelector(':scope > #body > #mainSection > #search > #textbox--foodsearch'))return
  const owned=new Map<HTMLElement,string>()
  function remove(node:HTMLElement){
    if(node.dataset.swnGroup===owned.get(node))delete node.dataset.swnGroup
    owned.delete(node)
  }
  const update=()=>{
    const groups=panel.querySelectorAll<HTMLElement>(':scope > #body > #mainSection > #itemList > .foldout > .foldoutHeader')
    for(const n of owned.keys())if(!panel.contains(n))remove(n)
    for(const group of groups){
      if(group.dataset.swnGroup!==owned.get(group))continue
      const value=description(group)
      if(value===owned.get(group))continue
      if(!value)remove(group)
      else{
        group.dataset.swnGroup=value
        owned.set(group,value)
      }
    }
  }
  const observer=new MutationObserver(records=>{
    if(records.some(r=>r.type==='attributes' || !(r.target instanceof Element) ||
      !r.target.closest('.numberStepperContainer,#basketItems,#mobileHeader')))update()
  })
  update()
  observer.observe(panel,{childList:true,subtree:true,characterData:true,attributeFilter:['aria-label','data-sw-owner','data-sf-owner']})
  return ()=>{
    observer.disconnect()
    for(const n of owned.keys())remove(n)
  }
}
