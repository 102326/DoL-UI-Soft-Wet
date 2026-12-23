import {resizeOnFrame} from './resize'

// Direct headings only. Never open a folded group or click a title.
const source=[
  ':scope > :is(h1,h2,h3)',
  ':scope > .relation-display > span.gold:has(+ .relation-box-list)',
  ':scope > .characteristics-display > span.gold:has(+ :is(.characteristic-box-list,#player-body))',
  ':scope > span.gold:has(+ .description)',
  ':scope > .settingsGrid > .settingsHeader',
  ':scope > .foldout > .foldoutHeader',
  ':scope > #traitLists > .traitList > :first-child'
].join(',')
const excluded='[data-sf-owner],[data-sw-owner],[hidden],.hidden,[aria-hidden=true],[inert]'
type Target={node:HTMLElement;name:string}
function anchors(area:HTMLElement){
  const result:Target[]=[]
  for(const node of area.querySelectorAll<HTMLElement>(source)){
    if(node.closest(excluded) || node.querySelector('button,input,select,textarea,[contenteditable]') ||
      !node.getClientRects().length || getComputedStyle(node).visibility!=='visible')continue
    const name=node.textContent.trim().replace(/\s+/g,' ')
    if(!name || name.length>26 || result.some(g=>g.name===name))continue
    result.push({node,name})
    if(result.length===18)break
  }
  return result
}

export function sectionJumps(){
  let area:HTMLElement|undefined
  let targets:Target[]=[]
  const strip=document.createElement('nav')
  strip.dataset.swnJumps=''
  strip.setAttribute('aria-label','分组跳转')
  const row=document.createElement('div')
  const top=document.createElement('button')
  top.type='button'
  top.textContent='回顶'
  top.title='回到顶部'
  strip.append(row,top)
  const resize=resizeOnFrame(refresh)
  let frame=0
  function drop(){
    strip.remove()
    targets=[]
    row.replaceChildren()
  }
  function host(root:HTMLElement){
    const title=root.previousElementSibling
    if(title?.id==='customOverlayTitle')return title.querySelector<HTMLElement>(':scope > #overlayTabs.tab')
    return root.closest('dialog:modal')?root:null
  }
  function refresh(){
    if(!area?.isConnected || !area.clientHeight || area.closest(excluded))return
    const box=host(area)
    if(!box)return drop()
    const floating=box===area
    const h=strip.parentElement===box?strip.offsetHeight:0
    const available=area.clientHeight+(floating?0:h && h+4)
    if(available<224 || area.scrollHeight-(floating?h:0)-available<84){
      if(strip.isConnected || targets.length)drop()
      return
    }
    const next=anchors(area)
    if(targets.length!==next.length || next.some((g,i)=>g.node!==targets[i]?.node || g.name!==targets[i]?.name)){
      targets=next
      row.replaceChildren(...targets.map(({name})=>{
        const button=document.createElement('button')
        button.type='button'
        button.textContent=name
        button.setAttribute('aria-label','跳至'+name)
        return button
      }))
    }
    if(strip.parentElement!==box){
      if(floating)box.prepend(strip)
      else box.append(strip)
    }
  }
  function schedule(){
    if(area && !frame)frame=requestAnimationFrame(()=>{frame=0;refresh()})
  }
  function action(e:MouseEvent){
    const b=e.target instanceof Element?e.target.closest('button'):undefined
    if(!b || !area?.isConnected || strip.parentElement!==host(area) || !strip.contains(b) ||
      strip.closest(excluded) || !b.getClientRects().length || area.querySelector('[data-sf-owner],[data-sw-owner]') ||
      document.querySelector('#ui-overlay.open') || document.querySelector(':modal:not(:has([data-swn-jumps]))'))return
    let offset=0
    if(b!==top){
      const index=[...row.children].indexOf(b)
      const target=targets[index]
      const check=anchors(area)[index]
      if(!target || check?.node!==target.node || check.name!==target.name)return schedule()
      const rect=target.node.getBoundingClientRect(),box=area.getBoundingClientRect()
      offset=area.scrollTop+rect.top-box.top-(strip.parentElement===area?strip.offsetHeight:0)-8
    }
    area.scrollTo({top:Math.max(0,offset),behavior:matchMedia('(prefers-reduced-motion: reduce)').matches?'instant':'smooth'})
  }
  function bind(next?:HTMLElement){
    if(next===area)return
    area?.removeEventListener('load',schedule,true)
    resize.disconnect()
    if(frame)cancelAnimationFrame(frame)
    frame=0
    strip.removeEventListener('click',action)
    drop()
    area=next
    if(area){
      strip.addEventListener('click',action)
      area.addEventListener('load',schedule,true)
      resize.observe(area)
      schedule()
    }
  }
  return {bind,schedule}
}
