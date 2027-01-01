import {currentPassage} from './passage'
import {passageBody} from './reading'
import {gripWidth} from './placement'
import {resizeOnFrame} from './resize'

const foreign='[data-sf-owner],[data-sw-owner],[hidden],.hidden,[aria-hidden=true],[inert],[contenteditable]'
const boundary='div:not([data-sf-owner],[data-sw-owner],[inert],[role],[tabindex],[contenteditable])'
const blank=/^[\t\n\f\r ]*$/
const action='a.link-internal.macro-link[role=link][tabindex="0"][data-passage]'
const linkKeys=new Set(['class','role','tabindex','data-passage','data-swn-choice'])
const iconKeys=new Set(['class','src','alt','data-swn-choice-icon'])
type Row={link:HTMLAnchorElement;icon?:HTMLImageElement;notes?:HTMLSpanElement[];before:boolean;after:boolean}

function plainIcon(node:Node):node is HTMLImageElement {
  return node instanceof HTMLImageElement && node.className==='icon' && !!node.getAttribute('src') &&
    node.getAttributeNames().every(name=>iconKeys.has(name))
}

// The link owns only its own words. A single short effect can sit at
// its side. Multiples in lessons, menus and fishing stay on the next
// line, in their original order. Any ambiguous tail rejects the row.
function effects(link:HTMLAnchorElement,icon:HTMLImageElement|undefined,nodes:Node[]){
  const to=link.dataset.passage!
  const fishing=/^Fishing (Beach|Pier|Forest Lake|Coast Path|Moor) Minigame Loop$/.test(to)
  if(!icon && !fishing)return
  const rank=nodes.at(-1)
  const count=rank && plainIcon(rank) && /^img\/ui\/star-[\w-]+\.png$/.test(rank.getAttribute('src')!)
    ?nodes.length-1:nodes.length
  const multi=/^(Science|History|Maths|English) Lesson (Focus|Socialise|Daydream)$/.test(to) ||
    to==='Cafe Coffee'||to==='Cafe Eat'||to==='Dancing Lesson'||to==='Yoga Classes Change Room'||fishing
  if(count<2||count%2||count>(multi?8:2) || fishing&&count!==4)return
  const result:HTMLSpanElement[]=[]
  for(let i=0;i<count;i+=2){
    const sep=nodes[i],label=nodes[i+1]
    if(!(sep instanceof Text && (fishing&&i===2?/^[:：]$/:/^\|$/).test(sep.data.trim()) &&
        label instanceof HTMLSpanElement && /^(green|red|gold|blue|pink|purple|orange|teal)$/.test(label.className) &&
        label.getAttributeNames().every(k=>k==='class'||k==='data-swn-choice-note') && !label.childElementCount))return
    const text=label.textContent.trim()
    if(!/^(?:([+−-])(?:\s*\1)?\s*)?[\u3400-\u9fff]{1,4}$/.test(text) &&
        !(multi && count>2 && /^[\u3400-\u9fff]{5,10}$/.test(text)))return
    result.push(label)
  }
  return result
}

// The four actions are siblings separated by text. Any extra content,
// including the in-place secondary menu, must keep its native layout.
function cardActions(body:HTMLElement){
  const box=body.querySelector<HTMLElement>(':scope > div#blackjackChoicesDiv')
  if(!box || box.matches(foreign) || body.querySelectorAll(':scope > #blackjackChoicesDiv').length!==1 ||
     !body.querySelector(':scope > div.left > div.card > .suit'))return
  const line=[...box.childNodes].filter(n=>!(n instanceof Text && blank.test(n.data)))
  if(line.length===7 && line.every((n,i)=>{
    if(i%2)return n instanceof Text && n.data.trim()==='|'
    return n instanceof HTMLAnchorElement && n.matches('a.link-internal.macro-link[role=link][tabindex="0"]') &&
      n.classList.length===2 && !n.childElementCount && n.textContent.trim() &&
      n.getAttributeNames().every(k=>linkKeys.has(k)) &&
      (i<4 ? n.dataset.passage==='Estate Blackjack' : !n.hasAttribute('data-passage'))
  }))return box
}

// A CSS adjacent sibling selector cannot tell "line break + link" from
// "line break + prose + link". Keep text nodes in the boundary check.
export function commandRows(body:HTMLElement){
  const result:Row[]=[]
  let previous:Row|undefined,icon:HTMLImageElement|undefined,link:HTMLAnchorElement|undefined
  let blocked=false,slots=0
  const tail:Node[]=[]
  function end(){
    const notes=tail.length && link && !blocked ? effects(link,icon,tail) : undefined
    if(!blocked && link && (!tail.length || notes)){
      const row:Row={link,icon,notes,before:!!previous,after:false}
      if(previous)previous.after=true
      result.push(row)
      previous=row
    }else previous=undefined
    icon=link=undefined
    tail.length=0
    blocked=false
    slots=0
  }
  for(const node of body.childNodes){
    if(node instanceof HTMLBRElement){
      if(node.attributes.length)blocked=true
      end()
      continue
    }
    if(blocked || node instanceof Text && blank.test(node.data))continue
    // Hidden insertion slots may contain line breaks as separate text nodes.
    // Never cross an element, a real character or a declared owner there.
    if(!link && !icon && node instanceof HTMLDivElement && node.matches(boundary) &&
        (node.hidden || node.style.display==='none') && !node.childElementCount &&
        blank.test(node.textContent) && ++slots<=3)continue
    // Some pages end without a final BR. These two empty slots then
    // follow the last action. A populated extension still ends the row.
    if(link && node instanceof HTMLDivElement && node.matches(boundary) &&
       !node.childElementCount && blank.test(node.textContent) &&
       (node.id==='append' && node.attributes.length===1 && !node.nextElementSibling?.nextElementSibling ||
        !node.nextElementSibling && node.style.display==='none' &&
          node.getAttributeNames().every(k=>k==='id' || k==='style')))continue
    if(!link && !icon && plainIcon(node)){
      icon=node
      continue
    }
    if(!link && node instanceof HTMLAnchorElement && node.matches(action) && node.classList.length===2 &&
        node.getAttributeNames().every(name=>linkKeys.has(name)) && node.dataset.passage?.trim() &&
        !node.childElementCount && node.textContent.trim()){
      link=node
      continue
    }
    if(link && tail.length<9)tail.push(node)
    else blocked=true
  }
  end()
  return result
}

