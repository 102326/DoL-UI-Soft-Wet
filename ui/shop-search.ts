// Only intercept the known department replacement handler, even for pre-edit text.
// Filtering input events only during composition leaves the previous word's
// timer alive. Own just that timer; keep the game's normalizer and Widget.
const known='b813553cb076ea208770de405060a4b335fc0342b306717e1fa9cfc2c4724375'
type Listener=(this:HTMLInputElement,event:unknown)=>unknown
type Binding={handler:Listener;selector?:string;namespace?:string}
interface ShopWindow extends Window {
  jQuery?:{_data?:(el:HTMLElement,key:'events')=>{input?:Binding[];change?:Binding[]}|undefined}
  shopSearchReplacer?:(query:string)=>unknown
  clothingSlotToIconName?:(slot:string,outfits:boolean)=>unknown
  SugarCube?:{
    State:{temporary:{shopNameFilter:string;outfits:boolean};variables:{clothingShopSlot:string}}
    Macro:{has:(name:string)=>boolean}
    Wikifier:new (parent:DocumentFragment,source:string)=>unknown
  }
}

function pair(win:ShopWindow,input:HTMLInputElement){
  // No public jQuery equivalent for identifying two registrations of the
  // same function. Never unbind an event type or change a global hook.
  const table=win.jQuery?._data?.(input,'events')
  const matches=table?.input?.filter(slot=>!slot.namespace && !slot.selector &&
    table.change?.some(other=>other.handler===slot.handler && !other.namespace && !other.selector))
  const first=matches?.[0]
  if(matches?.length!==1 || !first)return
  const change=table?.change?.filter(slot=>slot.handler===first.handler)
  if(change?.length!==1 || !change[0])return
  const slots=[first,change[0]]
  if(slots.every(s=>Object.getOwnPropertyDescriptor(s,'handler')?.writable))return slots
}

export function shopSearch(root:HTMLElement,input:HTMLInputElement){
  const win:ShopWindow=window
  const game=win.SugarCube
  if(!game?.Macro?.has?.('shopCategoryReplace') || !game.Wikifier || !win.clothingSlotToIconName ||
     !win.shopSearchReplacer || !win.jQuery?._data || !win.crypto?.subtle)return
  const {State,Wikifier}=game
  const {clothingSlotToIconName,shopSearchReplacer}=win
  const events=new AbortController()
  const {signal}=events
  let restore:(()=>void)|undefined
  let checking=false
  let timer=0
  let composing=false
  const live=()=>!signal.aborted && root.isConnected && root.contains(input)

  async function prepare(){
    if(restore || checking || !live())return
    const slots=pair(win,input)
    if(!slots?.[0])return
    const original=slots[0].handler
    checking=true
    const code=Function.prototype.toString.call(original).replaceAll('\r\n','\n')
    const bits=await win.crypto.subtle.digest('SHA-256',new TextEncoder().encode(code))
    if(Array.from(new Uint8Array(bits),n=>n.toString(16).padStart(2,'0')).join('')!==known || !live())return
    const same=(fn:Listener)=>slots.every(s=>s.handler===fn) && pair(win,input)?.every((s,i)=>s===slots[i])
    if(!same(original))return

    const initial=input.value
    const session=State.temporary
    const type=State.variables.clothingShopSlot
    const category=clothingSlotToIconName(type,session.outfits)
    if(typeof category!=='string' || !/^[a-z_]+$/i.test(category) || typeof session.shopNameFilter!=='string')return
    const active=()=>live() && State.temporary===session && State.variables.clothingShopSlot===type && same(changed)

    function render(){
      if(!active() || composing)return
      const focused=document.activeElement===input
      const start=input.selectionStart,end=input.selectionEnd,dir=input.selectionDirection
      // Only a validated category identifier enters the macro. Query text
      // stays in the original temporary filter field, never in wiki source.
      new Wikifier(document.createDocumentFragment(),'<<shopCategoryReplace "'+category+'">>')
      const fresh=root.querySelector<HTMLInputElement>(':scope > #clothes-list .searchBar > #textbox--shopnamefiltertextbox')
      if(focused && fresh && fresh!==input && document.activeElement===document.body){
        fresh.focus({preventScroll:true})
        if(start!==null && end!==null)fresh.setSelectionRange(start,end,dir??'none')
      }
    }
    function changed(this:HTMLInputElement,event:unknown){
      if(!live())return
      if(!active())return original.call(this,event)
      if(composing)return
      const text=shopSearchReplacer(input.value)
      if(typeof text!=='string')return original.call(this,event)
      clearTimeout(timer)
      session.shopNameFilter=text
      if(input.value!==initial || text!==input.value)timer=window.setTimeout(render,300)
    }
    for(const slot of slots)slot.handler=changed
    restore=()=>{for(const slot of slots)if(slot.handler===changed)slot.handler=original}
    input.addEventListener('compositionstart',()=>{
      composing=true
      clearTimeout(timer)
    },{signal})
    input.addEventListener('compositionend',e=>{
      composing=false
      if(active())changed.call(input,e)
    },{signal})
  }
  // The widget binds its handlers after insertion. Retry on focus if it
  // wasn't ready. A different script or host keeps all native behaviour.
  const inspect=()=>{void prepare().catch(()=>{})}
  const ready=window.setTimeout(inspect,0)
  input.addEventListener('focus',inspect,{signal})
  return ()=>{
    events.abort()
    clearTimeout(ready)
    clearTimeout(timer)
    restore?.()
  }
}
