import {firstLine,passageBody} from './reading'
import {currentPassage} from './passage'
import type {ReadingCue} from './reading-cue'
import {watchSession,type StoryWindow} from './session'

type Row=Text|HTMLParagraphElement|HTMLAnchorElement
type Spot={key:string;y:number;offset:number}
type Bookmark={page:string;points:Spot[];focus?:string;exact:boolean}
const owned='[hidden],.hidden,[aria-hidden=true],[inert],[data-sf-owner],[data-sw-owner]'
function key(node:Row){
  const text=node.textContent
  // Long alternatives may differ by a single word in the middle.
  return [node.nodeName,node instanceof HTMLAnchorElement?node.dataset.passage:'',text.length,text].join('|')
}
function rows(body:HTMLElement){
  return [...body.childNodes].filter((n):n is Row=>
    n instanceof Text?!!n.data.trim():(n instanceof HTMLParagraphElement ||
      (n instanceof HTMLAnchorElement && n.matches('.link-internal[data-passage]:not([aria-disabled=true])'))) &&
      !n.matches(owned) && !!n.textContent.trim())
}
function lineTop(node:Row,offset:number){
  if(offset>=0){
    const r=document.createRange()
    const walker=document.createTreeWalker(node,NodeFilter.SHOW_TEXT)
    for(let text:Node|null=node instanceof Text?node:walker.nextNode();text;text=walker.nextNode()){
      if(!(text instanceof Text))continue
      if(offset>=text.length){offset-=text.length;continue}
      r.setStart(text,offset)
      r.setEnd(text,offset+1)
      return r.getClientRects()[0]?.top
    }
  }else if(node instanceof HTMLElement)return node.getClientRects()[0]?.top
}
function capture(page:HTMLElement,body:HTMLElement,previous?:Spot):Bookmark|undefined{
  const line=firstLine(page)
  const text=line?.startContainer
  const list=rows(body)
  const active=list.find(n=>n instanceof HTMLAnchorElement && n===document.activeElement)
  const at=list.findIndex(n=>text?n.contains(text):n===active)
  const row=list[at]
  if(!row)return
  let offset=-1
  if(line && text){
    const prefix=document.createRange()
    prefix.selectNodeContents(row)
    prefix.setEnd(text,line.startOffset)
    offset=prefix.toString().length
  }
  const points:Spot[]=[]
  let exact=false
  for(const i of [at,at+1,at-1]){
    const item=list[i]
    if(!item)continue
    const k=key(item)
    if(list.some(n=>n!==item && key(n)===k))continue
    const start=i===at?offset:item instanceof Text?0:-1
    const y=lineTop(item,start)
    if(y===undefined)continue
    if(i===at)exact=true
    // The first character of a wrapped line changes with its width. Keep
    // the original character on that line until the reader moves away.
    if(i===at && previous?.key===k && previous.offset>=0 &&
       (start===previous.offset || lineTop(item,previous.offset)===y)){
      // scrollBy rounds to device pixels. Do not accumulate rounding on
      // each slider step when the same line is already in place.
      points.push(Math.abs(previous.y-y)<1?previous:{...previous,y})
    }
    else points.push({key:k,y,offset:start})
  }
  // A duplicate disappearing must not grant focus to the surviving copy.
  if(points.length){
    const focus=active && key(active)
    return {page:page.id,points,exact,focus:focus && !list.some(n=>n!==active && key(n)===focus)?focus:undefined}
  }
}

// This bookmark belongs to one rendering of one passage. Never jump back
// when revisiting a location later, or keep a node from an old save alive.
export function readingPosition(passages:HTMLElement,reset?:()=>void,cue?:ReadingCue){
  let page:HTMLElement|undefined,body:HTMLElement|undefined
  let bookmark:Bookmark|undefined,frame=0,readFrame=0
  let controller:AbortController|undefined
  function cancel(){
    cancelAnimationFrame(frame)
    frame=0
    bookmark=undefined
  }
  const stop=watchSession(window as StoryWindow,()=>{cancel();cue?.reset();reset?.()})
  function usable(){
    return page?.isConnected && body?.isConnected && !page.hasAttribute('data-swn-trial') &&
      !passages.matches('[data-swn-window],:has(:modal)') && !body.closest(owned)
  }
  function remember(){
    cancelAnimationFrame(readFrame)
    readFrame=0
    if(!frame && page && body && usable())bookmark=capture(page,body,bookmark?.points[0])
  }
  function scheduleRead(){
    if(!frame && !readFrame)readFrame=requestAnimationFrame(remember)
  }
  function restore(){
    if(!page || !body || !bookmark || page.id!==bookmark.page || !usable() || currentPassage(passages)!==page)return
    const candidates=rows(body)
    const one=(k:string)=>{
      const matched=candidates.filter(n=>key(n)===k)
      if(matched.length===1)return matched[0]
    }
    let exact=false
    for(const {key:k,offset,y} of bookmark.points){
      const target=one(k)
      if(!target)continue
      const top=lineTop(target,offset)
      if(top===undefined)continue
      exact=bookmark.exact && bookmark.points[0]?.key===k
      if(Math.abs(top-y)>.5)window.scrollBy({top:top-y,behavior:'instant'})
      break
    }
    if(bookmark.focus && document.activeElement===document.body){
      const link=one(bookmark.focus)
      if(link instanceof HTMLAnchorElement && link.getClientRects().length){
        link.focus({preventScroll:true})
        if(exact)cue?.focused(link)
      }
    }
  }
  function redraw(){
    if(frame || !bookmark || !usable())return
    const scroll=scrollY,focus=document.activeElement
    frame=requestAnimationFrame(()=>{
      if(scroll===scrollY && document.activeElement===focus)restore()
      frame=0
      scheduleRead()
    })
  }
  function interrupt(){
    cancel()
    scheduleRead()
  }
  const redraws=new MutationObserver(redraw)
  // A late font or an expanded inline passage can move the current line
  // without replacing a direct child. Share the existing cancellable frame.
  const reflow=new ResizeObserver(redraw)
  function leave(){
    cue?.reset()
    if(page && body && !frame && usable())remember()
    if(bookmark)bookmark.exact=false
    redraws.disconnect()
    reflow.disconnect()
    controller?.abort()
    controller=undefined
    cancelAnimationFrame(frame)
    cancelAnimationFrame(readFrame)
    readFrame=frame=0
    page=body=undefined
  }
  return {leave,dispose(){leave();cancel();stop()},sessionReady:stop.refresh,refresh(next?:HTMLElement){
    stop.refresh()
    const prose=next && passageBody(next)
    if(next===page && body===prose)return
    if(page)leave()
    if(!next || !prose || prose.closest(owned) || prose.querySelector(
      '#wardrobeList,#clothingShop-div,#next a[data-passage],:scope > #clothes-list'
    ))return cancel()
    page=next
    body=prose
    if(!page.id || bookmark?.page!==page.id)cancel()
    controller=new AbortController()
    const {signal}=controller
    for(const name of ['pointerdown','wheel','touchmove','keydown','focusin'])
      window.addEventListener(name,interrupt,{capture:true,passive:true,signal})
    window.addEventListener('onscrollend' in window?'scrollend':'scroll',scheduleRead,{passive:true,signal})
    body.addEventListener('click',remember,{capture:true,signal})
    body.addEventListener('keydown',e=>{
      if(e.key==='Enter' && !e.isComposing)remember()
    },{capture:true,signal})
    redraws.observe(body,{childList:true})
    if(page.hasAttribute('data-swn-reading'))reflow.observe(body)
    if(bookmark)redraw()
    else scheduleRead()
  }}
}
