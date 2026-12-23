import type {ToolName,Tools} from './edge'
import {shortcuts} from './shortcuts'
import {currentPassage} from './passage'

const icons={
  character:'M4 21v-2a8 6 0 0 1 16 0v2M8 7a4 4 0 1 0 8 0 4 4 0 1 0-8 0Z',
  items:'M4 8h16l-1 13H5ZM8 9V6a4 4 0 0 1 8 0v3M9 14h6',
  journal:'M5 3h14v18H5ZM3 7h4m-4 5h4m-4 5h4m4-9h5m-5 4h4',
  places:'m2 6 7-3 6 3 7-3v15l-7 3-6-3-7 3ZM9 3v15m6-12v15',
  wardrobe:'M4 21V3h16v18H4ZM12 4v16M9 11v2m6-2v2M6 21v1m12-1v1',
  mirror:'M5 10a7 8 0 1 0 14 0 7 8 0 1 0-14 0ZM12 18v4M8 22h8M9 11l4-5m-1 7 3-4',
  immersion:'M3 9V4h5m8 0h5v5M3 15v5h5m8 0h5v-5M7 10h10M7 14h7',
  history:'M3 4v6h6M3.5 10a9 9 0 1 1 .9 6M12 7v5l3 2',
  settings:'M3 6h4m4 0h10M3 12h10m4 0h4M3 18h4m4 0h10M7 6a2 2 0 1 0 4 0 2 2 0 1 0-4 0M13 12a2 2 0 1 0 4 0 2 2 0 1 0-4 0M7 18a2 2 0 1 0 4 0 2 2 0 1 0-4 0'
}
const short={character:'角色',items:'物品',journal:'日志',places:'附近',immersion:'沉浸',history:'回看',settings:'设置',wardrobe:'衣柜',mirror:'镜子'}

export interface Choice {
  id:ToolName
  label:string
  short:string
  path:string
  key:symbol|string
  run:(origin:HTMLButtonElement)=>void
}
// Replacing a native target must also replace its bottom button. A pointer
// pressed on the old offer cannot finish a tap on a different command.
const identities=new WeakMap<HTMLElement,symbol>()
export function choicesFor(tools:Tools,order:string){
  const choices:Choice[]=[]
  function add(id:ToolName,label:string,run:Choice['run'],target?:HTMLElement){
    if(target && !identities.has(target))identities.set(target,Symbol(id))
    choices.push({id,label,path:icons[id],short:short[id],key:target?identities.get(target)!:id,run})
  }
  for(const {id,name,shown} of shortcuts(order)){
    if(!shown)continue
    const choice=tools.offer?.(id)
    if(choice)add(id,name,choice.run,choice.target)
    // Two disclosure examples exist only in the standalone preview.
    else if(tools.actions){
      const run=tools.actions[id]
      if(run)add(id,name,run)
      if(id==='character' && tools.actions.items)add('items','随身物品',tools.actions.items)
      if(id==='journal' && tools.actions.places)add('places','附近地点',tools.actions.places)
    }
  }
  return choices
}

export function dockFrame(tools:Tools){
  const doc=tools.anchor.ownerDocument
  const win=doc.defaultView!
  const {rail,passages}=tools.region??{}
  const box=passages?.getBoundingClientRect()
  const onSheet=rail?.dataset.swnOverview==='sheet'
  const sheet=onSheet?rail?.getBoundingClientRect():undefined
  const focused=doc.activeElement
  if(focused?.matches('textarea,[contenteditable=true],input:not([type=radio],[type=checkbox],[type=button],[type=submit],[type=range],[type=color])') ||
    (win.visualViewport && win.visualViewport.height<win.innerHeight*.8) ||
    (onSheet && !rail?.classList.contains('stowed')) ||
    (passages && (!currentPassage(passages) || passages.matches('[data-swn-immersive]'))))return
  const left=Math.max(6,box?.left??0)
  const right=Math.min(win.innerWidth-6,box?.right??win.innerWidth)
  const width=Math.min(368,Math.floor(right-left))
  const below=sheet?Math.max(0,Math.ceil(win.innerHeight-sheet.top)):0
  if(width<198 || win.innerHeight-below<244)return
  return {left:Math.round((left+right-width)/2),width,below}
}
