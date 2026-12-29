import {currentPassage} from './passage'
import {passageBody} from './reading'

const name='swn-read-return'
export const canCue=typeof Highlight==='function' && !!globalThis.CSS?.highlights &&
  CSS.supports('selector(::highlight('+name+'))')
const excluded='[hidden],.hidden,[aria-hidden=true],[inert],[data-sf-owner],[data-sw-owner],[contenteditable]'
const interactive='a,button,label,select,textarea,input,[role],[tabindex],[onclick]'
function line(body:HTMLElement,node:Node){
  if(!(node instanceof Text) || !body.contains(node) || node.parentElement?.closest(excluded))return
  if(node.parentNode===body)return node
  const row=node.parentElement?.closest('p')
  if(row?.parentElement===body && !node.parentElement?.closest(interactive))return row
}

// A selected passage is an explicit reading position. A visible line,
// a neighbouring row or the control that opens a window is not one.
function selection(passages:HTMLElement){
  const page=currentPassage(passages)
  const body=page && passageBody(page)
  const sel=document.getSelection()
  if(!page?.hasAttribute('data-swn-reading') || !body || !sel || sel.isCollapsed || sel.rangeCount!==1)return
  const range=sel.getRangeAt(0).cloneRange()
  const {startContainer,endContainer,startOffset,endOffset}=range
  const row=line(body,startContainer)
  if(!row || row!==line(body,endContainer))return
  const mixed=()=>row instanceof HTMLElement &&
    [...row.querySelectorAll(excluded+','+interactive)].some(n=>range.intersectsNode(n))
  if(mixed())return
  const text=range.toString()
  if(!text.trim())return
  // A live Range alone can silently move to another node during a redraw.
  return ()=>{
    if(page===currentPassage(passages) && passageBody(page)===body &&
       startContainer===range.startContainer && endContainer===range.endContainer &&
       startOffset===range.startOffset && endOffset===range.endOffset &&
       line(body,startContainer)===row && line(body,endContainer)===row && !mixed() && range.toString()===text)return range
  }
}

export function readingCue(passages:HTMLElement,root:ShadowRoot){
  let active=false,revision=0
  let clear:(()=>void)|undefined
  let pending:{button:HTMLButtonElement;id:number;read:ReturnType<typeof selection>}|undefined
  function reset(){
    revision++
    pending=undefined
    clear?.()
  }
  function mark(range:Range){
    const page=currentPassage(passages)
    if(!active || !page?.hasAttribute('data-swn-reading') || !page.contains(range.commonAncestorContainer) ||
       page.closest(excluded) || document.hidden || root.querySelector(':modal') ||
       document.querySelector(':modal,:popover-open,#ui-overlay.open') ||
       passages.matches('[data-swn-window],[data-swn-history]') || CSS.highlights.has(name))return
    const rect=range.getBoundingClientRect()
    if(rect.width<=0 || rect.height<=0 || rect.top<0 || rect.bottom>innerHeight ||
       rect.right<=0 || rect.left>=innerWidth || page.hasAttribute('data-swn-cue'))return
    const entry=new Highlight(range)
    const events=new AbortController()
    const observer=new MutationObserver(()=>clear?.())
    const stop=()=>{
      if(CSS.highlights.get(name)===entry)CSS.highlights.delete(name)
      delete page.dataset.swnCue
      events.abort()
      observer.disconnect()
      clearTimeout(timer)
      clear=undefined
    }
    const timer=window.setTimeout(stop,600)
    clear=stop
    CSS.highlights.set(name,entry)
    page.dataset.swnCue=''
    observer.observe(page,{subtree:true,childList:true,characterData:true})
    // scrollBy has already moved the viewport when we restore focus, but
    // its scroll event may arrive one frame later.
    const x=scrollX,y=scrollY
    window.addEventListener('scroll',e=>{
      if(x!==scrollX || y!==scrollY ||
         (e.target instanceof Element && e.target.contains(range.commonAncestorContainer)))stop()
    },{signal:events.signal,capture:true,passive:true})
    for(const event of ['pointerdown','keydown','wheel','touchmove','input','pagehide','blur'])
      window.addEventListener(event,stop,{signal:events.signal,capture:true,passive:true})
    document.addEventListener('visibilitychange',stop,{signal:events.signal})
  }
  function down(e:PointerEvent){
    pending=undefined
    if(e.isPrimary && e.button===0 && e.currentTarget instanceof HTMLButtonElement)
      pending={button:e.currentTarget,id:e.pointerId,read:selection(passages)}
  }
  return {
    reset,
    bind(enabled:boolean,buttons:HTMLButtonElement[]){
      reset()
      active=enabled && canCue
      for(const b of buttons){
        b.onpointerdown=active?down:null
        b.onpointercancel=active?reset:null
      }
    },
    // Snapshot before the button takes focus. Consume it only for the same
    // gesture. Keyboard activation must still have a real selection.
    take(button:HTMLButtonElement,event:MouseEvent){
      const prior=pending
      reset()
      if(!active)return
      const read=event.detail===0?selection(passages):
        prior?.button===button && event instanceof PointerEvent && prior.id===event.pointerId?prior.read:undefined
      if(!read)return
      const token=revision
      return ()=>{
        if(revision!==token || root.activeElement!==button || !button.isConnected)return
        revision++
        const range=read()
        if(range)mark(range)
      }
    },
    focused(link:HTMLAnchorElement){
      if(!active || document.activeElement!==link || link.closest(excluded) ||
          link.matches('[aria-disabled=true]') || link.querySelector(excluded))return
      reset()
      const range=document.createRange()
      range.selectNodeContents(link)
      mark(range)
    }
  }
}

export type ReadingCue=ReturnType<typeof readingCue>
