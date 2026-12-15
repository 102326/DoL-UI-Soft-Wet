// Only this adapter knows the game's anchors and passage lifecycle.
export interface GameWindow extends Window {
  StartConfig?: {version?:unknown}
  jQuery?: (doc:Document) => {
    on(events:string, fn:()=>void):void
    off(events:string, fn:()=>void):void
  }
  Wikifier?: new (target:HTMLElement, source:string)=>unknown
  SugarCube?: {Wikifier?: GameWindow['Wikifier']}
}

export interface Region {
  rail:HTMLElement
  caption:HTMLElement
  passages:HTMLElement
}

export interface Attachment {
  dispose():void
  refresh?():void
  leave?():void
}

export interface Entry {
  id:string
  title:string
  attach:(button:HTMLButtonElement, region:Region)=>Attachment
}

function locate(win:GameWindow):Region|undefined {
  if(win.StartConfig?.version!=='0.5.12.13') return
  const doc=win.document
  const rail=doc.querySelector<HTMLElement>('body > #ui-bar')
  const caption=rail?.querySelector<HTMLElement>(':scope > #ui-bar-body > #story-caption')
  const passages=doc.querySelector<HTMLElement>('body > #story > #passages')
  if(rail && caption && passages && rail.querySelector('#ui-bar-toggle')) return {rail,caption,passages}
}

export function renderWidget(win:GameWindow, target:HTMLElement, name:string) {
  const Wiki=win.Wikifier ?? win.SugarCube?.Wikifier
  if(!Wiki || !/^[a-zA-Z_][a-zA-Z0-9_]*$/.test(name))throw Error('Invalid or unavailable Widget')
  new Wiki(target,'<<'+name+'>>')
}

type Binding = {entry:Entry; button:HTMLButtonElement; live?:Attachment}

export function sidebar(win:GameWindow) {
  const doc=win.document
  const entries=new Map<string,Binding>()
  const events=win.jQuery?.(doc)
  let region:Region|undefined
  let stopped=false
  const invalid=(id:string)=>console.warn('[Stone Free] Inactive entry:',id)
  function detach(b:Binding) {
    const old=b.live
    b.live=undefined
    b.button.remove()
    try {old?.dispose()} catch {invalid(b.entry.id)}
  }

  // Keep the actual buttons. Moving a group once avoids a tug-of-war among
  // multiple authors independently trying to insert beside the same node.
  function place() {
    if(!region)return
    const group=region.caption.querySelector('#storyCaptionContent > #overlayButtons')
    let anchor:Element=group ?? region.caption
    const order=[...entries.values()].filter(b=>b.live)
    if(!group)order.reverse()
    for(const {button} of order){
      if(group){
        if(anchor.nextElementSibling!==button)anchor.after(button)
      }else if(anchor.previousElementSibling!==button)anchor.before(button)
      anchor=button
    }
  }
  const captionChange=new MutationObserver(place)
  let syncing=false
  let changed=false
  function refresh() {
    if(stopped)return
    // An interface can register or remove a tool inside mount/dispose. Finish
    // assigning the current owner before attaching any newly registered child.
    if(syncing){changed=true;return}
    syncing=true
    try{
      do {changed=false;sync()} while(changed && !stopped)
    }finally{syncing=false}
  }
  function sync() {
    const next=locate(win)
    if(!next || next.caption!==region?.caption || next.passages!==region.passages || next.rail!==region.rail){
      captionChange.disconnect()
      region=undefined
      for(const b of [...entries.values()])detach(b)
      region=next
      if(region)captionChange.observe(region.caption,{childList:true,subtree:true})
    }
    if(!region)return
    for(const b of [...entries.values()]){
      if(entries.get(b.entry.id)!==b)continue
      try{
        if(!b.live){
          if(doc.getElementById(b.entry.id))continue
          const current:Region=region
          const live=b.entry.attach(b.button,current)
          if(entries.get(b.entry.id)!==b || region!==current) live.dispose()
          else b.live=live
        }
      }catch{invalid(b.entry.id);detach(b)}
    }
    place()
    for(const b of [...entries.values()]){
      try {b.live?.refresh?.()} catch {invalid(b.entry.id);detach(b)}
    }
  }
  function leave(){
    for(const b of [...entries.values()]){
      try {b.live?.leave?.()} catch {invalid(b.entry.id);detach(b)}
    }
  }
  function add(entry:Entry){
    if(stopped || !events || !/^[A-Za-z][\w-]{0,79}$/.test(entry.id) || entries.has(entry.id) || !entry.title.trim())
      throw Error('Invalid or duplicate Stone Free entry')
    const button=doc.createElement('button')
    button.id=entry.id
    button.type='button'
    button.textContent=entry.title
    const b:Binding={entry,button}
    entries.set(entry.id,b)
    refresh()
    return ()=>{
      if(entries.get(entry.id)!==b)return
      entries.delete(entry.id)
      detach(b)
      refresh()
    }
  }
  const stages=':storyready.sfNext :passageend.sfNext'
  function hide(e:PageTransitionEvent) {
    if(e.persisted)return
    stopped=true
    events?.off(stages,refresh)
    events?.off(':passageinit.sfNext',leave)
    win.removeEventListener('pagehide',hide)
    captionChange.disconnect()
    region=undefined
    for(const b of [...entries.values()])detach(b)
    entries.clear()
  }
  events?.on(stages,refresh)
  events?.on(':passageinit.sfNext',leave)
  win.addEventListener('pagehide',hide)
  return {add}
}
