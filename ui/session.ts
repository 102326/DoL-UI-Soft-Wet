// A save callback announces an attempt. Only the game can commit a load.
// Thalia swaps the active history *before* initializing the loaded passage.
// On regular navigation (including after a failed attempt) it does so after.
type Callback=()=>void
export interface StoryWindow {
  document:Document
  jQuery?:(doc:Document)=>{on:(name:string,fn:Callback)=>void;off:(name:string,fn:Callback)=>void}
  SugarCube?:{
    State?:{active?:object;passage?:string;variables?:{saveId?:unknown}}
    Save?:{onLoad?:{add:(fn:Callback)=>void;delete:(fn:Callback)=>void}}
  }
}

export function watchSession(win:StoryWindow,reset:(reason:'load'|'new')=>void){
  // Stone Free may mount while SugarCube is still exporting Save. Catch
  // the end of that task, then retry on ordinary host refreshes only.
  let dispose:(()=>void)|undefined
  let stopped=false
  function refresh(){
    if(!stopped && !dispose)dispose=listen(win,reset)
    return !!dispose
  }
  if(!refresh())queueMicrotask(refresh)
  return Object.assign(()=>{
    stopped=true
    dispose?.()
    dispose=undefined
  },{refresh})
}

function listen(win:StoryWindow,reset:(reason:'load'|'new')=>void){
  const game=win.SugarCube,state=game?.State
  const hook=game?.Save?.onLoad
  if(!state || !win.jQuery || typeof hook?.add!=='function' || typeof hook.delete!=='function')return
  const events=win.jQuery(win.document)
  let attempt:object|undefined,restored:object|undefined
  let loading=false,fromTitle=false,oldId:unknown
  const load=()=>{attempt=state.active;restored=undefined}
  const history=()=>{
    if(attempt && state.active!==attempt)restored=state.active
    attempt=undefined
  }
  const init=()=>{
    loading=!!restored && restored===state.active
    fromTitle=state.passage==='Start'
    oldId=state.variables?.saveId
    attempt=restored=undefined
  }
  const end=()=>{
    const id=state.variables?.saveId
    const created=fromTitle && state.passage==='Start2' && Number.isSafeInteger(id) && oldId!==id
    const loaded=loading
    loading=fromTitle=false
    oldId=undefined
    if(loaded || created)reset(loaded?'load':'new')
  }
  const signals={':historyupdate':history,':passageinit':init,':passageend':end}
  hook.add(load)
  for(const [name,fn] of Object.entries(signals))events.on(name,fn)
  return ()=>{
    hook.delete(load)
    for(const [name,fn] of Object.entries(signals))events.off(name,fn)
  }
}
