import {createApp,h,shallowRef} from 'vue'
import SaveCards from './SaveCards.vue'
import {summaries,sameRecord,vacancy,byDate,type RecordSummary} from './save-index'
import {agrees,readPanel,sameGame,samePage,usable,type PageTargets,type WriteMode} from './save-targets'
import {passageBody} from './reading'

export type Action=WriteMode|'create'|'jump'
type Session={locked:boolean}
type Catalog=Map<number,RecordSummary>
interface Card {
  slot:number
  name:string
  date:string
  save:boolean
  load:boolean
  erase:boolean
  data?:RecordSummary
}
export interface CardView {
  cards:Card[]
  records:RecordSummary[]
  current:{name:string;title:string;location:string}
  limit:number
  page:number
  locked:boolean
  allow:boolean
  busy:boolean
  notice:string
  focus?:number
}
function describe(panel:HTMLElement,page:PageTargets){
  const passage=panel.closest<HTMLElement>('.passage:not(.passage-out)')
  const body=passage && passageBody(passage)
  const text=body && [...body.childNodes].find(n=>n instanceof Text && n.data.trim() ||
    n instanceof HTMLParagraphElement && !n.querySelector('a,button,input,select') && n.innerText.trim())
  const clock=document.querySelector<HTMLElement>('#stats .content')?.innerText?.trim().replace(/\s+/g,' ').slice(0,52)
  return {name:page.game.name,title:text?.textContent?.trim().replace(/\s+/g,' ').slice(0,140)??'',
    location:clock || page.game.passage}
}
async function details(page:PageTargets){
  if(page.db.lock)return
  try{return summaries(await page.db.getSaveDetails())}catch{return}
}
const stale='槽位、页面或进度有变化，已停止。请重新打开存档核对。'

