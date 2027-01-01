import {passageBody} from './reading'
import {resizeOnFrame} from './resize'
import {additionalChoice,choiceText,clean,listField,type RoundField} from './round-controls'
import {makeRoundFind} from './round-find'

// The planner reads the native controls on this turn. An unfamiliar group
// or an embedded widget stays fully open, including during focus editing.
const parts:Readonly<Record<string,string>>={
  leftaction:'左手',rightaction:'右手',feetaction:'双脚',mouthaction:'口部',
  vaginaaction:'前部',anusaction:'后部',penisaction:'前部'
}
const other='[data-sw-owner],[data-sf-owner],[contenteditable],[role],[onclick],[tabindex]:not(input,select),:not(span,br,label,input,div#askDifficulty,select,option)'
const blocked='[hidden],.hidden,[inert],[aria-hidden=true],[aria-disabled=true],[data-sw-owner],[data-sf-owner]'
// A temporary cover may mark the entire passage inert. Keep the original
// round and its comparison while all activation remains blocked.
function blockedHere(n:HTMLElement){
  const ancestor=n.closest(blocked)
  const page=n.closest('.passage')
  return ancestor && ancestor!==page && !ancestor.contains(page)
}
type Group={node:HTMLElement;title:string;key:string;label:string;fields:RoundField[];picked?:RoundField}
function group(node:HTMLElement):Group|undefined{
  const id=node.id
  if(!Object.hasOwn(parts,id) || blockedHere(node))return
  const field=listField(node)
  if(field){
    const label=choiceText(field)
    if(!label || label.length>180)return
    return {node,title:parts[id]!,key:JSON.stringify([field.value,label]),label,fields:[field],picked:field}
  }
  if(!node.matches('div:is(.radioControl,.columnRadioControl):not([onclick],[tabindex],[role])') ||
    node.querySelector(other))return
  const head=node.querySelector(':scope > span:first-child')
  const fields=[...node.querySelectorAll<HTMLInputElement>(':scope > label > input.macro-radiobutton[type=radio]')]
  if(!head || head.childElementCount || !head.textContent.trim() || !fields.length || node.querySelectorAll('label').length!==fields.length || node.querySelectorAll('input').length!==fields.length ||
     node.querySelector(':scope > :not(span,br,label)'))return
  const name='radiobutton-'+id
  const ids=new Set<string>()
  for(const input of fields){
    const label=input.closest('label')
    if(input.name!==name || !input.id.startsWith(name+'-') ||
      !/^\d+$/.test(input.id.slice(name.length+1)) || ids.has(input.id) || !label || label.control!==input ||
      label.querySelectorAll('input').length!==1)return
    ids.add(input.id)
  }
  const nested=[...node.querySelectorAll<HTMLSelectElement>('select')]
  if(nested.length>1 || nested.some(el=>!additionalChoice(node,id,el)))return
  const chosen=fields.filter(el=>el.checked)
  if(chosen.length>1)return
  const picked=chosen[0]
  const label=picked?choiceText(picked):'未选择'
  if(!label || label.length>180)return
  const heading=clean(head.textContent).split(/[（(：:]/)[0]?.trim()
  // The full native sentence stays beside the choices. The compact strip
  // needs a body part, not six clipped versions of “你的…是自由的”。
  const title=heading && heading.length<=4?heading:parts[id]!
  const key=JSON.stringify([picked?.id,label,...nested.map(el=>el.value)])
  return {node,title,key,label,fields:[...fields,...nested],picked}
}

// Never infer a turn from a self-link alone. The game can expose several
// in the same passage, including demonstration and third-party tools.
export function nativeTurn(page:HTMLElement,next:HTMLAnchorElement){
  const name=page.dataset.passage
  if(!name || name!==next.dataset.passage || !page.matches('.passage:not(.passage-out)') ||
    !next.matches('#next > a.link-internal.macro-link[role=link][data-passage]:only-child') ||
    next.childElementCount || !next.isConnected || page.querySelector('.error'))return false
  const body=passageBody(page)
  if(!body || !body.contains(next))return false
  const game=Reflect.get(window,'SugarCube')
  if(!game)return name==='Possessed Fight' && page.id==='passage-possessed-fight'
  return game.State?.passage===name && game.State.variables?.combat===1 &&
    next.matches('span#next > a') && next.parentElement?.parentElement===body &&
    body.querySelectorAll('#listContainer').length===1 &&
    game.Story?.get?.(name)?.domId===page.id
}
function collect(page:HTMLElement,next:HTMLAnchorElement){
  if(!nativeTurn(page,next))return
  const body=passageBody(page)!
  const sets=body.querySelectorAll<HTMLElement>('div#listContainer')
  const set=sets[0]
  if(!set || sets.length!==1 || blockedHere(set) || !page.contains(set) ||
    set.contains(next) || set.querySelector('#next'))return
  const groups:Group[]=[]
  const seen=new Set<string>()
  for(const node of set.children){
    if(!(node instanceof HTMLElement))continue
    const item=group(node)
    if(!item)continue
    if(seen.has(node.id))return
    seen.add(node.id)
    groups.push(item)
  }
  if(groups.length<2 || !seen.has('leftaction'))return
  return {set,groups,next}
}
type Round=NonNullable<ReturnType<typeof collect>>

function matches(a:Round,b?:Round){
  return b && a.set===b.set && a.next===b.next && a.groups.length===b.groups.length &&
    a.groups.every((r,i)=>{
      const s=b.groups[i]!
      return r.node===s.node && r.key===s.key && r.picked===s.picked &&
        r.fields.length===s.fields.length && r.fields.every((el,n)=>el===s.fields[n])
    })
}

function button(title:string){
  const el=document.createElement('button')
  el.type='button'
  el.textContent=title
  return el
}
function toolLabel(el:HTMLButtonElement,title:string,short:string){
  if(el.getAttribute('aria-label')===title)return
  el.setAttribute('aria-label',title)
  const full=document.createElement('span'),brief=document.createElement('span')
  full.textContent=title
  brief.textContent=short
  el.replaceChildren(full,brief)
}
export function roundText(el:Element,value:string){
  // Updating the existing label keeps both node identity and layout
  // ownership intact. Replacing text children also invalidates :has().
  if(el.textContent===value)return
  const node=el.firstChild
  if(node instanceof Text && node===el.lastChild)node.data=value
  else el.textContent=value
}
function attr(el:Element,name:string,value:string){
  if(el.getAttribute(name)!==value)el.setAttribute(name,value)
}
function divider(label:HTMLElement){
  const tail=label.lastChild
  return tail instanceof Text && /^\s*\|\s*$/.test(tail.data) &&
    [...label.childNodes].every(n=>n===tail || (n instanceof Text?!n.data.trim():
      n instanceof Element && n.matches('input,span,#askDifficulty,select.macro-listbox')))
}
function allowed(el:HTMLElement){
  return !!el.getClientRects().length && !el.closest(blocked) && !el.matches(':disabled') &&
    getComputedStyle(el).visibility==='visible' && getComputedStyle(el).pointerEvents!=='none'
}

export function roundPlan(page:HTMLElement,verify:()=>HTMLAnchorElement|undefined,
  reset:()=>void,refresh:()=>void,submitted:WeakSet<HTMLAnchorElement>){
  const jump=button('')
  jump.dataset.swnRoundJump=''
  const title=document.createElement('strong'),status=document.createElement('span'),action=document.createElement('span')
  title.textContent='本轮安排'
  action.textContent='编辑动作'
  jump.append(title,status,action)
  const panel=document.createElement('section')
  panel.dataset.swnRoundPlan=''
  panel.setAttribute('aria-label','本轮安排')
  const strip=document.createElement('div')
  strip.setAttribute('role','group')
  strip.setAttribute('aria-label','各部位当前安排')
  const tools=document.createElement('header')
  const edit=button('聚焦编辑')
  const raw=button('原始布局')
  const send=button('提交本轮')
  toolLabel(raw,'原始布局','原版')
  toolLabel(send,'提交本轮','提交')
  const find=makeRoundFind()
  const search=button('查找')
  tools.append(edit,raw)
  if(find){
    tools.append(search)
    find.read=()=>valid()?active?.groups:undefined
    find.closeFind=()=>{
      if(!find.isConnected)return
      find.remove()
      search.focus({preventScroll:true})
      find.restore()
    }
    search.onclick=()=>{
      if(!valid() || !allowed(search))return refresh()
      find.open(panel)
    }
  }
  tools.append(send)
  panel.append(strip,tools)
  let active:Round|undefined
  let focus=false,part='leftaction'
  const baseline=new Map<string,string>()
  const buttons=new Map<string,HTMLButtonElement>()
  function reconcile(view?:Round){
    // A redraw may clone a hidden group or insert a third-party control.
    // Revalidate every node but only withdraw marks that lost their owner.
    const groups=new Set<Element>(),dividers=new Set<Element>()
    for(const g of view?.groups??[]){
      groups.add(g.node)
      for(const field of g.fields){
        if(field instanceof HTMLInputElement && field.parentElement && divider(field.parentElement))
          dividers.add(field.parentElement)
      }
    }
    for(const el of page.querySelectorAll('[data-swn-actions]'))if(!groups.has(el))el.removeAttribute('data-swn-actions')
    for(const el of page.querySelectorAll('[data-swn-radio-divider]'))if(!dividers.has(el))el.removeAttribute('data-swn-radio-divider')
    for(const el of dividers)el.toggleAttribute('data-swn-radio-divider',true)
    for(const el of page.querySelectorAll('[data-swn-turns]'))if(el!==view?.set)el.removeAttribute('data-swn-turns')
    for(const el of page.querySelectorAll('[data-swn-round-plan]'))if(el!==panel)el.remove()
    for(const el of page.querySelectorAll('[data-swn-round-jump]'))if(el!==jump)el.remove()
    // A replacement list may have copied the highlighted label.
    for(const el of page.querySelectorAll('[data-swn-round-hit]'))el.removeAttribute('data-swn-round-hit')
    if(!active)return
    if(active.set!==view?.set)delete active.set.dataset.swnTurns
    for(const g of active.groups)if(!groups.has(g.node))delete g.node.dataset.swnActions
  }
  function clear(){
    find?.remove()
    reconcile()
    active=undefined
    size.disconnect()
    baseline.clear()
    buttons.clear()
    strip.replaceChildren()
    panel.remove()
    jump.remove()
  }
  function valid(){
    if(!active || !panel.isConnected || !allowed(panel) ||
      document.querySelector(':modal,#ui-overlay.open,#customOverlayContainer:not(.hidden):not(dialog)'))return false
    return verify()===active.next && matches(active,collect(page,active.next))
  }
  function reveal(g:Group){
    const choice=g.picked && !g.picked.matches(':disabled')?g.picked:g.fields.find(allowed)
    if(!choice || !allowed(choice))return
    choice.focus({preventScroll:true})
    const label=choice.closest('label')??choice
    const rect=label.getBoundingClientRect()
    const area=panel.getBoundingClientRect()
    // A folded rail or the shortcut dock can lift the fixed game footer.
    const footer=active?.next.parentElement
    const bottom=footer && getComputedStyle(footer).position==='fixed'?
      footer.getBoundingClientRect().top-8:innerHeight-75
    if(rect.top<area.bottom || rect.bottom>bottom || area.top<0 || area.bottom>innerHeight){
      window.scrollBy({top:rect.top-area.height-14,behavior:'instant'})
    }
  }
  function display(){
    if(!active)return
    active.set.toggleAttribute('data-swn-turns',true)
    if(!active.groups.some(g=>g.node.id===part))part=active.groups[0]!.node.id
    for(const g of active.groups){
      const id=g.node.id
      const here=id===part
      attr(g.node,'data-swn-actions',!focus || here?'shown':'closed')
      let item=buttons.get(id)
      if(!item){
        item=button('')
        item.dataset.part=id
        item.append(document.createElement('strong'),document.createElement('span'),document.createElement('small'))
        buttons.set(id,item)
      }
      const changed=g.key!==baseline.get(id)
      const warning=g.node.querySelector(':scope > span.red:nth-child(2)')?.textContent.trim()
      roundText(item.children[0]!,g.title+(warning?' · 有提醒':''))
      roundText(item.children[1]!,g.label)
      roundText(item.children[2]!,changed?'本次更改 · 待执行':'沿用原选择')
      item.toggleAttribute('data-changed',changed)
      attr(item,'aria-expanded',String(!focus||here))
      attr(item,'aria-current',String(here))
      attr(item,'title',[g.title,g.label,warning].filter(Boolean).join(' · '))
    }
    toolLabel(edit,focus?'全部展开':'聚焦编辑',focus?'展开':'聚焦')
    attr(edit,'aria-pressed',String(focus))
    const ordered=active.groups.map(g=>buttons.get(g.node.id)!)
    if(strip.children.length!==ordered.length || ordered.some((el,i)=>strip.children[i]!==el))strip.replaceChildren(...ordered)
    const count=ordered.filter(el=>el.hasAttribute('data-changed')).length
    roundText(status,count?count+' 项待执行':ordered.length+' 个部位')
    const body=passageBody(page)
    if(body && jump.parentElement!==body)body.prepend(jump)
    if(panel.nextElementSibling!==active.set){
      active.set.before(panel)
      size.observe(panel)
    }
    const disabled=submitted.has(active.next) || !!blockedHere(active.next) || !active.next.getClientRects().length
    if(send.disabled!==disabled)send.disabled=disabled
    center()
  }
  function center(){
    const selected=buttons.get(part)
    if(selected && strip.scrollWidth>strip.clientWidth){
      const r=selected.getBoundingClientRect(),box=strip.getBoundingClientRect()
      if(r.left<box.left || r.right>box.right)strip.scrollLeft+=r.left-box.left-(box.width-r.width)/2
    }
  }
  const size=resizeOnFrame(()=>{
    if(!active || !panel.isConnected)return
    center()
    const field=document.activeElement
    const here=active.groups.find(g=>g.picked===field)
    if(here && allowed(panel))reveal(here)
  })
  function sync(next?:HTMLAnchorElement){
    const view=next && collect(page,next)
    if(!view){
      if(active)clear()
      return
    }
    if(view.next!==active?.next)clear()
    if(find?.isConnected && active && !matches(active,view))find.remove()
    reconcile(view)
    for(const g of view.groups)if(!baseline.has(g.node.id))baseline.set(g.node.id,g.key)
    active=view
    display()
    if(find?.isConnected)find.refresh()
  }
  jump.onclick=()=>{
    // In particular, the first tutorial has a full screen of guidance.
    // Leave the text in place and scroll only on an explicit request.
    if(!valid() || !allowed(jump))return refresh()
    panel.scrollIntoView({block:'start',behavior:'instant'})
    buttons.get(part)?.focus({preventScroll:true})
    center()
  }
  strip.onclick=e=>{
    const key=e.target instanceof Element?e.target.closest<HTMLElement>('button')?.dataset.part:undefined
    const target=active?.groups.find(g=>g.node.id===key)
    if(!target || !valid())return refresh()
    part=target.node.id
    display()
    refresh()
    reveal(target)
  }
  edit.onclick=()=>{
    if(!valid())return refresh()
    focus=!focus
    display()
    refresh()
  }
  raw.onclick=reset
  send.onclick=()=>{
    if(!active || submitted.has(active.next) || !valid() || !allowed(active.next) || !allowed(send))return refresh()
    const target=active.next
    submitted.add(target)
    send.disabled=true
    target.click()
  }
  function change(el:Element){
    const chosen=active?.groups.find(g=>g.node.contains(el))
    if(chosen)part=chosen.node.id
  }
  return {sync,change,clear,dispose(){
    clear()
    jump.onclick=strip.onclick=edit.onclick=raw.onclick=search.onclick=send.onclick=null
    if(find)find.read=find.closeFind=undefined
  }}
}
