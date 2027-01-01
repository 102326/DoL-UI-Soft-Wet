import type {Region,StoneFree} from '../sdk/connect'
import type {PreferenceStore} from './preferences'
import {defaults,limits} from './preferences'
import {currentPassage} from './passage'
import {firstLine} from './reading'
import {readingTrip} from './reading-trip'
import type {ReadingCue} from './reading-cue'
import {material} from './material'
import css from './reader-tools.css?inline'

type Sheet=NonNullable<ReturnType<NonNullable<StoneFree['presentSheet']>>>
type History={open:(button:HTMLButtonElement,resume?:()=>void)=>void;available:()=>boolean}

export function immersion(host:StoneFree,{passages,rail,caption}:Region,store:PreferenceStore,
  root:ShadowRoot,history:History,update:()=>void,cue:ReadingCue){
  const layer=host.createLayer(document,css,document.body,root)
  const tools=document.createElement('nav')
  tools.className='reader-tools sw-surface sw-glass'
  tools.setAttribute('aria-label','沉浸阅读')
  function action(name:string,short:string,click:(e:MouseEvent)=>void){
    const button=document.createElement('button')
    button.type='button'
    button.className='sw-action'
    button.textContent=short
    button.setAttribute('aria-label',name)
    button.title=name
    button.onclick=click
    tools.append(button)
    return button
  }
  const status=action('查看角色状态','状态',showStatus)
  const book=action('阅读回看','回看',e=>history.open(book,cue.take(book,e)))
  const exit=action('退出沉浸','退出沉浸',()=>end(true))
  const stopCue=store.subscribe(['readingCue'],p=>cue.bind(p.readingCue,[status,book]))
  let active=false,blocked=false
  const trip=readingTrip(passages,layer.slot,()=>blocked||covered()||!!root.querySelector('.anchor:not([inert]) #shortcuts'))
  let origin:HTMLButtonElement|undefined
  let sheet:Sheet|undefined
  let releaseBack:(()=>void)|undefined
  let start:{top:number;after:number;width:number;height:number}|undefined

  function meters(){
    if(!host.presentSheet || !caption.isConnected || !rail.contains(caption))return
    const groups=caption.querySelectorAll<HTMLElement>(
      '#storyCaptionDiv > #storyCaptionContent > :is(#statmeters:has(> #stresscaption):has(> #tirednesscaption),div:has(> meter))')
    const node=groups[0]
    if(groups.length!==1 || !node || node.closest('[hidden],.hidden,[inert],[data-sw-owner],[data-sf-owner]') ||
       node.querySelector('button,a,input,select,[role=button],[onclick],[data-sw-owner],[data-sf-owner]'))return
    return node
  }
  function closeStatus(){
    if(!sheet)return false
    sheet.dispose()
    return true
  }
  function showStatus(event:MouseEvent){
    if(!active || blocked || sheet || covered())return
    const node=meters()
    if(!node)return
    const resume=cue.take(status,event)
    const button=document.createElement('button')
    button.type='button'
    button.textContent='返回正文'
    button.dataset.swnEndPeek=''
    button.onclick=closeStatus
    node.dataset.swnPeek=''
    node.prepend(button)
    const cleanup=()=>{
      button.onclick=null
      button.remove()
      delete node.dataset.swnPeek
      sheet=undefined
      // presentSheet restores the sibling inert flags after abort delivery.
      queueMicrotask(()=>{
        if(active && !blocked && !covered() && !sheet){
          status.focus({preventScroll:true})
          resume?.()
        }
      })
    }
    sheet=host.presentSheet?.(node,button,'角色状态',closeStatus)
    if(!sheet || sheet.signal.aborted)return cleanup()
    sheet.signal.addEventListener('abort',cleanup,{once:true})
  }
  function covered(){
    return !!document.querySelector(':modal,:popover-open,#ui-overlay.open') || !!root.querySelector(':modal')
  }
  function available(){
    const page=currentPassage(passages)
    return !active && !blocked && !covered() && !!page?.matches('[data-swn-reading]') &&
      !page.closest('[inert],[hidden],[aria-hidden=true]') && !page.querySelector('.error') && !rail.matches('.gateBlur')
  }
  // Keep the first visible character on its line through width changes.
  // A range is used synchronously, never retained after a reflow.
  function align(change:()=>void){
    const page=currentPassage(passages)
    const line=scrollY>0 && page?firstLine(page):undefined
    const before=line?.getBoundingClientRect().top
    change()
    if(line && before!==undefined && page?.contains(line.startContainer)){
      const delta=line.getBoundingClientRect().top-before
      if(Math.abs(delta)>.5)window.scrollBy({top:delta,behavior:'instant'})
    }
  }
  function back(){
    if(!active || blocked || sheet || covered())return false
    end(true)
    return true
  }
  function key(e:KeyboardEvent){
    if(e.key==='Escape' && !e.defaultPrevented && !e.isComposing && !e.repeat && !e.altKey &&
      !e.ctrlKey && !e.metaKey && !e.shiftKey && back())e.preventDefault()
  }
  function open(from:HTMLButtonElement){
    if(!from.isConnected || !available())return
    origin=from
    const top=scrollY,p=store.read()
    for(const [name,value] of Object.entries(material(p)))tools.style.setProperty(name,value)
    tools.style.setProperty('--swn-action-size',p.controls/100+'rem')
    const span=p.column===defaults.column?42:p.column
    active=true
    align(()=>{
      passages.style.setProperty('--swn-immersive-span',span===limits.column[1]?'none':span+'rem')
      passages.dataset.swnImmersive=''
      rail.dataset.swnQuiet=''
      status.hidden=!meters()
      book.hidden=!history.available()
      layer.slot.append(tools)
      update()
    })
    start={top,after:scrollY,width:innerWidth,height:innerHeight}
    releaseBack=host.onBack?.(back)
    document.addEventListener('keydown',key)
    exit.focus({preventScroll:true})
  }
  function end(restore=false){
    if(!active)return
    cue.reset()
    active=false
    closeStatus()
    document.removeEventListener('keydown',key)
    releaseBack?.()
    releaseBack=undefined
    const from=origin
    origin=undefined
    const original=restore && start && start.width===innerWidth && start.height===innerHeight &&
      Math.abs(start.after-scrollY)<1?start.top:undefined
    start=undefined
    function cleanup(){
      delete passages.dataset.swnImmersive
      passages.style.removeProperty('--swn-immersive-span')
      delete rail.dataset.swnQuiet
      tools.remove()
      update()
    }
    if(restore && original===undefined)align(cleanup)
    else cleanup()
    if(original!==undefined)window.scrollTo({top:original,behavior:'instant'})
    if(restore && from?.isConnected && from.getClientRects().length && !covered())from.focus({preventScroll:true})
  }
  return {available,open,end,
    get active(){return active},
    mask(value:boolean){blocked=value;tools.hidden=value;trip.schedule()},
    leave(){start=undefined;closeStatus();trip.leave()},
    refresh(page?:HTMLElement){
      trip.refresh(page)
      if(!active)return
      if(!page?.hasAttribute('data-swn-reading') || page.querySelector('.error'))return end()
      if(!sheet && !blocked && !covered()){
        status.hidden=!meters()
        book.hidden=!history.available()
      }
    },
    dispose(){trip.leave();end();stopCue();cue.bind(false,[status,book]);layer.dispose()}
  }
}
