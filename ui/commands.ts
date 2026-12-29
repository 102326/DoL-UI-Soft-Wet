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
type Row={link:HTMLAnchorElement;icon?:HTMLImageElement;before:boolean;after:boolean}

// A CSS adjacent sibling selector cannot tell "line break + link" from
// "line break + prose + link". Keep text nodes in the boundary check.
function rows(body:HTMLElement){
  const result:Row[]=[]
  let previous:Row|undefined,icon:HTMLImageElement|undefined,link:HTMLAnchorElement|undefined
  let blocked=false,slots=0
  function end(){
    if(!blocked && link){
      const row:Row={link,icon,before:!!previous,after:false}
      if(previous)previous.after=true
      result.push(row)
      previous=row
    }else previous=undefined
    icon=link=undefined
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
    if(!link && !icon && node instanceof HTMLImageElement && node.className==='icon' &&
        node.getAttribute('src') && node.getAttributeNames().every(name=>iconKeys.has(name))){
      icon=node
      continue
    }
    if(!link && node instanceof HTMLAnchorElement && node.matches(action) && node.classList.length===2 &&
        node.getAttributeNames().every(name=>linkKeys.has(name)) && node.dataset.passage?.trim() &&
        !node.childElementCount && node.textContent.trim()){
      link=node
      continue
    }
    blocked=true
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
      ':scope > a[data-swn-choice],:scope > img[data-swn-choice-icon]'
    )){
      if(!next.has(copy) && !marked.has(copy))
        copy.removeAttribute(copy instanceof HTMLAnchorElement?'data-swn-choice':'data-swn-choice-icon')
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
    for(const {link,icon,before,after} of rows(body)){
      mark(link,'data-swn-choice',before?after?'middle':'end':after?'start':'single')
      if(icon)mark(icon,'data-swn-choice-icon','')
    }
    reconcile(next)
  }
  const observer=new MutationObserver(records=>{
    // A sheet may temporarily make the passage inert. Retain the page
    // subscription through that interval, not the marks or geometry work.
    if(records.some(({target,attributeName})=>!attributeName?.startsWith('data-swn-') &&
      (target===watched || target.parentNode===watched || target===owner || target.parentNode===owner ||
       target instanceof Text && target.parentNode?.parentNode===owner)))refresh()
  })
  return {refresh,leave,engaged:()=>false}
}
