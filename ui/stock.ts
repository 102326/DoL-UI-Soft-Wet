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

// Leave named actions alone. The picture alone isn't enough: the same
// food icons are also used on read-only recipe pages.
function iconCaption(link:HTMLElement){
  if(link.textContent.trim() || link.matches('[aria-label],[aria-labelledby],[title],[data-passage]'))return
  const icon=link.querySelector(':scope > img.icon:only-child:not([title],[aria-label])')
  if(!icon || icon.getAttribute('alt')?.trim())return
  const file=icon.getAttribute('src')
  if(link.parentElement?.matches('.recipe')){
    if(/^img\/ui\/recipe-(meat|fruit|seafood|ingredient|vegetable)\.png$/.test(file??''))return '食谱'
  }else if(file==='img/ui/basket.png')return '购物篮'
}

export function stockLabels(page:HTMLElement){
  const shop=page.id==='passage-supermarket'
  if(!shop && page.id!=='passage-stall-manage')return
  const id=shop?'supermarketDisplay':'marketStockDisplay'
  const panel=passageBody(page)?.querySelector<HTMLElement>(':scope > #'+id+'.food_ui.no-numberify')
  const search=shop?'#textbox--foodsearch':'#textbox--marketsearch'
  if(!panel || panel.closest(foreign) || !panel.querySelector(':scope > #body > #mainSection > #search > '+search) ||
     !panel.querySelector(':scope > #body > #altSection + #mobileCloser'))return
  const owned=new Map<HTMLElement,string>()
  const key=(n:HTMLElement)=>n.tagName==='A'?'swnStockAction':'swnGroup'
  function remove(node:HTMLElement){
    if(node.dataset[key(node)]===owned.get(node))delete node.dataset[key(node)]
    owned.delete(node)
  }
  const update=()=>{
    const keep=new Set<HTMLElement>()
    function mark(n:HTMLElement,value:string|undefined){
      if(!value || n.dataset[key(n)]!==owned.get(n))return
      keep.add(n)
      if(owned.get(n)!==value){
        n.dataset[key(n)]=value
        owned.set(n,value)
      }
    }
    if(!panel.closest(foreign) && !panel.querySelector(foreign)){
      const groups=':scope > #body > #mainSection > #itemList > .foldout'
      if(shop){
        for(const group of panel.querySelectorAll<HTMLElement>(groups+' > .foldoutHeader'))mark(group,description(group))
        const basket=panel.querySelector<HTMLElement>(':scope > #mobileHeader > .mobileOnly:last-child > a.link-internal.macro-link')
        if(basket)mark(basket,iconCaption(basket))
      }
      const recipes=groups+' > .foldoutBody > .item > .recipe > a.link-internal.macro-link'
      for(const link of panel.querySelectorAll<HTMLElement>(recipes))mark(link,iconCaption(link))
    }
    for(const n of owned.keys())if(!keep.has(n))remove(n)
  }
  const observer=new MutationObserver(records=>{
    if(records.some(r=>r.type==='attributes' || !(r.target instanceof Element) ||
      !r.target.closest('.numberStepperContainer,#basketItems')))update()
  })
  update()
  observer.observe(panel,{childList:true,subtree:true,characterData:true,
    attributeFilter:['aria-label','aria-labelledby','alt','title','src','data-passage','data-sw-owner','data-sf-owner']})
  return ()=>{
    observer.disconnect()
    for(const n of owned.keys())remove(n)
  }
}
