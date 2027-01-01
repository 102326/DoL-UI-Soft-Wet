import {html,nothing,render} from 'lit'
import {watchKeyboard} from './keyboard-band'
import css from './page-find.css?inline'

const excluded='script,style,template,textarea,input,select,[contenteditable],[hidden],.hidden,[aria-hidden=true],[inert],[data-sf-owner],[data-sw-owner],[data-swn-private]'
const name='swn-page-match'

// Native entries keep their nodes, listeners and text. Never expand a group.
function matches(area:HTMLElement,query:string){
  const hits:Range[]=[]
  if(!query)return hits
  const pattern=new RegExp(query.replace(/[.*+?^${}()|[\]\\]/g,'\\$&'),'giu')
  const walker=document.createTreeWalker(area,NodeFilter.SHOW_TEXT)
  for(let node=walker.nextNode();node;node=walker.nextNode()){
    if(!(node instanceof Text) || !node.data.trim())continue
    const parent=node.parentElement
    if(!parent || parent.closest(excluded))continue
    for(const m of node.data.matchAll(pattern)){
      if(!parent.checkVisibility({visibilityProperty:true,opacityProperty:true}) &&
        (getComputedStyle(parent).display!=='contents'||getComputedStyle(parent).visibility!=='visible'))break
      const range=new Range()
      range.setStart(node,m.index)
      range.setEnd(node,m.index+m[0].length)
      if([...range.getClientRects()].some(r=>r.width>0&&r.height>0))hits.push(range)
    }
  }
  return hits
}

export function pageFind(){
  let area:HTMLElement|undefined,tabs:HTMLElement|undefined
  const box=document.createElement('span')
  box.dataset.swnFind=''
  const root=box.attachShadow({mode:'open'})
  const sheet=new CSSStyleSheet()
  sheet.replaceSync(css)
  root.adoptedStyleSheets=[sheet]
  let active=false,composing=false,query='',at=0,top=0
  let hits:Range[]=[],highlight:Highlight|undefined
  let keyboard:(()=>void)|undefined
  let bottom=innerHeight
  const field=()=>root.querySelector('input')!
  const clear=()=>{
    if(highlight && CSS.highlights.get(name)===highlight)CSS.highlights.delete(name)
    highlight=undefined
  }
  function live(){
    return area?.isConnected && box.parentNode===tabs && !area.closest(excluded) &&
      !document.querySelector('#ui-overlay.open,:modal')
  }
  function reveal(){
    clear()
    const target=hits[at]
    if(!target || !area || !live() || !area.contains(target.startContainer))return
    const rect=target.getClientRects()[0]
    if(!rect)return
    if(typeof Highlight==='function' && CSS.highlights && !CSS.highlights.has(name)){
      highlight=new Highlight(target)
      CSS.highlights.set(name,highlight)
    }
    const bounds=area.getBoundingClientRect()
    const height=Math.min(bounds.bottom,bottom)-bounds.top
    if(height>0)area.scrollTop+=rect.top-bounds.top-Math.max(0,(height-rect.height)/2)
  }
  function refresh(step=0){
    if(!active || !area || composing || !live())return
    const value=field().value.trim()
    const previous=hits[at]
    hits=matches(area,value)
    const same=hits.findIndex(r=>r.startContainer===previous?.startContainer && r.startOffset===previous.startOffset)
    at=value===query && hits.length?((same<0?0:same)+hits.length+step)%hits.length:0
    query=value
    paint()
    if(!value)area.scrollTop=top
    reveal()
  }
  function reset(){
    keyboard?.()
    keyboard=undefined
    bottom=innerHeight
    clear()
    active=composing=false
    query=''
    hits=[]
    at=0
    box.removeAttribute('data-open')
  }
  function toggle(){
    if(!area || !live())return
    if(active){
      reset()
      paint()
      area.scrollTop=top
      root.querySelector('button')!.focus({preventScroll:true})
    }else{
      top=area.scrollTop
      active=true
      box.setAttribute('data-open','')
      paint()
      field().focus({preventScroll:true})
      keyboard=watchKeyboard(field(),(_,edge)=>{bottom=edge;reveal()})
    }
  }
  function key(e:KeyboardEvent){
    if(composing||e.isComposing)return
    if(e.key==='Escape'){e.preventDefault();toggle()}
    if(e.key==='Enter'){e.preventDefault();refresh(e.shiftKey?-1:1)}
  }
  // Keep search keystrokes inside the feature without swallowing IME input.
  for(const type of ['keydown','keypress','keyup'])root.addEventListener(type,e=>e.stopPropagation())
  function paint(){
    render(active?html`<input type="search" aria-label="本页查找" placeholder="本页查找" maxlength="100"
      @compositionstart=${()=>{composing=true}} @compositionend=${()=>{composing=false;refresh()}}
      @input=${()=>refresh()} @keydown=${key}>
      <output aria-live="polite">${hits.length?at+1:0}/${hits.length}</output>
      <button aria-label="上一个匹配" ?disabled=${hits.length<2} @click=${()=>refresh(-1)}>↑</button>
      <button aria-label="下一个匹配" ?disabled=${hits.length<2} @click=${()=>refresh(1)}>↓</button>
      <button aria-label="清除并返回" @click=${toggle}>×</button>`:
      html`<button aria-label="本页查找" @click=${toggle}>查找</button>`,root)
  }
  const observer=new MutationObserver(()=>{
    if(area?.querySelector('.error'))bind()
    else if(active && (query || field().value))refresh()
  })
  function bind(panel?:HTMLElement){
    const next=panel?.querySelector<HTMLElement>(':scope > #customOverlayContent')
    const head=panel?.querySelector<HTMLElement>(':scope > #customOverlayTitle > #overlayTabs.tab')
    const error=next?.querySelector('.error')
    if(next && head && !error && next===area && head===tabs && box.parentNode===head)return
    if(area){
      observer.disconnect()
      reset()
      render(nothing,root)
      box.remove()
      area=tabs=undefined
    }
    if(!next || !head || error)return
    area=next
    tabs=head
    head.append(box)
    paint()
    observer.observe(next,{subtree:true,childList:true,characterData:true,attributes:true,
      attributeFilter:['hidden','open','inert','aria-hidden','class','style','data-sf-owner','data-sw-owner','data-swn-private','contenteditable']})
  }
  return {bind}
}
