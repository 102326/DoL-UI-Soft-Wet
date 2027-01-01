import {commandRows} from './commands'
import {currentPassage} from './passage'
import {firstLine,passageBody} from './reading'

// A trip belongs to one live rendering. Never follow a copied link or a
// Range that the browser silently moved to the parent during replacement.
export function readingTrip(passages:HTMLElement,slot:HTMLElement,covered:()=>boolean){
  const button=document.createElement('button')
  button.type='button'
  button.className='sw-action sw-surface reading-trip'
  let page:HTMLElement|undefined,body:HTMLElement|undefined
  let groups:HTMLAnchorElement[]=[]
  let target:HTMLAnchorElement|undefined
  let saved:{node:Text;offset:number;text:string;top:number;link:HTMLAnchorElement;to:string}|undefined
  let frame=0,events:AbortController|undefined
  const resize=new ResizeObserver(schedule)
  const changes=new MutationObserver(scan)
  function line(){
    if(!saved || !body?.contains(saved.node) || saved.node.data!==saved.text)return
    const range=document.createRange()
    range.setStart(saved.node,saved.offset)
    range.setEnd(saved.node,saved.offset+1)
    return range.getClientRects()[0]?.top
  }
  function scan(){
    if(!body)return
    groups=commandRows(body).filter(row=>!row.before).map(row=>row.link)
    if(saved && (!groups.includes(saved.link)||saved.to!==saved.link.dataset.passage||line()===undefined))saved=undefined
    target=saved?.link??groups[0]
    schedule()
  }
  function usable(){
    return page && body && target?.isConnected && !covered() && currentPassage(passages)===page &&
      page.matches('[data-swn-reading]:not([data-swn-trial])') && passageBody(page)===body &&
      !passages.matches('[data-swn-window],[data-swn-history]') &&
      !target.closest('[inert],[hidden],.hidden,[aria-hidden=true],[data-sf-owner],[data-sw-owner]') &&
      target.checkVisibility({visibilityProperty:true}) &&
      !document.activeElement?.matches('input,textarea,select,[contenteditable]') &&
      (visualViewport?.height??innerHeight)>=innerHeight-64
  }
  function update(){
    frame=0
    if(!saved)target=groups.find(link=>link.getBoundingClientRect().bottom>0)
    if(!target || !body || !page || !usable())return button.remove()
    const box=target.getBoundingClientRect()
    if(!saved && (box.top<innerHeight || box.top-body.getBoundingClientRect().top<innerHeight ||
      !firstLine(page)))return button.remove()
    const label=saved?'回到原段':'前往选项'
    if(button.textContent!==label)button.textContent=label
    if(!button.isConnected)slot.append(button)
    button.toggleAttribute('data-return',!!saved)
  }
  function schedule(){
    if(body && (groups.length || button.isConnected) && !frame)frame=requestAnimationFrame(update)
  }
  button.onclick=()=>{
    if(!page || !target || !usable())return
    const returning=!!saved,link=target
    scan()
    if(!saved)target=groups.find(link=>link.getBoundingClientRect().bottom>0)
    if(link!==target || returning!==!!saved)return
    if(saved){
      const top=line()
      if(top!==undefined)window.scrollBy({top:top-saved.top,behavior:'instant'})
      saved=undefined
    }else{
      const range=firstLine(page),node=range?.startContainer
      const top=link.getBoundingClientRect().top
      if(!range || !(node instanceof Text) || top<innerHeight)return
      saved={node,offset:range.startOffset,text:node.data,top:range.getBoundingClientRect().top,
        link,to:link.dataset.passage!}
      window.scrollBy({top:top-Math.min(100,innerHeight/4),behavior:'instant'})
    }
    button.focus({preventScroll:true})
    schedule()
  }
  function leave(){
    events?.abort()
    resize.disconnect()
    changes.disconnect()
    cancelAnimationFrame(frame)
    frame=0
    groups=[]
    body=page=target=saved=undefined
    button.remove()
  }
  function refresh(next?:HTMLElement){
    const prose=next?.hasAttribute('data-swn-reading')?passageBody(next):undefined
    if(next===page && prose===body)return schedule()
    leave()
    if(!next || !prose)return
    page=next
    body=prose
    events=new AbortController()
    const {signal}=events
    window.addEventListener('scroll',schedule,{passive:true,signal})
    window.addEventListener('resize',schedule,{signal})
    visualViewport?.addEventListener('resize',schedule,{signal})
    for(const event of ['focusin','focusout','toggle'])document.addEventListener(event,schedule,{capture:true,signal})
    resize.observe(body)
    changes.observe(body,{childList:true,subtree:true,characterData:true,attributes:true,
      attributeFilter:['data-passage','aria-disabled','aria-hidden','hidden','inert']})
    scan()
  }
  return {refresh,leave,schedule}
}
