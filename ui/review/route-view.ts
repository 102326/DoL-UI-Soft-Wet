import {html,nothing,render} from 'lit'
import {createRef,ref} from 'lit/directives/ref.js'
import {repeat} from 'lit/directives/repeat.js'
import {segments,toggle,releaseRadios} from '../controls'
import type {PreferenceStore} from '../preferences'
import {material,materialFields} from '../material'

type Plan={point:string;mode:string;returning:boolean}
type Options={initial:Plan;panel:HTMLDialogElement;store:PreferenceStore;settings:(from:HTMLElement)=>void
  onClose:()=>void;onSave:(plan:Plan)=>void}
export function mountRoute(slot:HTMLElement,props:Options){
  const {panel,onClose,onSave,settings}=props
  const draft={...props.initial}
  const travel=[['步行','步行'],['骑行','骑行'],['乘船','乘船']] as const
  const locations=['白塔岬','旧船坞','观潮长堤','南湾渡口','松林湾','风铃岛','潮汐观测站','落日栈桥']
  for(const bay of ['北岸','灯塔','西港','海岬','渡口','盐田','白沙湾','潮间带','新堤','渔村','风帆岛','澄海']){
    for(const stop of ['旧时的港口气象观测站与信号塔','候船厅','观景台','栈道入口','海堤','北门','老街','小码头',
      '石阶','沙洲','海鸟观测点','钟楼','高地','石桥','集市','潮水监测站'])locations.push(bay+' · '+stop)
  }
  const choices=locations.map((label,i)=>({id:String(i),label}))
  const stop=props.store.subscribe(['controls','font',...materialFields],p=>{
    const style=props.panel.style
    for(const [key,value] of Object.entries(material(p)))style.setProperty(key,value)
    style.setProperty('--swn-action-size',15*p.controls/100+'px')
    style.setProperty('--swn-copy-size',16*p.font/100+'px')
  })
  const options=choices,id='destination',label='目的地'
  const wrap=createRef<HTMLElement>(),input=createRef<HTMLInputElement>(),list=createRef<HTMLElement>()
  let selected=draft.point,expanded=false,query='',index=0,composing=false,matches=choices
  let cleanup:(()=>void)|undefined
  function reveal(){
    const menu=list.value
    const item=menu?.querySelector<HTMLElement>('[data-active=true]')
    if(!menu || !item)return
    const slot=menu.getBoundingClientRect()
    const row=item.getBoundingClientRect()
    if(row.top<slot.top)menu.scrollTop+=row.top-slot.top-4
    else if(row.bottom>slot.bottom)menu.scrollTop+=row.bottom-slot.bottom+4
  }
  function dismiss(){
    if(!expanded)return
    expanded=false
    cleanup?.()
    cleanup=undefined
    query=''
    composing=false
    draw()
  }
  function show(){
    if(expanded)return
    index=Math.max(0,options.findIndex(o=>o.id===selected))
    expanded=true
    draw()
    observe()
  }
  function update(event:Event){
    show()
    query=(event.target as HTMLInputElement).value
    index=0
    draw()
    queueMicrotask(position)
  }
  function choose(id:string,event?:MouseEvent){
    if(!expanded || composing || (event && !list.value?.contains(event.currentTarget as Node)))return
    if(!matches.some(o=>o.id===id))return
    selected=id
    draft.point=id
    dismiss()
    input.value?.focus({preventScroll:true})
  }
  function key(event:KeyboardEvent){
    if(event.defaultPrevented)return
    if(event.isComposing || composing || event.keyCode===229){
      if(event.key==='Escape')event.preventDefault()
      event.stopPropagation()
      return
    }
    if(event.key==='Tab'){dismiss();return}
    if(event.ctrlKey || event.metaKey || event.altKey || event.shiftKey)return
    if(event.key==='Escape' && expanded){
      event.preventDefault()
      if(!event.repeat)dismiss()
    }else if(event.key==='Enter' && expanded){
      event.preventDefault()
      const active=matches[index]
      if(active)choose(active.id)
    }else if(event.key==='ArrowDown' || event.key==='ArrowUp'){
      event.preventDefault()
      if(!expanded){show();return}
      index=Math.max(0,Math.min(matches.length-1,index+(event.key==='ArrowUp'?-1:1)))
      draw()
      queueMicrotask(reveal)
    }
  }

  // Position inside the owning top-layer dialog, outside the form's scroll clip.
  // Never scroll the page to follow the active option.
  function position(){
    const menu=list.value, field=wrap.value
    if(!menu || !field || !expanded)return
    const rect=field.getBoundingClientRect()
    const dialog=panel.getBoundingClientRect()
    const vp=window.visualViewport
    const area=field.closest('[data-sw-scroll]')?.getBoundingClientRect() ?? dialog
    const top=Math.max(area.top,vp?.offsetTop??0)+6
    const bottom=Math.min(area.bottom,(vp?.offsetTop??0)+(vp?.height??innerHeight))-6
    const before=rect.top-top-5, after=bottom-rect.bottom-5
    if(rect.top>=bottom || rect.bottom<=top || Math.max(before,after)<48){dismiss();return}
    const up=after<160 && before>after
    const width=Math.min(dialog.width-16,Math.max(rect.width,280))
    menu.style.width=width+'px'
    const budget=Math.min(248,up?before:after)
    // Measure the few visible rows after wrapping. A fixed menu height clips
    // the last line of long names and may cover the action bar on a phone.
    const first=menu.firstElementChild as HTMLElement
    let height=2*(menu.clientTop+first.offsetTop)
    for(const row of menu.children){
      const next=height+row.getBoundingClientRect().height
      if(next>budget){
        if(row===first)height=budget
        break
      }
      height=next
    }
    Object.assign(menu.style,{
      maxHeight:Math.ceil(height)+'px',
      left:Math.max(8,Math.min(rect.left-dialog.left,dialog.width-width-8))+'px',
      top:up?'auto':(rect.bottom-dialog.top+5)+'px',
      bottom:up?(dialog.bottom-rect.top+5)+'px':'auto'
    })
    reveal()
  }
  function observe(){
    if(!wrap.value)return
  const events=new AbortController()
    const options={signal:events.signal,capture:true}
    const outside=(e:Event)=>{
      const path=e.composedPath()
      if(!path.includes(wrap.value!) && !path.includes(list.value!))dismiss()
    }
    // A second modal can be opened from the keyboard while the list is up.
    // Focus moves to the sibling, so it will never bubble through this panel.
    const root=panel.getRootNode()
    root.addEventListener('pointerdown',outside,options)
    root.addEventListener('focusin',outside,options)
    panel.addEventListener('scroll',e=>{if(e.target!==list.value)position()},options)
    window.addEventListener('resize',position,options)
    window.visualViewport?.addEventListener('resize',position,options)
    window.visualViewport?.addEventListener('scroll',position,options)
    const observer=new ResizeObserver(position)
    observer.observe(wrap.value)
    observer.observe(panel)
    cleanup=()=>{observer.disconnect();events.abort()}
    position()
  }
  function draw(){
    const savedLabel=options.find(o=>o.id===selected)?.label??''
    const term=query.trim()
    matches=options.filter(o=>o.label.includes(term))
    const active=matches[index]
    render(html`
    <section class="sw-surface sw-glass">
      <header>
        <h1 id="route-title">路线手记</h1>
        <button class="sw-action" @click=${(e:Event)=>settings(e.currentTarget as HTMLButtonElement)}>界面设置</button>
        <button class="sw-action" autofocus aria-label="关闭" @click=${onClose}>
          <svg aria-hidden="true" viewBox="0 0 24 24" width="20" height="20"><path d="m6 6 12 12M6 18 18 6" stroke="currentColor" stroke-width="1.65"></path></svg>
        </button>
      </header>
      <div class="itinerary" data-sw-scroll>
        <label for="destination">目的地</label>

    <div ${ref(wrap)} class="sw-choice">
      <input ${ref(input)} id=${id} role="combobox" aria-label=${label} aria-autocomplete="list" autocomplete="off" aria-expanded=${expanded} aria-controls=${expanded?id+'-list':nothing} aria-activedescendant=${expanded && active?id+'-row-'+index:nothing} .value=${expanded?query:savedLabel} placeholder=${expanded?'输入关键词搜索':label} @focus=${()=>{input.value?.select()}} @click=${show} @input=${update} @keydown=${key} @compositionstart=${()=>{composing=true}} @compositionend=${()=>{composing=false}}>
      ${expanded?html`<small role="status">${matches.length} 项 <span aria-hidden="true">↕</span></small>`:nothing}
      <button type="button" tabindex="-1" aria-label=${(expanded?'收起':'展开')+label} @mousedown=${(e:Event)=>e.preventDefault()} @click=${()=>{input.value?.focus({preventScroll:true});expanded?dismiss():show()}}>
        <svg aria-hidden="true" width="18" height="18" viewBox="0 0 20 20"><path d="m5 8 5 5 5-5" stroke="currentColor" stroke-width="1.6" fill="none"></path></svg>
      </button>

    </div>
        <span>出行方式</span>
        ${segments('travel','出行方式',travel,draft.mode,value=>{draft.mode=value;draw()})}
        ${toggle(undefined,'安排返程',draft.returning,value=>{draft.returning=value;draw()})}
        <p>旧码头 <span aria-hidden="true">${draft.returning?'⇄':'→'}</span> ${locations[Number(draft.point)]}</p>
      </div>
      <footer>
        <small>仅保留到刷新</small>
        <button class="sw-action" @click=${onClose}>取消</button>
        <button class="sw-action" @click=${()=>{onSave({...draft})}}>记下路线</button>
      </footer>
    </section>`,slot)
    render(html`
    ${expanded?html`<div ${ref(list)} id=${id+'-list'} role="listbox" aria-label=${label} class="sw-options" @mousedown=${(e:Event)=>e.preventDefault()}>
      ${repeat(matches,item=>item.id,(item,i)=>html`<div id=${id+'-row-'+i} role="option" aria-selected=${item.id===selected} data-active=${index===i} @click=${(event:MouseEvent)=>choose(item.id,event)}>
        ${term?html`<span>${item.label.slice(0,item.label.indexOf(term))}<mark>${term}</mark>${item.label.slice(item.label.indexOf(term)+term.length)}</span>`:html`<span>${item.label}</span>`}
        ${item.id===selected?html`<span aria-hidden="true">✓</span>`:nothing}
      </div>`)}
      ${!matches.length?html`<div role="status">没有匹配的${label}</div>`:nothing}
    </div>`:nothing}`,panel)
  }
  draw()
  return {unmount(){
    cleanup?.()
    stop()
    releaseRadios(slot)
    render(nothing,slot)
    render(nothing,panel)
  }}
}
