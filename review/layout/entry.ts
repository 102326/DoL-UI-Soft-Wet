import {formats,paintPortrait} from './portrait'

// A local document owns the story, switching, overlay and drawing. Stone Free
// and Soft & Wet attach to it exactly as they attach to a host document.
const find=<T extends HTMLElement=HTMLElement>(selector:string)=>document.querySelector<T>(selector)!
const copy=(id:string)=>document.importNode(find<HTMLTemplateElement>('#'+id).content,true)
const rail=find('#ui-bar-body')
const caption=find('#story-caption')
const text=find('#passages')
const story=find('#story')
const shade=find('#ui-overlay')
const toggle=find<HTMLButtonElement>('#ui-bar-toggle')
const log=find('#log')
const phone=matchMedia('(max-width:760px)')
const format=find<HTMLButtonElement>('#portrait-format')
let art=0, dark=false, stop=0, moves=0
const places=[
  ['17:40','末班船离岸之前','退潮后，栈桥下的石阶又多露出两级。你站在旧码头，等最后一批旅客上船。','「起雾的时候，记得把北岬的灯提早点亮。」','去沿岸栈道','10 分钟'],
  ['17:50','风从栈道那头来','船笛渐渐听不见了。你沿着栈道向北走，远处岩壁上浮起一线橙红。','「上个月修好的雾钟，就在第三个弯道旁。」','登上北岬灯塔','15 分钟'],
  ['18:05','第一束灯光','你推开沉重的塔门。光束扫过海面，在远去的渡轮上停了一瞬，又转向山的另一侧。','「把今天的观测写在最后一页。晚安。」','沿原路回到旧码头','25 分钟']
] as const
function draw() {
  const portrait=find<HTMLButtonElement>('#portrait')
  portrait.setAttribute('aria-pressed',String(dark))
  void paintPortrait(portrait,art,dark)
}
format.onclick=()=>{
  art=(art+1)%formats.length
  format.textContent=formats[art]!.label
  draw()
}
const reference=find('#reference'), reading=find('#reading')
function mode(measured:boolean) {
  document.body.classList.toggle('reference',measured)
  reference.setAttribute('aria-pressed',String(measured))
  reading.setAttribute('aria-pressed',String(!measured))
}
reference.onclick=()=>mode(true)
reading.onclick=()=>mode(false)

function syncMask(){
  const drawer=phone.matches && !rail.hidden
  story.inert=drawer
  shade.hidden=!drawer
  shade.classList.toggle('open',drawer || !!text.querySelector('dialog[open]'))
  document.documentElement.classList.toggle('held',drawer)
}
function showRail(show:boolean) {
  if(!show && rail.contains(document.activeElement)) toggle.focus({preventScroll:true})
  rail.hidden=!show
  toggle.setAttribute('aria-expanded',String(show))
  toggle.setAttribute('aria-label',show?'收起角色':'查看角色')
  if(show && phone.matches)rail.scrollTop=0
  syncMask()
}
showRail(!phone.matches)
let pulled=false
toggle.onclick=e=>{if(!pulled || !e.detail)showRail(rail.hidden)}
phone.addEventListener('change',()=>showRail(!phone.matches))
shade.onclick=()=>showRail(false)
document.addEventListener('keydown',e=>{
  if(e.key!=='Escape'||e.isComposing||e.defaultPrevented||e.repeat||
     document.querySelector(':modal')||!phone.matches||rail.hidden)return
  e.preventDefault()
  showRail(false)
  toggle.focus({preventScroll:true})
})
// The sheet can also be pulled down by its header. Scroll gestures in the
// contents go to the native scroller and never issue a close request.
let grab:{id:number;y:number}|undefined
toggle.onpointerdown=e=>{
  if(!e.isPrimary)return
  pulled=false
  if(phone.matches && !rail.hidden && e.button===0) {
    grab={id:e.pointerId,y:e.clientY}
    toggle.setPointerCapture(e.pointerId)
  }
}
toggle.onpointerup=e=>{
  if(grab?.id!==e.pointerId)return
  if(e.clientY-grab.y>44) {
    pulled=true
    showRail(false)
  }
  grab=undefined
}
toggle.onlostpointercapture=()=>{grab=undefined}