// One owner per native window, not per row. A native page flip replaces
// the table. Only the explicit new-slot command can span one such flip.
export function saveCards(panel:HTMLElement,session:Session){
  let offered:PageTargets|undefined,records:Catalog|undefined
  let stopped=false,raw=false,sent=false,serial=0
  let jump:{from:PageTargets;slot:number;create:boolean;expires:number}|undefined
  const state=shallowRef<CardView>()
  const pane=document.createElement('section')
  pane.setAttribute('aria-label','存档卡片')
  const warning=document.createElement('p')
  warning.setAttribute('role','status')
  warning.textContent='暂时无法核对全部槽位，已保留原始布局。请重新打开存档确认后再操作。'
  const restore=document.createElement('button')
  restore.type='button'
  restore.textContent='卡片布局'
  restore.dataset.swnSaveRestore=''
  let app:ReturnType<typeof createApp>|undefined
  function hide(){
    serial++
    sent=false
    if(offered){
      delete offered.list.dataset.swnSlots
      delete offered.clear.dataset.swnClear
    }
    offered=undefined
    records=undefined
    app?.unmount()
    app=undefined
    pane.remove()
    state.value=undefined
    restore.remove()
    warning.remove()
  }
  function original(){
    raw=true
    jump=undefined
    hide()
    sync()
    restore.focus({preventScroll:true})
  }
  restore.onclick=()=>{
    raw=false
    warning.remove()
    restore.remove()
    sync()
  }
  function tell(text:string){
    if(state.value)state.value={...state.value,busy:false,notice:text}
  }
  function reveal(advanced:boolean){
    if(offered)offered.clear.dataset.swnClear=advanced && !session.locked?'shown':'hidden'
  }
  function lock(){
    if(!state.value || !offered || sent)return
    serial++
    jump=undefined
    session.locked=!session.locked
    reveal(false)
    state.value={...state.value,locked:session.locked,busy:false,notice:''}
  }
  function draw(page:PageTargets,data:Catalog,focus?:number,notice=''){
    const cards=[...page.rows.values()].map(r=>({slot:r.slot,name:r.name,date:r.date,
      save:!!r.save && !r.save.disabled,load:!r.load.disabled,erase:!r.erase.disabled,data:data.get(r.slot)}))
    const allow=Number.isSafeInteger(page.game.id) && cards.some(c=>c.save)
    records=data
    state.value={cards,records:byDate(data),current:describe(panel,page),limit:page.limit,page:page.num,
      locked:session.locked,allow,busy:false,notice,focus}
    if(!app){
      pane.replaceChildren()
      app=createApp({render:()=>h(SaveCards,{view:state.value!,activate,original,lock,reveal})})
      app.mount(pane)
    }
  }
  function next(page:PageTargets,slot:number,create:boolean){
    if(!usable(page.page) || slot<1 || slot>page.limit)return tell('当前无法定位该页。')
    jump={from:page,slot,create,expires:performance.now()+3000}
    page.page.value=String(Math.ceil(slot/page.size))
    page.page.dispatchEvent(new Event('change',{bubbles:true}))
    // Never poll for a button or repeat the request. A redraw is required.
    if(state.value && jump)state.value={...state.value,notice:'正在等待原生列表换页，可切回原始布局。'}
  }
  async function activate(action:Action,id=0){
    const view=state.value,base=offered,data=records
    if(!view || !base || !data || sent || view.busy || jump || stopped || raw ||
       !pane.isConnected || !usable(pane) || (session.locked && action!=='load' && action!=='jump'))return
    const create=action==='create'
    const slot=create?vacancy(data,base.limit):id
    if(slot===undefined)return tell('没有空的手动槽。')
    const mode=create?'save':action
    if(mode==='save' && !view.allow)return
    const prior=data.get(slot)
    if(mode!=='save' && !prior)return
    const token=++serial
    state.value={...view,busy:true,notice:''}
    const fresh=await details(base)
    if(token!==serial)return
    const current=readPanel(panel)
    if(!fresh || !current || !samePage(base,current) || current.db.lock || !agrees(current,fresh) ||
       !sameRecord(prior,fresh.get(slot)) || (create && vacancy(fresh,current.limit)!==slot) ||
       !usable(pane))return tell(stale)
    if(mode==='jump' || (create && !current.rows.has(slot)))return next(current,slot,create)
    const native=current.rows.get(slot)?.[mode]
    if(!native || base.rows.get(slot)?.[mode]!==native || (mode!=='load' && session.locked))return tell(stale)
    // Temporarily expose the original only within this task, so checks
    // include the game's own visibility and pointer rules, not our mask.
    delete current.list.dataset.swnSlots
    try{
      if(!usable(native))return tell(stale)
      state.value={...view,busy:true,notice:'操作已交给游戏，请等待结果。未更新时请重新打开存档核对。'}
      sent=true
      native.click()
    }finally{
      if(offered===base && !raw && !stopped)base.list.dataset.swnSlots=''
    }
  }
  async function show(page:PageTargets){
    const token=++serial
    offered=page
    page.list.dataset.swnSlots=''
    reveal(false)
    pane.dataset.swnSaves=''
    const fallback=document.createElement('button')
    fallback.type='button'
    fallback.textContent='原始布局'
    fallback.onclick=original
    pane.replaceChildren('正在读取存档摘要… ',fallback)
    page.list.before(pane)
    const fresh=await details(page)
    if(token!==serial)return
    const current=readPanel(panel)
    const request=jump
    jump=undefined
    if(!current || !samePage(page,current) || !fresh || current.db.lock || !agrees(page,fresh)){
      hide()
      if(current && current.list===page.list){
        raw=true
        current.list.before(warning,restore)
      }
      return
    }
    const located=request && request.from.db===page.db && sameGame(request.from.game,page.game) &&
      request.from.size===page.size && request.from.limit===page.limit && request.expires>=performance.now() &&
      page.rows.has(request.slot)
    if(request?.create && (!located || session.locked || vacancy(fresh,page.limit)!==request.slot)){
      draw(page,fresh,undefined,stale)
      return
    }
    draw(page,fresh,located?request.slot:undefined,request && !located?stale:'')
    if(request?.create && located)void activate('create')
  }
  function sync(){
    if(stopped)return
    const page=readPanel(panel)
    if(page && offered && samePage(offered,page) && pane.parentNode===page.root)return
    if(offered)hide()
    if(raw){
      if(page && restore.nextElementSibling!==page.list)page.list.before(restore)
      return
    }
    if(!page){
      if(!panel.isConnected || panel.querySelector('.saveBorder') || !panel.querySelector('#saveList'))jump=undefined
      return
    }
    void show(page)
  }
  function interrupt(event:Event){
    if(sent || !event.isTrusted || !(event.target instanceof Node) || pane.contains(event.target))return
    if(jump || state.value?.busy){
      jump=undefined
      if(state.value){serial++;tell(stale)}
    }
  }
  const observer=new MutationObserver(changes=>{
    if(changes.some(r=>!pane.contains(r.target) &&
      !(r.type==='childList' && [...r.removedNodes,...r.addedNodes].every(n=>n===pane||n===restore||n===warning))))sync()
  })
  observer.observe(panel,{childList:true,subtree:true,characterData:true,attributes:true,
    attributeFilter:['id','disabled','aria-disabled','class','hidden','inert','aria-hidden','data-sf-owner','data-sw-owner']})
  for(const type of ['pointerdown','keydown','input'])panel.addEventListener(type,interrupt,true)
  sync()
  return ()=>{
    stopped=true
    observer.disconnect()
    for(const type of ['pointerdown','keydown','input'])panel.removeEventListener(type,interrupt,true)
    restore.onclick=null
    jump=undefined
    hide()
  }
}
