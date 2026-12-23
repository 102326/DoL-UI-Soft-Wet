import type {RecordSummary} from './save-index'
export type WriteMode='save'|'load'|'erase'
export type SaveRow={
  slot:number
  save?:HTMLButtonElement
  load:HTMLButtonElement
  erase:HTMLButtonElement
  title:string
  name:string
  date:string
  availability:string
}
type Store={active:boolean;lock:boolean;listLength:number;listPage:number;getSaveDetails:()=>Promise<unknown>}
const foreign='[data-sf-owner],[data-sw-owner]'
const blocked='[inert],[hidden],[aria-hidden=true],.hidden,[aria-disabled=true],'+foreign
const clean=(s:string)=>s.trim().replace(/\s+/g,' ')
const label=(n:Element)=>clean(n.textContent)
const inactive=(n:Element)=>n.closest(blocked) || n.matches(':disabled')
const one=<T extends Element=HTMLElement>(node:Element,selector:string)=>{
  const result=node.querySelectorAll<T>(selector)
  if(result.length===1)return result[0]
}

// Only project a strictly recognised native table. In particular, a second
// button or author-supplied link must never disappear behind the cards.
function row(node:Element,slot:number):SaveRow|undefined{
  if(!node.matches('div.savesListRow') || node.childElementCount!==2 || inactive(node))return
  const group=one(node,':scope > div.saveGroup')
  const erase=one<HTMLButtonElement>(node,':scope > button.deleteButton')
  if(!group || group.childElementCount!==4 || !erase || label(erase)!=='删除' || erase.childElementCount)return
  const key=one(group,':scope > .saveId')
  const name=one(group,':scope > .saveName')
  const buttons=one(group,':scope > .saveButton')
  const info=one(group,':scope > .saveDetails')
  if(!key || key.childElementCount || label(key)!==(slot?String(slot):'A') || !name || name.childElementCount ||
    !buttons || buttons.childElementCount!==(slot?2:1) || !info || info.childElementCount!==2 ||
    !info.matches(':has(> span:first-child + span.datestamp:last-child)') ||
    [...info.children].some(n=>n.childElementCount))return
  const save=slot?buttons.firstElementChild:undefined
  const load=buttons.lastElementChild
  if((save && (!(save instanceof HTMLButtonElement)||label(save)!=='保存'||save.childElementCount)) ||
    !(load instanceof HTMLButtonElement) || label(load)!=='读取'||load.childElementCount ||
    node.querySelectorAll('button').length!==(slot?3:2))return
  const availability=[save,load,erase].map(el=>el && !inactive(el)?'1':'0').join('')
  return {slot,save:save instanceof HTMLButtonElement?save:undefined,load,erase,name:label(name),availability,
    title:label(info.firstElementChild!),date:label(info.lastElementChild!)}
}

export function gameSummary(){
  const game=Reflect.get(window,'SugarCube')
  const state=game?.State,v=state?.variables
  if(!state || typeof state.passage!=='string' || !v || v.ironmanmode)return
  return {passage:state.passage as string,id:v.saveId as unknown,name:typeof v.saveName==='string'?v.saveName.trim():'',
    location:typeof v.location==='string'?v.location:'',owner:state.active as unknown}
}
export function sameGame(a:ReturnType<typeof gameSummary>,b:ReturnType<typeof gameSummary>){
  return !!a && !!b && a.owner===b.owner && a.passage===b.passage && a.id===b.id && a.name===b.name && a.location===b.location
}
export function readPanel(panel:HTMLElement){
  if(!panel.isConnected || !panel.matches('#customOverlay[data-overlay=saves]') || inactive(panel) ||
     !panel.closest('#passages[data-sw-next][data-swn-window=saves]'))return
  const root=one(panel,':scope > #customOverlayContent > #saveList')
  const game=gameSummary()
  if(!root || !game || root.querySelector(foreign))return
  const list=one(root,':scope > #saves-list-container')
  const page=one<HTMLInputElement>(root,':scope > ul.buttons > input[type=number]#pageNum')
  const length=one<HTMLInputElement>(root,':scope > ul.buttons > li > input[type=number]#pageLen')
  const clear=one<HTMLButtonElement>(root,':scope > ul.buttons > li > button.saves-clear')
  const db=Reflect.get(window,'idb') as Store|undefined
  if(!db || db.active!==true || typeof db.getSaveDetails!=='function' ||
    !list || inactive(list) || !page || !length || !clear || label(clear)!=='全部删除' ||
    inactive(page) || inactive(length) || !page.parentElement?.contains(length) ||
    page.min!=='1'||length.min!=='1'||!page.max||!length.max ||
    list.querySelector('a,input,select,textarea,img,canvas,summary,[role=button],[tabindex],[contenteditable],[onclick]'))return
  const num=page.valueAsNumber,size=length.valueAsNumber,max=Number(page.max)
  if(![num,size,max,Number(length.max)].every(n=>Number.isSafeInteger(n)&&n>=1) ||
     num>max || size>Number(length.max) || max*size>10000 ||
     db.listLength!==size || db.listPage!==num || list.childElementCount!==size+2)return
  const head=list.firstElementChild
  if(!head?.matches('.savesListRow:has(> .saveGroup > .saveId)') ||
    head.querySelector('button') || head.querySelector('.saveId')?.textContent!=='#')return
  const rows=new Map<number,SaveRow>()
  for(let i=0;i<=size;i++){
    const slot=i===0?0:(num-1)*size+i
    const item=row(list.children[i+1]!,slot)
    if(!item)return
    rows.set(slot,item)
  }
  return {root,list,page,num,size,limit:size*max,rows,db,clear,game}
}
export type PageTargets=NonNullable<ReturnType<typeof readPanel>>

export function agrees(page:PageTargets,data:Map<number,RecordSummary>){
  for(const r of page.rows.values()){
    const record=data.get(r.slot)
    if(!record){
      if(r.name || r.title || r.date || !r.load.disabled || !r.erase.disabled)return false
    }else if(!r.date || clean(record.title)!==r.title || (record.name && clean(record.name)!==r.name))return false
  }
  return true
}

export function samePage(a:PageTargets,b:PageTargets){
  if(a.db!==b.db || a.root!==b.root || a.list!==b.list || a.page!==b.page || a.num!==b.num ||
     a.size!==b.size || a.limit!==b.limit || a.clear!==b.clear || !sameGame(a.game,b.game))return false
  for(const r of a.rows.values()){
    const next=b.rows.get(r.slot)
    if(!next || r.availability!==next.availability || r.load!==next.load || r.save!==next.save || r.erase!==next.erase ||
       r.name!==next.name || r.title!==next.title || r.date!==next.date)return false
  }
  return true
}

export function usable(n:HTMLElement){
  const box=n.getClientRects()[0],style=getComputedStyle(n)
  return n.isConnected && !inactive(n) && !!box?.width && !!box.height &&
    style.visibility==='visible' && style.pointerEvents!=='none' &&
    !document.querySelector(':modal,#ui-overlay.open')
}
