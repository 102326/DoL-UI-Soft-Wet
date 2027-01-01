import {colorName,labels} from './wardrobe-index.ts'

type Data=Record<string,unknown>
const record=(v:unknown):v is Data=>!!v && typeof v==='object' && !Array.isArray(v)
const key=(v:unknown):v is string=>typeof v==='string' && !!v.trim() && v.length<120

function sameItem(row:unknown,item:Data):row is Data{
  if(!record(row) || row.slot!==item.slot || row.index!==item.index ||
     row.variable!==item.variable || row.name!==item.name || row.one_piece!==item.one_piece ||
     row.outfitSecondary || item.outfitSecondary)return false
  const parts=item.outfitPrimary
  if(!parts)return !row.outfitPrimary && !item.one_piece
  const links=row.outfitPrimary
  return record(parts) && record(links) && Object.keys(parts).length>0 &&
    Object.keys(parts).length===Object.keys(links).length &&
    Object.entries(parts).every(([slot,name])=>key(name) && name!=='split' && name!=='broken' && links[slot]===name)
}

// A colour match also needs the trim and pattern. Custom sliders and random
// choices are not stable identifiers, even when both strings say "custom".
function shade(value:unknown,choices:unknown){
  return key(value) && value!=='custom' && value!=='random' && Array.isArray(choices) &&
    choices.includes(value)?value:undefined
}
function sameOption(value:unknown,selected:unknown,choices:unknown){
  if(!Array.isArray(choices)||!choices.length)return !value && !selected
  return !!shade(value,choices) && value===(choices.length===1?choices[0]:selected)
}

export function ownedSummary(vars:unknown,clothes:unknown){
  if(!record(vars)||!record(clothes))return
  const {clothingShopSlot:section,clothes_choice:index}=vars
  if(!key(section)||!Object.hasOwn(clothes,section)||typeof index!=='number'||!Number.isSafeInteger(index)||index<=0)return
  const list=clothes[section]
  const item:unknown=Array.isArray(list)?list[index]:undefined
  if(!record(item)||!key(item.name)||item.name==='naked'||!key(item.variable)||
     !key(item.slot)||!Object.hasOwn(labels,item.slot)||typeof item.index!=='number'||
     !Number.isSafeInteger(item.index)||item.index<=0)return
  const slot=item.slot,stock=clothes[slot]
  if(!Array.isArray(stock)||!sameItem(stock[item.index],item)||
    (section!=='all' && (section!==slot||item.index!==index)))return

  const lines:string[]=[]
  let exact=false
  function describe(label:string,rows:unknown[],product:Data){
    const names=new Set<string>()
    let found=false
    for(const row of rows){
      if(!sameItem(row,product))continue
      found=true
      const color=shade(row.colour,product.colour_options)
      if(!color)continue
      names.add(colorName(color))
      if(sameOption(color,v.colouraction,product.colour_options) &&
         sameOption(row.accessory_colour,v.accessorycolouraction,product.accessory_colour_options) &&
         sameOption(row.pattern,v.patternaction,product.pattern_options))exact=true
    }
    if(found)lines.push(label+' · '+(names.size?[...names].join('、'):'已有同款'))
  }
  const v=vars
  const trial=record(v.tryOn)?v.tryOn.tryingOn:undefined
  if(record(v.worn) && record(trial) && trial[slot]===null)describe('身上',[v.worn[slot]],item)
  const stores=v.wardrobes
  if(record(stores) && key(stores.shopReturn)){
    const id=stores.shopReturn
    const closet=id==='wardrobe'?v.wardrobe:Object.hasOwn(stores,id)?stores[id]:undefined
    const rows=record(closet)?closet[slot]:undefined
    if(Array.isArray(rows))describe(id==='wardrobe'?'衣柜':'目标衣柜',rows,item)
  }
  if(lines.length)return {text:lines.join('　'),exact}
}

export function shopOwned(root:HTMLElement,signal:AbortSignal){
  const note=document.createElement('div')
  note.dataset.swnOwned=''
  const badge=document.createElement('strong')
  badge.textContent='当前配色已有　'
  let detail:HTMLElement|undefined
  function update(){
    const colors=detail?.querySelector(':scope > .clothing-colours-div')
    if(!detail || !colors || !root.contains(detail) || !detail.querySelector(':scope > .try-buttons') ||
       detail.closest('[data-sw-owner],[data-sf-owner]') || detail.querySelector('.error,[data-sw-owner],[data-sf-owner]'))return note.remove()
    const game=Reflect.get(window,'SugarCube')
    const result=game?.State?.passage==='Clothing Shop' && ownedSummary(game.State.variables,game.setup?.clothes)
    if(!result)return note.remove()
    const text=(result.exact?badge.textContent:'')+result.text
    if(note.textContent!==text)note.replaceChildren(...(result.exact?[badge]:[]),result.text)
    if(note.nextElementSibling!==colors)colors.before(note)
  }
  // A capture-phase microtask can run before the native colour handler.
  // Read after dispatch, including jQuery forwarding and stopped events.
  let frame=0
  function after(e:Event){
    if(!frame && e.target instanceof Element && detail?.contains(e.target))
      frame=requestAnimationFrame(()=>{frame=0;update()})
  }
  for(const type of ['click','change'])root.addEventListener(type,after,{signal,capture:true})
  signal.addEventListener('abort',()=>{cancelAnimationFrame(frame);detail=undefined;note.remove()},{once:true})
  return (next?:HTMLElement)=>{detail=next;update()}
}
