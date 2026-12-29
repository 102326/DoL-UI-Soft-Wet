import {historySize,readingHistory} from './backlog'
import {historySearch} from './history-search'
import {material} from './material'
import {passageBody} from './reading'
import {currentPassage} from './passage'
import type {PreferenceStore} from './preferences'
import type {StoneFree} from '../sdk/connect'
import css from './reading-drawer.css?inline'

export function readingDrawer(host:StoneFree,store:PreferenceStore,passages:HTMLElement,root:ShadowRoot){
  const book=readingHistory()
  let current:HTMLElement|undefined,turn:number|undefined
  let drawn=0
  const surface=host.createDialog(document,css,'history-heading',close,closed,{enterMs:135,exitMs:0,x:15},root)
  const panel=surface.panel
  panel.className='reading-drawer'
  const wrapper=document.createElement('section')
  wrapper.className='sw-surface sw-glass'
  wrapper.innerHTML='<header><div><h2 id="history-heading">阅读回看</h2><small></small></div>'+
    '<button type="button" class="sw-action" data-find aria-expanded="false">查找</button>'+
    '<button type="button" class="sw-action" autofocus>关闭</button>'+
    '<div class="history-search" hidden><input type="search" aria-label="查找回看正文" placeholder="查找正文" autocomplete="off" maxlength="128">'+
    '<output aria-live="polite"></output><button type="button" class="sw-action" aria-label="上一处">↑</button>'+
    '<button type="button" class="sw-action" aria-label="下一处">↓</button></div></header>'+
    '<div role="region" tabindex="0" aria-label="此前的正文"></div>'+
    '<footer><button type="button" class="sw-action">更早的记录</button></footer>'
  const count=wrapper.querySelector('small')!
  const stream=wrapper.querySelector<HTMLElement>('[role=region]')!
  const done=wrapper.querySelector<HTMLButtonElement>('[autofocus]')!
  const footer=wrapper.querySelector('footer')!
  const earlier=footer.querySelector('button')!
  const resetSearch=historySearch(book,wrapper,stream,article)
  function article(i:number){
    const page=book.at(i)!
    const section=document.createElement('article')
    const label=document.createElement('h3')
    label.textContent=i?'往前 '+(i+1)+' 页':'上一页'
    const body=document.createElement('div')
    // Only literal, allow-listed tags and escaped text from copyProse.
    body.innerHTML=page.html
    section.append(label,body)
    if(page.clipped){
      const note=document.createElement('small')
      note.textContent='本页较长，只保留前段。'
      section.append(note)
    }
    return section
  }
  function draw(){
    const begin=drawn
    const end=Math.min(drawn+4,book.length)
    if(!end){
      const empty=document.createElement('p')
      empty.textContent='还没有可回看的正文。离开当前页后，文字会留在这里。'
      stream.append(empty)
    }
    let first:HTMLElement|undefined
    while(drawn<end){
      const section=article(drawn)
      stream.append(section)
      first??=section
      drawn++
    }
    footer.hidden=drawn===book.length
    earlier.textContent='再看更早的 '+Math.min(4,book.length-drawn)+' 页'
    if(begin && first){
      stream.scrollTop+=first.getBoundingClientRect().top-stream.getBoundingClientRect().top
      stream.focus({preventScroll:true})
    }else stream.scrollTop=0
  }
  function available(){
    const page=currentPassage(passages)
    return !!page && !page.matches('#passage-start,#passage-start2') &&
      (!!book.length || page.hasAttribute('data-swn-reading')) && !passages.hasAttribute('data-swn-window') &&
      !document.querySelector(':modal,:popover-open,#ui-overlay.open') && !root.querySelector(':modal')
  }
  let afterClose:(()=>void)|undefined
  function open(origin:HTMLButtonElement,resume?:()=>void){
    if(!origin.isConnected || !available() || panel.open || surface.closing)return
    const p=store.read()
    for(const [key,value] of Object.entries(material(p)))wrapper.style.setProperty(key,value)
    wrapper.style.setProperty('--swn-action-size',p.controls/100+'rem')
    stream.style.fontSize=p.font/100+'rem'
    stream.style.lineHeight=String(p.line/100)
    stream.style.setProperty('--history-gap',p.gap+'px')
    const source=current && passageBody(current)
    stream.style.fontFamily=source?getComputedStyle(source).fontFamily:''
    count.textContent='本次会话 · '+book.length+' / '+historySize+' 页'
    wrapper.querySelector<HTMLButtonElement>('[data-find]')!.disabled=!book.length
    draw()
    panel.append(wrapper)
    try{
      surface.show(origin)
      afterClose=resume
      passages.dataset.swnHistory=''
      stream.scrollTop=0
    }catch{closed()}
  }
  function closed(){
    const resume=afterClose
    afterClose=undefined
    if(resume)queueMicrotask(resume)
    delete passages.dataset.swnHistory
    wrapper.remove()
    resetSearch()
    stream.replaceChildren()
    drawn=0
  }
  function close(){surface.close()}
  done.onclick=close
  earlier.onclick=()=>{if(panel.open && !surface.closing)draw()}
  function reset(){
    close()
    // The destination is already attached. Retain it for its own departure.
    book.clear()
  }
  return {available,open,reset,
    refresh(page?:HTMLElement){
      current=page?.hasAttribute('data-swn-reading')?page:undefined
      const n=Reflect.get(window,'SugarCube')?.State?.turns
      turn=Number.isSafeInteger(n)?n:undefined
    },
    leave(observing:boolean){
      close()
      // A game that exposes state but no reliable load signal cannot
      // safely retain text across passages. The offline reader has no saves.
      if(!observing && Reflect.get(window,'SugarCube')?.State){
        current=undefined
        return book.clear()
      }
      const page=current
      current=undefined
      if(!page || currentPassage(passages)!==page || !page.hasAttribute('data-swn-reading'))return
      const body=passageBody(page)
      if(!body || body.closest('[data-sf-owner],[data-sw-owner],[hidden],.hidden,[aria-hidden=true]') ||
        body.querySelector('#wardrobeList,#clothingShop-div,#next a[data-passage]'))return
      book.record(body,turn)
    },
    dispose(){
      done.onclick=earlier.onclick=null
      surface.dispose()
      closed()
      book.clear()
      current=undefined
    }
  }
}
