import {formats,paintPortrait} from './portrait'
import {coastalShop} from './shop'
import {dutyWardrobe} from './wardrobe'
import {lighthouseShift} from './round'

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
const query=new URLSearchParams(location.search)
const shop=query.has('shop')
const wardrobe=!shop && query.has('wardrobe')
const round=!shop && !wardrobe && query.has('round')
const sample=shop || wardrobe || round || query.has('rail')
const portraitArea=()=>find(sample?'#img':'#portrait')
const format=find<HTMLButtonElement>('#portrait-format')
let art=0, fabric=0, stop=0, moves=0
const places=[
  ['17:40','末班船离岸之前','退潮后，栈桥下的石阶又多露出两级。你站在旧码头，等最后一批旅客上船。','「起雾的时候，记得把北岬的灯提早点亮。」','去沿岸栈道','10 分钟'],
  ['17:50','风从栈道那头来','船笛渐渐听不见了。你沿着栈道向北走，远处岩壁上浮起一线橙红。','「上个月修好的雾钟，就在第三个弯道旁。」','登上北岬灯塔','15 分钟'],
  ['18:05','第一束灯光','你推开沉重的塔门。光束扫过海面，在远去的渡轮上停了一瞬，又转向山的另一侧。','「把今天的观测写在最后一页。晚安。」','沿原路回到旧码头','25 分钟']
] as const
function draw(hold?:Promise<void>) {
  const portrait=portraitArea()
  if(portrait instanceof HTMLButtonElement)portrait.setAttribute('aria-pressed',String(fabric!==0))
  void paintPortrait(portrait,art,fabric,hold)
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
  const drawer=!sample && phone.matches && !rail.hidden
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
if(sample){
  // This route supplies only a host document and an ordinary native toggle.
  // The real pair must discover the geometry and own the sheet interaction.
  document.body.classList.add('sample')
  find('#rail-example').setAttribute('href','?')
  find('#rail-example').textContent='返回连读'
  find('.work [role=group]').remove()
  find('.work span').textContent='候潮站　/　角色侧栏'
  const tray=document.createElement('div')
  tray.id='ui-bar-tray'
  toggle.before(tray)
  tray.append(toggle)
  toggle.replaceChildren()
  toggle.setAttribute('aria-label','切换侧栏')
  toggle.removeAttribute('aria-expanded')
  const bar=find('#ui-bar')
  bar.classList.toggle('stowed',phone.matches)
  toggle.onclick=()=>bar.classList.toggle('stowed')
}else{
  showRail(!phone.matches)
  let pulled=false
  toggle.onclick=e=>{if(!pulled || !e.detail)showRail(Boolean(rail.hidden))}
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
}

function populate(time:string){
  const portrait=copy('rail-scene')
  const stats=portrait.querySelector('#stats')!
  stats.querySelector('.hour')!.textContent=time
  const group=find('#storyCaptionDiv')
  group.prepend(stats)
  const clothes=find('#portrait')
  let root=portrait.querySelector('#img')!
  if(wardrobe && !moves){
    // In Wardrobe the source owns the outfit. The sidebar is a display.
    const image=document.createElement('div')
    image.id='img'
    image.setAttribute('role','img')
    image.setAttribute('aria-label','当前穿搭')
    root.replaceWith(image)
    root=image
  }
  root.append(...clothes.children)
  root.children[1]!.classList.add('mainCanvas')
  find('#storyCaptionContent').prepend(find('.stats'))
  find('.identity').remove()
  group.before(portrait)
  const ctx=find<HTMLCanvasElement>('#canvasSkybox canvas').getContext('2d')!
  const sky=ctx.createLinearGradient(0,0,0,192)
  sky.addColorStop(0,'#202b39')
  sky.addColorStop(.74,'#c38762')
  sky.addColorStop(.75,'#415563')
  sky.addColorStop(1,'#293542')
  ctx.fillStyle=sky
  ctx.fillRect(0,0,64,192)
  ctx.fillStyle='#ffe1ad'
  ctx.beginPath()
  ctx.arc(34,110+stop*12,11,0,Math.PI*2)
  ctx.fill()
}

// The station supplies original content and owns its actions. Journal's
// marker has a Loader observation. The other keys and modal layout are
// neutral candidates for comparison, not captured game markup.
const records=new Map<string,[string,string]>([
  ['属性',['characteristics','duty-profile']],
  ['社交',['social','duty-social']],
  ['日志',['journal','duty-journal']],
  ['成就',['feats','duty-feats']]
])
function stationContent(content:HTMLElement,label:string,body:string){
  const record=records.get(label)
  if(!record){
    const note=document.createElement('p')
    note.textContent=body
    content.replaceChildren(note)
    return 'detail'
  }
  const [kind,template]=record
  content.replaceChildren(copy(template))
  if(kind==='journal')content.querySelector('p')!.textContent=body
  if(kind==='social'){
    const search=content.querySelector('input')!
    const rows=[...content.querySelectorAll('details')]
    function filter(){
      let count=0
      for(const row of rows){
        row.hidden=!row.querySelector('summary')!.textContent.includes(search.value.trim())
        if(!row.hidden)count++
      }
      for(const heading of content.querySelectorAll('h3')){
        let next=heading.nextElementSibling
        while(next?.matches('details[hidden]'))next=next.nextElementSibling
        heading.hidden=!next?.matches('details')
      }
      content.querySelector('p')!.textContent=count?count+' 位联系人':'没有匹配的联系人'
    }
    search.oninput=e=>{if(!(e instanceof InputEvent && e.isComposing))filter()}
    search.addEventListener('compositionend',filter)
    filter()
  }
  return kind
}

function overlay(label:string,body:string) {
  const dialog=find<HTMLDialogElement>('#customOverlayContainer')
  if(dialog.open)return
  find('#overlay-title').textContent=label
  const content=find('#customOverlay > section')
  find('#customOverlay').dataset.overlay=stationContent(content,label,body)
  content.scrollTop=0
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
  if(moves)syncMask()
  caption.replaceChildren(copy('caption'))
  if(sample)populate(time)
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
  const portrait=portraitArea()
  if(portrait instanceof HTMLButtonElement)portrait.onclick=()=>{fabric=fabric===0?1:0;draw()}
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
    if(sample && stop>0 && action.textContent.trim()==='成就')action.disabled=false
    action.onclick=()=>{
      const label=action.textContent.trim()
      overlay(label,label==='日志'?time+'　'+title:'离线样例只检查入口、关闭与返回焦点。')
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
if(shop || wardrobe || round){
  const heading=find('.work span'),link=find(shop?'#shop-example':wardrobe?'#wardrobe-example':'#round-example')
  const previous=heading.textContent
  heading.textContent='候潮站　/　'+link.textContent
  link.hidden=true
  function leave(){
    document.body.classList.remove('tailor')
    heading.textContent=previous
    link.hidden=false
    visit(1)
  }
  if(shop){
    document.body.classList.add('tailor')
    coastalShop(find('.passage'),log,leave)
  }else if(round){
    lighthouseShift(find('.passage'),log,leave)
  }else{
    dutyWardrobe(find('.passage'),log,(next,hold)=>{fabric=next;draw(hold)},leave)
  }
}
