import {html,nothing,render} from 'lit'
import {createRef,ref} from 'lit/directives/ref.js'
import {repeat} from 'lit/directives/repeat.js'
import {styleMap} from 'lit/directives/style-map.js'
import {classMap} from 'lit/directives/class-map.js'
import {revealWardrobeSearch} from './keyboard-band'
import {categoryName,choosePieces,colorName,partName,swatch,type Filter,type Piece} from './wardrobe-index'
import type {Shelf} from './wardrobe-shelf'


type Actions={tint:()=>void;activate:(id:number)=>void;original:()=>void}
export function mountShelf(pane:HTMLElement,view:Shelf,{activate,tint,original}:Actions){
  const defaults=():Filter=>({search:'',all:false,color:'',category:'',order:'recent',reverse:false})
  const filter=defaults()
  const search=createRef<HTMLInputElement>(),rack=createRef<HTMLElement>()
  let page=0,filtersOpen=false,pin:Piece|undefined,compare:Piece|undefined
  const pageSize=matchMedia('(min-width:960px) and (min-height:700px)').matches?18:12
  let byId=new Map(view.items.map(i=>[i.id,i]))
  function options(){
    return {
      colors:[...new Set(view.items.map(i=>i.color).filter(Boolean))],
      kinds:[...new Set(view.items.flatMap(i=>i.types))]
    }
  }
  function refine(){
    page=0
    home()
    draw()
  }
  function textInput(e:InputEvent){
    if(e.isComposing)return
    filter.search=(e.target as HTMLInputElement).value
    refine()
  }
  const metrics={warmth:'保暖',reveal:'暴露度',integrity:'耐久',color:'颜色',set:'套装'} as const
  type Metric=keyof typeof metrics
  function show(i:Piece,key:Metric){
    const n=i[key]
    if(n===undefined || n==='')return '未知'
    return typeof n==='boolean'?(n?'套装':'单件'):typeof n==='string'?colorName(n):n
  }
  function delta(a:Piece,b:Piece,key:Metric){
    const x=a[key],y=b[key]
    if(typeof x!=='number'||typeof y!=='number'||x===y)return ''
    return ' ('+(y>x?'+':'')+Number((y-x).toFixed(2))+')'
  }
  function mark(item?:Piece){
    pin=item
    compare=undefined
  }
  function home(){
    if(rack.value)rack.value.scrollTop=0
  }
  function reset(){
    Object.assign(filter,defaults())
    refine()
  }
  function compareTo(item:Piece){
    if(!pin)mark(item)
    else if(pin.id===item.id)mark()
    else compare=item
  }
  function compareLabel(item:Piece){
    return !pin?'固定 A':pin.id===item.id?'取消固定 A':'对比 B'
  }
  function primary(item:Piece){
    return item.primaryId===undefined?undefined:byId.get(item.primaryId)
  }
  function action(item:Piece){
    if(item.slot!==view.slot)return view.parts.has(item.slot)?'转到部位':'查看原生'
    if(view.available.has(item.id))return '穿上'
    const main=primary(item)
    if(!main || !view.parts.has(main.slot))return '查看原生'
    return main.slot==='under_upper'||main.slot==='upper'?'前往上装':'前往主件'
  }
  function choose(item:Piece){
    const here=item.slot===view.slot
    if(here && view.available.has(item.id))return activate(item.id)
    const target=here?primary(item):item
    if(!target || !view.parts.has(target.slot))return original()
    // This is a navigation hint, never a queued wear action.
    const hint={slot:target.slot,id:target.id,paired:here}
    jump=hint
    activate(item.id)
    queueMicrotask(()=>{if(jump===hint)jump=undefined})
  }

  // Scoped to this mounted wardrobe. Keep scalar hints only. Weak inventory
  // IDs disambiguate identical names and disappear when an item is replaced.
  type Spot={filter:Filter;id?:number;offset:number}
  const spots=new Map<string,Spot>()
  let jump:{slot:string;id:number;paired:boolean}|undefined
  function changePart(scroll:HTMLElement,old:string,slot:string,turn:number){
    const {fromTop}=view
    const {colors,kinds}=options()
    if(!filter.all){
      const top=fromTop?0:scroll.getBoundingClientRect().top
      const first=fromTop?scroll.querySelector<HTMLElement>('[data-piece]'):
        [...scroll.querySelectorAll<HTMLElement>('[data-piece]')].find(n=>n.getBoundingClientRect().bottom>top)
      spots.set(old,{filter:{...filter},id:first?Number(first.dataset.piece):undefined,
        offset:first && !fromTop?first.getBoundingClientRect().top-top:0})
    }
    const destination=jump?.slot===slot?jump:undefined
    jump=undefined
    const saved=spots.get(slot)
    const next=destination?.paired?defaults():destination?{...filter,all:false}:{...(saved?.filter??defaults())}
    if(next.color && !colors.includes(next.color))next.color=''
    if(next.category && !kinds.includes(next.category))next.category=''
    Object.assign(filter,next)
    const id=destination?.id??saved?.id
    const index=choosePieces(view,filter,view.recent).findIndex(i=>i.id===id)
    page=index<0?0:Math.floor(index/pageSize)
    if(!fromTop)home()
    if(index<0 || (!destination && index%pageSize===0 && saved?.offset===0))return
    queueMicrotask(()=>{
      if(turn!==revision || !scroll.isConnected || scroll.scrollTop)return
      const target=scroll.querySelector<HTMLElement>('[data-piece="'+id+'"]')
      if(!target)return
      if(destination?.paired)target.querySelector<HTMLButtonElement>('.swn-wear')?.focus({preventScroll:true})
      const offset=destination?0:Math.max(1-target.offsetHeight,saved!.offset)
      scroll.scrollTop=target.getBoundingClientRect().top-scroll.getBoundingClientRect().top-offset
    })
  }

  // Use the actual visible row (or its neighbour) as the anchor. The game
  // may change both the selected item and the number of new rows above it.
  let revision=0
  function anchor(next:Shelf,old:Shelf){
    const scroll=rack.value
    const turn=++revision
    if(!scroll)return
    if(next.slot!==old.slot)return changePart(scroll,old.slot,next.slot,turn)
    const box=scroll.getBoundingClientRect()
    const list=[...scroll.querySelectorAll<HTMLElement>('[data-piece]')]
    const focused=document.activeElement
    const focus=list.find(n=>n.contains(focused))
    const active=focus ?? list.find(n=>n.getBoundingClientRect().bottom>box.top)
    if(!active)return
    const at=list.indexOf(active)
    const points=[active,list[at+1],list[at-1]].filter((n):n is HTMLElement=>!!n)
      .map(node=>({node,top:node.getBoundingClientRect().top}))
    // Restore immediately after Lit patches this list. A second native
    // mutation may arrive before a queued focus restoration can run.
    return ()=>{
      if(turn!==revision || !scroll.isConnected || (document.activeElement!==focused && document.activeElement!==document.body))return
      const kept=points.find(n=>n.node.isConnected)
      if(kept)scroll.scrollTop+=kept.node.getBoundingClientRect().top-kept.top
      if(focus && document.activeElement===document.body){
        const target=kept?.node ?? scroll.querySelector<HTMLElement>('[data-piece]')
        ;(target?.querySelector<HTMLButtonElement>('button:enabled') ?? scroll).focus({preventScroll:true})
      }
    }
  }
  function draw(){
    const caption=partName(view.slot)
    const filtered=!!filter.color || !!filter.category || filter.order!=='recent'
    const total=view.items.filter(item=>item.slot===view.slot).length
    const {colors,kinds}=options()
    const matching=choosePieces(view,filter,view.recent)
    const last=Math.max(0,Math.ceil(matching.length/pageSize)-1)
    page=Math.min(page,last)
    const visible=matching.slice(page*pageSize,(page+1)*pageSize)
    const {pin,compare}=selection()
    render(html`
    <div class="swn-shelf-head">
      <strong>${caption}</strong>
      <span class="${classMap({warning:!!view.capacity && total*10>=view.capacity*9})}">${total}${view.capacity?' / '+view.capacity:' 件'}
        ${view.capacity && total*10>=view.capacity*9?html`<b aria-label="容量将满"> !</b>`:nothing}
      </span>
    </div>
    <div class="swn-worn">
      <div class="swn-worn-text">
        <span>已穿戴</span>
        <strong>${view.worn?.title || '无'}</strong>
        ${view.worn?.color?html`<small>${colorName(view.worn.color)}</small>`:nothing}
      </div>
      ${view.worn?html`<button type="button" aria-label="固定 A" title="固定 A" @click=${()=>{mark(view.worn);draw()}}>
        <span>固定 A</span>
        <svg viewBox="0 0 24 24" aria-hidden="true"><path d="m15 3 6 6-3 1-4 5v4l-9-9h4l5-4zM4 20l6-6"></path></svg>
      </button>`:nothing}
      ${view.takeOff?html`<button type="button" ?disabled=${view.pending} @click=${()=>{activate(0)}}>脱掉</button>`:nothing}
    </div>
    ${pin?html`<div class="swn-ref">
      <header><b>A　${pin.title}</b><button type="button" @click=${()=>{mark();draw()}}>清除对比</button></header>
      ${compare?html`<table>
        <thead><tr><th>属性</th><th>A　${pin.title}</th><th>B　${compare.title}</th></tr></thead>
        <tbody>
          ${(Object.keys(metrics) as (keyof typeof metrics)[]).map(key=>{
            const name=metrics[key]
            return html`<tr>
            <th>${name}</th>
            <td>${show(pin,key)}</td>
            <td class="${classMap({changed:show(pin,key)!==show(compare,key)})}">${show(compare,key)}${delta(pin,compare,key)}</td>
          </tr>`})}
        </tbody>
      </table>`:html`<small>点另一件右侧的对比图标，查看两件衣物的差异。</small>`}
    </div>`:nothing}
    <div class="swn-find">
      <input type="search" ${ref(search)} .value=${filter.search} @input=${textInput} @compositionend=${textInput} maxlength="100" aria-label="搜索衣物" placeholder=${filter.all?'搜索所有部位':'搜索'+caption}>
      <button type="button" aria-pressed=${filter.all} @click=${()=>{filter.all=!filter.all;refine()}}>全部部位</button>
      <button type="button" aria-expanded=${filtersOpen} class="swn-refine ${classMap({filtered})}" @click=${()=>{filtersOpen=!filtersOpen;draw()}}>
      筛选与排序
        <span aria-hidden="true"></span>
      </button>
    </div>
    ${filtersOpen?html`<div class="swn-order">
      <select @change=${(e:Event)=>{filter.color=(e.target as HTMLSelectElement).value as typeof filter.color;refine()}} aria-label="衣物颜色">
        <option value="" .selected=${filter.color===""}>颜色</option>
        ${colors.map((c)=>html`<option value=${c} .selected=${filter.color===c}>${colorName(c)}</option>`)}
      </select>
      <select @change=${(e:Event)=>{filter.category=(e.target as HTMLSelectElement).value as typeof filter.category;refine()}} aria-label="衣物类别">
        <option value="" .selected=${filter.category===""}>类别</option>
        ${kinds.map((t)=>html`<option value=${t} .selected=${filter.category===t}>${categoryName(t)}</option>`)}
      </select>
      <select @change=${(e:Event)=>{filter.order=(e.target as HTMLSelectElement).value as typeof filter.order;refine()}} aria-label="衣物排序">
        <option value="recent" .selected=${filter.order==="recent"}>最近脱下</option>
        <option value="native" .selected=${filter.order==="native"}>原顺序</option>
        ${(Object.keys(metrics) as (keyof typeof metrics)[]).map(key=>{
          const name=metrics[key]
          return html`<option value=${key} .selected=${filter.order===key}>${name}</option>`})}
      </select>
      <button type="button" ?disabled=${filter.order==='recent'||filter.order==='native'} @click=${()=>{filter.reverse=!filter.reverse;refine()}}>${filter.reverse?'降序':'升序'}</button>
      <button type="button" class="swn-weak" aria-label="清除衣物筛选" @click=${reset}>清除</button>
    </div>`:nothing}
    ${view.notice?html`<p role="status">${view.notice}</p>`:nothing}
    <section class="swn-rack" aria-label="衣物清单" ${ref(rack)} tabindex="-1" aria-busy=${view.pending}>
      ${repeat(visible,item=>item.id,(item)=>html`<article data-piece=${item.id}>
        <span class="swn-art" aria-hidden="true">
          ${view.icons.has(item.id)?html`<img src=${view.icons.get(item.id)!.src} class=${view.icons.get(item.id)!.tone} width="30" height="30" alt="" draggable="false">`:html`<svg viewBox="0 0 24 24"><path d="M10 6a2 2 0 1 1 2 2v2l9 6v2H3v-2l9-6"></path></svg>`}
          <i style=${styleMap({backgroundColor:swatch(item.color)})}></i>
        </span>
        <div class="swn-card-text">
          <div class="swn-name">
            ${filter.all?html`<small>${partName(item.slot)}</small>`:nothing}
            <strong>${item.title}</strong>
            ${primary(item)?html`<small>套装部件 · ${primary(item)?.title}</small>`:nothing}
            ${item.color?html`<small>${colorName(item.color)}</small>`:nothing}
            ${view.recent.has(item.id)?html`<span class="swn-recent">最近脱下</span>`:nothing}
          </div>
          <small class="swn-values">
            <span>保暖 ${show(item,'warmth')}</span>
            <span>暴露 ${show(item,'reveal')}</span>
            <span>耐久 ${show(item,'integrity')}</span>
          </small>
        </div>
        <div class="swn-card-actions">
          <button type="button" class="swn-wear" ?disabled=${view.pending} @click=${()=>{choose(item)}}>${action(item)}</button>
          <button type="button" class="swn-compare" aria-pressed=${pin?.id===item.id || compare?.id===item.id} aria-label=${compareLabel(item)} title=${compareLabel(item)} @click=${()=>{compareTo(item);draw()}}>
            ${pin?.id===item.id?html`<span>A</span>`:compare?.id===item.id?html`<span>B</span>`:html`<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M12 3v18M8 6H4a1 1 0 0 0-1 1v9a1 1 0 0 0 1 1h4M16 7h4a1 1 0 0 1 1 1v9a1 1 0 0 1-1 1h-4"></path></svg>`}
          </button>
        </div>
      </article>`)}
      ${!visible.length && !view.pending?html`<div class="swn-empty">
        <svg aria-hidden="true" viewBox="0 0 24 24"><path d="M10 6a2 2 0 1 1 2 2v2l9 6v2H3v-2l9-6"></path></svg>
        ${filter.search || filter.color || filter.category?html`<span role="status">没有符合条件的衣物</span>`:html`<span role="status">${filter.all?'衣柜里暂无衣物':'没有存放的'+caption}</span>`}
        ${filter.search || filter.color || filter.category?html`<button type="button" @click=${reset}>重置条件</button>`:view.worn && !filter.all?html`<small>正在穿戴的${view.worn.title}不占用存放位置</small>`:nothing}
      </div>`:nothing}
    </section>
    ${matching.length?html`<footer>
      <span role="status">共 ${matching.length} 件</span>
      ${last?html`
        <button type="button" ?disabled=${page===0} @click=${()=>{page--;home();draw()}}>上一页</button>
        <span>${page+1} / ${last+1}</span>
        <button type="button" ?disabled=${page===last} @click=${()=>{page++;home();draw()}}>下一页</button>
      `:nothing}
    </footer>`:nothing}
    `,pane)
    tint()
  }
  function selection(){return {pin,compare}}
  draw()
  const release=search.value && revealWardrobeSearch(search.value)
  return {
    update(next:Shelf){
      const old=view
      view=next
      byId=new Map(view.items.map(i=>[i.id,i]))
      const restore=anchor(next,old)
      draw()
      restore?.()
    },
    unmount(){revision++;release?.();render(nothing,pane)}
  }
}
