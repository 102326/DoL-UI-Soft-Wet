// Rebuild static prose from a small positive vocabulary. Source attributes,
// URLs, inline styles, handlers and custom elements never enter the output.
const elements=new Set(['p','div','span','br','hr','strong','b','em','i','u','s','del','small','sub','sup',
  'blockquote','ul','ol','li','h1','h2','h3','h4','h5','h6','ruby','rt','rp'])
const tones=['gold','yellow','orange','red','pink','purple','blue','lblue','teal','cyan','green','lime','grey','gray','white']
const skip='[hidden],.hidden,[inert],[aria-hidden=true],[data-sf-owner],[data-sw-owner],[data-passage],'+
  '[contenteditable],[tabindex]:not(:is(h1,h2,h3,h4,h5,h6)[tabindex="-1"]),[role],[aria-disabled=true],[onclick],[onpointerdown],[onmousedown],.link-internal,.macro-link,.error,'+
  '#customOverlayContainer,#gameVersionDisplay,#gameVersionDisplay2,#ui-dialog,#next'
const maximum=16384
export const historySize=24
type Entry={html:string;clipped:boolean}

export function copyProse(body:HTMLElement):Entry|undefined{
  const chunks:string[]=[]
  let nodes=0,room=maximum,content=false,clipped=false
  function visit(node:Node,depth:number){
    if(clipped || ++nodes>1800 || depth>26){clipped=true;return}
    if(node instanceof Text){
      let used=0
      for(const c of node.data.slice(0,room+1)){
        const safe=c==='<'?'&lt;':c==='>'?'&gt;':c==='&'?'&amp;':c
        if(safe.length>room)break
        chunks.push(safe)
        room-=safe.length
        used+=c.length
        if(!content && c.trim())content=true
      }
      if(used<node.length)clipped=true
      return
    }
    if(!(node instanceof HTMLElement))return
    // Keep an inline word between two pieces of prose, with none of
    // its original link semantics. Omit stand-alone choices and menus.
    const inline=node instanceof HTMLAnchorElement && node.parentElement?.localName==='p' &&
      node.previousSibling instanceof Text && !!node.previousSibling.data.trim() &&
      node.nextSibling instanceof Text && !!node.nextSibling.data.trim() && !node.childElementCount &&
      !node.matches('[hidden],.hidden,[aria-hidden=true],[inert],[data-sw-owner],[data-sf-owner]')
    if(!inline && (!elements.has(node.localName) || node.matches(skip)))return
    if(node.localName==='div' && node.querySelector(':scope > a ~ a') &&
      !node.querySelector(':scope > :is(p,h1,h2,h3,blockquote)') &&
      ![...node.childNodes].some(n=>n instanceof Text && n.data.trim()))return
    const style=getComputedStyle(node)
    if(style.display==='none' || style.visibility!=='visible' || style.contentVisibility==='hidden' || style.opacity==='0')return
    const tag=inline?'span':/^h[1-6]$/.test(node.localName)?'h3':node.localName
    const tone=tones.find(c=>node.classList.contains(c))
    const start='<'+tag+(tone?' class="'+tone+'"':'')+'>'
    const close=tag==='br'||tag==='hr'?'':'</'+tag+'>'
    if(room<start.length+close.length){clipped=true;return}
    room-=start.length+close.length
    chunks.push(start)
    if(close){
      walk(node,depth+1)
      chunks.push(close)
    }
  }
  function walk(parent:HTMLElement,depth:number){
    for(let n=parent.firstChild;n && !clipped;n=n.nextSibling)visit(n,depth)
  }
  walk(body,0)
  while(chunks.length && (chunks.at(-1)==='<br>' || !chunks.at(-1)!.trim()))chunks.pop()
  if(content)return {html:chunks.join(''),clipped}
}

export function readingHistory(){
  const entries=Array<Entry|undefined>(historySize)
  let count=0,head=0,turn:number|undefined
  return {
    get length(){return count},
    at(index:number){
      if(index>=0 && index<count)return entries[(head+historySize-index-1)%historySize]
    },
    record(body:HTMLElement,n?:number){
      const page=copyProse(body)
      if(!page)return
      // A settings refresh can rebuild the same story moment.
      if(count && n!==undefined && n===turn){
        entries[(head+historySize-1)%historySize]=page
        return
      }
      turn=n
      entries[head]=page
      head=(head+1)%historySize
      count=Math.min(historySize,count+1)
    },
    clear(){
      entries.fill(undefined)
      count=head=0
      turn=undefined
    }
  }
}