function overlay(label:string,body:string) {
  const dialog=find<HTMLDialogElement>('#customOverlayContainer')
  if(dialog.open)return
  find('#overlay-title').textContent=label
  find('#customOverlay p').textContent=body
  find('#customOverlay').dataset.overlay=label==='日志'?'journal':'detail'
  find('.customOverlayClose').onclick=()=>dialog.close()
  dialog.onclose=syncMask
  dialog.showModal()
  syncMask()
  log.textContent='打开了'+label
}

function signal(stage:string) {document.dispatchEvent(new Event(stage))}
// The second stop reproduces the zone boundaries observed on Android.
// Build them before the chapter is attached. Keep the same neutral artwork,
// links and handlers so a trip tests both transitions without a page reload.
function splitChapter(root:DocumentFragment) {
  const passage=root.querySelector('.passage')!
  const header=document.createElement('div')
  const body=document.createElement('div')
  const footer=document.createElement('div')
  header.id='passage-header'
  body.id='passage-content'
  footer.id='passage-footer'
  header.append(...passage.querySelectorAll('.view,.byline'))
  footer.append(passage.querySelector('.small-links')!)
  body.append(...passage.childNodes)
  passage.append(header,body,footer)
}
function visit(next:number) {
  if(moves)signal(':passageinit')
  stop=next
  const [time,title,intro,message,option,length]=places[stop]!
  if(moves)signal(':passagestart')
  const chapter=copy('chapter')
  if(stop===1)splitChapter(chapter)
  if(moves)signal(':passagerender')
  text.replaceChildren(chapter,copy('overlay'))
  caption.replaceChildren(copy('caption'))
  if(moves)signal(':passagedisplay')
  find('time').textContent=time+'　/　海风转南'
  find('h1').textContent=title
  find('.intro').textContent=intro
  find('.message').textContent=message
  const primary=find('a[href="#next"]')
  const duration=document.createElement('small')
  duration.textContent=length
  primary.append(option,duration)
  find('.small-links').children[stop+1]!.setAttribute('aria-current','step')
  find('.route ol').children[stop]!.setAttribute('aria-current','step')
  // Allow the scroll target to move. Even the same source can produce
  // different amounts of caption content between launches.
  for(const note of ['已查验栈道信号旗','已点亮北岬灯塔'].slice(0,stop)) {
    const row=document.createElement('p')
    row.textContent=note
    find('.reports').append(row)
  }
  find('#portrait').onclick=()=>{dark=!dark;draw()}
  draw()
  const pack=find<HTMLButtonElement>('.pack button')
  const contents=find('#contents')
  pack.onclick=()=>{
    contents.hidden=!contents.hidden
    pack.setAttribute('aria-expanded',String(!contents.hidden))
  }
  const tide=()=>overlay('潮汐表','18:23 满潮。明天清晨，第一班渡轮在 06:20 离岸。')
  find('#extension').onclick=tide
  for (const action of caption.querySelectorAll<HTMLButtonElement>('#overlayButtons button')) {
    action.onclick=()=>{
      const label=action.textContent.trim()
      overlay(label,label==='日志'?time+'　'+title:label==='属性'?'小夏　·　体力 76　专注 58':'离线样例只检查入口、关闭与返回焦点。')
    }
  }
  text.querySelectorAll('a').forEach(link=>link.onclick=e=>{
    e.preventDefault()
    if(link.hash==='#tide')tide()
    else if(link.hash==='#long')overlay('信号站','今晚吹南风。值班员递给你一张新航线图。')
    else visit(link.hash==='#next'?(stop+1)%places.length:Number(link.hash.slice(5)))
  })
  log.textContent='第 '+(stop+1)+' 站'
  if(moves){
    signal(':passageend')
    find('h1').focus({preventScroll:true})
    window.scrollTo(0,0)
  }
  moves++
}
visit(0)
