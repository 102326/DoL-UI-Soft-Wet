import {html,nothing,render} from 'lit'
import {createRef,ref} from 'lit/directives/ref.js'
import {repeat} from 'lit/directives/repeat.js'
import {classMap} from 'lit/directives/class-map.js'
import type {CardView,Action} from './save-cards'
import {matching} from './save-index'

type Actions={activate:(action:Action,slot?:number)=>void;lock:()=>void;original:()=>void;reveal:(on:boolean)=>void}
export function mountCards(pane:HTMLElement,view:CardView,{activate,lock,original,reveal}:Actions){
  const root=createRef<HTMLElement>()
  let query='',days=0,more:number|undefined,compare:number|undefined,advanced=false
  function brief(text:string){
    const end=text.search(/[。！？!?]/u)
    if(end>0 && end<64)return text.slice(0,end+1)
    return text.length>60?text.slice(0,59)+'…':text
  }
  function focus(slot:number,part=''){
    const row=root.value?.querySelector<HTMLElement>('[data-slot="'+slot+'"]')
    const target=part?row?.querySelector<HTMLElement>(part):row
    if(target){
      target.focus({preventScroll:true})
      target.scrollIntoView({behavior:'instant',block:'nearest'})
    }
  }
  function toggle(slot?:number){
    const last=compare
    compare=slot
    if(slot!==undefined){
      more=undefined
      queueMicrotask(()=>focus(slot,'.swn-cancel'))
    }else if(last!==undefined)queueMicrotask(()=>focus(last,'.swn-replace'))
    draw()
  }
  function expand(slot:number){
    more=more===slot?undefined:slot
    compare=undefined
    draw()
  }
  function textInput(e:InputEvent){
    if(e.isComposing)return
    query=(e.target as HTMLInputElement).value
    reset()
  }
  function reset(){
    compare=more=undefined
    if(advanced)reveal(false)
    advanced=false
    draw()
  }
  function draw(){
    const active=!!query.trim() || !!days
    const local=view.cards
    const map=new Map(local.map(c=>[c.slot,c]))
    const shown=active?matching(view.records,query,days).map(data=>map.get(data.slot)??{
      slot:data.slot,name:data.name,date:new Date(data.date).toLocaleString(),data,
      save:false,load:false,erase:false,remote:true
    }):local
    const groups=[
      {title:'自动存档',rows:shown.filter(c=>!c.slot)},
      {title:'手动存档',rows:shown.filter(c=>c.slot)}
    ]
    const latest=view.records[0]?.slot
    render(html`
    <div ${ref(root)} class="swn-slot-deck" aria-busy=${view.busy}>
      <header>
        <button type="button" class="swn-create" ?disabled=${!view.allow||view.locked||view.busy} @click=${()=>{activate('create')}}>＋ 新建存档</button>
        <button type="button" aria-pressed=${view.locked} ?disabled=${view.busy} @click=${lock}>${view.locked?'已锁定 · 只读':'只读锁'}</button>
        <button type="button" @click=${original}>原始布局</button>
      </header>
      ${view.locked?html`<div class="swn-info">本次会话内锁定卡片写入和删除。自动存档和原始布局仍由游戏控制。</div>`:nothing}
      <div class="swn-slot-filters">
        <input .value=${query} @input=${textInput} @compositionend=${textInput} type="search" aria-label="筛选存档" placeholder="地点、摘要或存档名" autocomplete="off">
        <div class="swn-time-filter">
          <select @change=${(e:Event)=>{days=Number((e.target as HTMLSelectElement).value);reset()}} aria-label="存档时间">
            <option value=${0} .selected=${days===0}>全部时间</option>
            <option value=${1} .selected=${days===1}>24 小时内</option>
            <option value=${7} .selected=${days===7}>7 天内</option>
            <option value=${30} .selected=${days===30}>30 天内</option>
          </select>
        </div>
        ${active?html`<button type="button" @click=${()=>{days=0;query='';reset()}}>清除</button>`:nothing}
      </div>
      <div role="status" class="swn-info">
        ${view.notice?html`<span>${view.notice}</span>`:active?html`<span>全部本地存档中找到 ${shown.length} 条</span>`:nothing}
      </div>
      ${groups.map((section)=>html`
        ${section.rows.length?html`
          <h3>${section.title}${!active && section.title==='手动存档'?html`<small>第 ${view.page} 页</small>`:nothing}</h3>
          ${repeat(section.rows,c=>c.slot,(c)=>html`<article data-slot=${c.slot} tabindex="-1" class="${classMap({latest:c.slot===latest,empty:!c.data,expanded:more===c.slot||compare===c.slot})}">
            <div class="swn-slot-copy">
              <div class="swn-slot-line">
                <strong>${c.slot?'#'+c.slot:'A'}</strong>
                <span>${c.name || (c.data?'未命名':'空槽')}</span>
                ${c.slot===latest?html`<b>最近保存</b>`:nothing}
              </div>
              ${c.data?html`<time>${c.date}</time>`:nothing}
              ${c.data && compare!==c.slot?html`<div class="swn-slot-text">${c.data.title}</div>`:nothing}
            </div>
            <div class="swn-slot-actions">
              ${'remote' in c?html`
                <button type="button" ?disabled=${view.busy || c.slot>view.limit} @click=${()=>{activate('jump',c.slot)}}>定位到槽位</button>
                ${c.slot>view.limit?html`<small>请调大每页存档个数</small>`:nothing}
              `:html`
                ${c.data?html`<button type="button" class="swn-read" ?disabled=${view.busy||!c.load} @click=${()=>{activate('load',c.slot)}}>读取</button>`:nothing}
                ${c.slot && !c.data?html`<button type="button" ?disabled=${view.busy||!view.allow||view.locked||!c.save} @click=${()=>{activate('save',c.slot)}}>保存</button>`:nothing}
                ${c.slot && c.data?html`<button type="button" class="swn-replace" aria-expanded=${compare===c.slot} ?disabled=${view.busy||!view.allow||view.locked||!c.save} @click=${()=>{toggle(compare===c.slot?undefined:c.slot)}}>对比覆盖</button>`:nothing}
                ${c.data?html`<button type="button" class="swn-slot-more" aria-expanded=${more===c.slot} ?disabled=${view.busy} @click=${()=>{expand(c.slot)}}>更多</button>`:nothing}
              `}
            </div>
            ${more===c.slot?html`<div class="swn-slot-extra">
              <button type="button" class="swn-destructive" ?disabled=${view.busy||view.locked||!c.erase} @click=${()=>{activate('erase',c.slot)}}>删除此槽</button>
            </div>`:nothing}
            ${compare===c.slot && c.data?html`<div class="swn-slot-diff">
              <div><strong>原槽 #${c.slot}</strong> · ${c.name||'未命名'}<br>${c.date}<br>${brief(c.data.title)}</div>
              <div><strong>当前进度</strong> · ${view.current.name||'未命名'}<br>${view.current.location}<br>${brief(view.current.title)}</div>
              <footer>
                <button type="button" class="swn-cancel" @click=${()=>{toggle()}}>取消</button>
                <button type="button" class="swn-destructive" ?disabled=${view.busy||view.locked} @click=${()=>{activate('save',c.slot)}}>覆盖此槽</button>
              </footer>
            </div>`:nothing}
          </article>`)}
        `:nothing}
      `)}
      <button type="button" ?disabled=${view.locked||view.busy} aria-expanded=${advanced} @click=${()=>{advanced=!advanced;draw();reveal(advanced)}}>${advanced?'收起批量删除':'显示批量删除入口'}</button>
    </div>
    `,pane)
  }
  draw()
  const slot=view.focus
  if(slot!==undefined)queueMicrotask(()=>focus(slot))
  return {
    update(next:CardView){
      const changed=view.locked!==next.locked
      view=next
      if(changed)reset()
      else draw()
    },
    unmount(){render(nothing,pane)}
  }
}
