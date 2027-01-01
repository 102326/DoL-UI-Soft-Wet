import {html,nothing,render} from 'lit'
import {createRef,ref} from 'lit/directives/ref.js'
import {styleMap} from 'lit/directives/style-map.js'
import type {Offer,Reference} from './shop-comparison'

type Comparison={products:Offer[];selected:number;references:Reference[];section:string;outfit:boolean
  style:Record<string,string>;onLocate:(i:number)=>void;onClose:()=>void}

export function mountComparison(panel:HTMLElement,props:Comparison){
  const {products,references,section,outfit,onLocate,onClose}=props
  let selected=props.selected,pinned:number|undefined
  const strip=createRef<HTMLElement>()
  const details=createRef<HTMLElement>()
  function reveal(){
    const n=strip.value?.children[selected]
    n?.scrollIntoView({behavior:'instant',block:'nearest',inline:'nearest'})
  }

  function choose(i:number){
    selected=i
    draw()
    reveal()
    if(details.value)details.value.scrollTop=0
  }
  function pin(){
    pinned=pinned===undefined?selected:undefined
    draw()
    if(details.value)details.value.scrollTop=0
  }
  const labels={warmth:'保暖',reveal:'暴露',integrity:'耐久'} as const
  type Key=keyof typeof labels
  function draw(){
    const picked=products[selected]!
    const base=pinned===undefined?undefined:products[pinned]
    const paired=!!base && pinned!==selected
  function difference(key:Key){
      const first=base??props.references[0]
      if(!first || selected===pinned)return ''
      if(!base && (props.outfit || props.references[0]?.set || key==='integrity'))return ''
      const a=first[key],b=picked[key]
      if(a===undefined || b===undefined || a===b)return ''
      return (b>a?'+':'')+Number((b-a).toFixed(2))
    }
    render(html`
    <section style=${styleMap(props.style)} class="sw-surface sw-glass comparison-sheet">
      <header>
        <h2 id="compare-title">款式对比</h2>
        <span>${section} · 本页 ${products.length} 件</span>
        <button type="button" class="sw-action dismiss" autofocus aria-label="关闭对比" @click=${onClose}>
          <svg viewBox="0 0 24 24" aria-hidden="true"><path d="m6 6 12 12M6 18 18 6"></path></svg>
        </button>
      </header>
      <div ${ref(strip)} class="choices" role="group" aria-label="本页商品">
        ${products.map((item,i)=>html`<button type="button" class="sw-action choice" aria-pressed=${selected===i} @click=${()=>{choose(i)}}>
          ${item.art.length?html`<span class="art" aria-hidden="true">
            ${item.art.map((layer,j)=>html`<img src=${layer.url} style=${styleMap({filter:layer.filter})} alt="">`)}
          </span>`:nothing}
          <span class="caption">${item.title}<small>${item.price??'—'} ${i===pinned?html`<b>已固定</b>`:nothing}</small></span>
        </button>`)}
      </div>
      <div ${ref(details)} class="details" aria-live="polite" aria-atomic="true">
        ${base?html`
          <article class="base">
            <div class="product"><span class="tag">已固定</span><strong>${base.title}</strong><span>${base.price??'—'}</span></div>
            <dl>${(Object.keys(labels) as (keyof typeof labels)[]).map(k=>{
                const label=labels[k]
                return html`<div><dt>${label}${k==='integrity'?'上限':''}</dt><dd>${base[k]??'—'}</dd></div>`})}</dl>
          </article>
        `:references.length?html`
          ${references.map((item)=>html`<article class="base">
            <div class="product"><span class="tag">身上 · ${item.part}</span><strong>${item.title}</strong></div>
            <dl>${(Object.keys(labels) as (keyof typeof labels)[]).map(k=>{
                const label=labels[k]
                return html`<div><dt>${k==='integrity'?'剩余':''}${label}</dt><dd>${item[k]??'—'}</dd></div>`})}</dl>
          </article>`)}
        `:html`<p class="empty">没有可核实的同部位穿戴，可固定一件商品作参照。</p>`}
        <article class="current">
          <div class="product">
            ${picked.art.length?html`<span class="art" aria-hidden="true">
              ${picked.art.map((layer,j)=>html`<img src=${layer.url} style=${styleMap({filter:layer.filter})} alt="">`)}
            </span>`:nothing}
            <strong>${picked.title}</strong>
            <span>${picked.price??'—'}</span>
          </div>
          <dl>
            ${(Object.keys(labels) as (keyof typeof labels)[]).map(k=>{
              const label=labels[k]
              return html`<div data-metric=${k}>
              <dt>${label}${k==='integrity'?'上限':''}</dt>
              <dd>${picked[k]??'—'}${difference(k)?html`<small>${difference(k)}</small>`:nothing}</dd>
            </div>`})}
          </dl>
        </article>
        ${base && !paired?html`<p>已固定这件商品。再选一件查看差值。</p>`:!base && (outfit || references[0]?.set)?html`<p>身上衣物按部位列出，套装数值沿用商品标注。</p>`:paired || references.length?html`<p>差值按下方商品减去上方参照计算。缺失项用「—」表示。</p>`:nothing}
      </div>
      <footer>
        <button class="sw-action pin" type="button" aria-pressed=${!!base} @click=${pin}>${base?'取消固定':'固定作参照'}</button>
        <button class="sw-action locate" type="button" @click=${()=>{onLocate(selected)}}>定位商品</button>
      </footer>
    </section>
    `,panel)
  }
  draw()
  queueMicrotask(reveal)
  return {unmount(){render(nothing,panel)}}
}