export function commands(passages:HTMLElement){
  let watched:HTMLElement|undefined
  let owner:HTMLElement|undefined
  let marked=new Map<HTMLElement,string>()
  const inset=document.createElement('style')
  inset.dataset.swnCommandInsets=''
  // Wide rows can run under the fixed edge controls in a short viewport.
  // Keep the prose width, insetting only the ends which actually reach them.
  function measure(){
    if(!owner || !marked.size || !owner.isConnected)return inset.remove()
    const box=owner.getBoundingClientRect(),frame=document.documentElement.getBoundingClientRect()
    const room=Math.max(0,(box.width-160)/2)
    const left=Math.ceil(Math.min(room,Math.max(0,gripWidth+frame.left-box.left)))
    const right=Math.ceil(Math.min(room,Math.max(0,gripWidth+box.right-frame.right)))
    if(!left && !right)return inset.remove()
    const rule='#passages[data-sw-next] [data-swn-commands]{--swn-command-left:'+left+'px;--swn-command-right:'+right+'px}'
    if(inset.textContent!==rule)inset.textContent=rule
    if(!inset.isConnected)document.head.append(inset)
  }
  const size=resizeOnFrame(measure)
  function reconcile(next:Map<HTMLElement,string>){
    // A native redraw may copy annotated markup. Only rows validated on
    // this pass may keep a mark, even if a disabled clone replaced a link.
    if(owner)for(const copy of owner.querySelectorAll<HTMLElement>(
      ':scope > :is(a[data-swn-choice],img[data-swn-choice-icon],span[data-swn-choice-note],div[data-swn-card-actions])'
    )){
      if(!next.has(copy) && !marked.has(copy))
        copy.removeAttribute(copy instanceof HTMLAnchorElement?'data-swn-choice':
          copy instanceof HTMLImageElement?'data-swn-choice-icon':copy instanceof HTMLSpanElement?'data-swn-choice-note':'data-swn-card-actions')
    }
    for(const [el,attr] of marked)if(!next.has(el))el.removeAttribute(attr)
    if(!next.size){
      size.disconnect()
      inset.remove()
    }else if(!marked.size && owner){
      size.observe(owner)
      size.observe(document.documentElement)
    }
    marked=next
  }
  function clear(){
    reconcile(new Map())
    owner?.removeAttribute('data-swn-commands')
    owner=undefined
  }
  function leave(){
    observer.disconnect()
    watched=undefined
    clear()
  }
  function refresh(){
    const page=currentPassage(passages)
    if(!page?.hasAttribute('data-swn-reading'))return leave()
    if(watched!==page){
      leave()
      watched=page
      observer.observe(page,{subtree:true,childList:true,characterData:true,attributes:true})
    }
    const body=passageBody(page)
    if(!body || page.matches(foreign) || body.matches(foreign) ||
        body.querySelector('#next a[data-passage],#wardrobeList,#clothingShop-div'))return clear()
    if(body!==owner){
      clear()
      owner=body
      owner.dataset.swnCommands=''
    }
    const next=new Map<HTMLElement,string>()
    function mark(el:HTMLElement,attr:string,value:string){
      next.set(el,attr)
      if(el.getAttribute(attr)!==value)el.setAttribute(attr,value)
    }
    if(page.dataset.passage==='Estate Blackjack'){
      const table=cardActions(body)
      if(table)mark(table,'data-swn-card-actions','')
    }
    for(const {link,icon,notes,before,after} of commandRows(body)){
      mark(link,'data-swn-choice',before?after?'middle':'end':after?'start':'single')
      if(icon)mark(icon,'data-swn-choice-icon','')
      if(notes)for(const note of notes){
        const kind=notes.length>1?'stack':note.textContent.replace(/\s/g,'').length>3?'long':'short'
        mark(note,'data-swn-choice-note',kind)
      }
    }
    reconcile(next)
  }
  const observer=new MutationObserver(records=>{
    // A sheet may temporarily make the passage inert. Retain the page
    // subscription through that interval, not the marks or geometry work.
    if(records.some(({target,attributeName})=>!attributeName?.startsWith('data-swn-') &&
      (target===watched || target.parentNode===watched || target===owner || target.parentNode===owner ||
       target instanceof Text && target.parentNode?.parentNode===owner ||
       watched?.dataset.passage==='Estate Blackjack' && owner?.contains(target))))refresh()
  })
  return {refresh,leave,engaged:()=>false}
}
