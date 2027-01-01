import {LitElement,css,html} from 'lit'
import {centerResult,resultIndex} from '../sdk/results'
import {watchKeyboard} from './keyboard-band'
import {ownedElement} from './owned-element'
import {clean,type RoundField} from './round-controls'

type Group={title:string;fields:RoundField[]}
type Hit={target:HTMLElement;caption:string}
const hidden='[hidden],.hidden,[inert],[aria-hidden=true],[data-sw-owner],[data-sf-owner]'

// Read only the planner's verified groups. A dropdown result points to the
// select itself. Never open it, set its value or activate a radio label.
function matches(groups:Group[],query:string){
  const hits:Hit[]=[]
  for(const {title,fields} of groups)for(const field of fields){
    if(field.closest(hidden)||!field.checkVisibility({visibilityProperty:true,opacityProperty:true}))continue
    const add=(target:HTMLElement,text:string,disabled=false)=>{
      const name=clean(text.replace(/\|\s*$/,''))
      if(!name || !(title+' '+name).toLowerCase().includes(query))return
      const unavailable=disabled || field.matches(':disabled') || field.closest('[aria-disabled=true]')
      hits.push({target,caption:title+' · '+name+(unavailable?'（不可用）':'')})
    }
    if(field instanceof HTMLSelectElement){
      for(const option of field.options){
        const style=getComputedStyle(option)
        if(!option.matches(hidden)&&style.display!=='none'&&style.visibility!=='hidden')
          add(field,option.label,option.disabled)
      }
    }else{
      const label=field.closest('label')
      if(!label || !label.getClientRects().length)continue
      const action=label.querySelector<HTMLElement>(':scope > span')
      if(action?.getClientRects().length)add(label,action.innerText)
      else if(!label.querySelector('select'))add(label,label.innerText)
    }
  }
  return hits
}

class RoundFind extends LitElement{
  static styles=css`
    :host{display:block;min-width:0;color:var(--swn-text);font:500 16px/1.35 var(--swn-control-font)}
    div{display:grid;grid-template-columns:minmax(0,1fr) repeat(3,44px);gap:3px}
    input,button{box-sizing:border-box;min-width:0;min-height:44px;border:1px solid var(--swn-stroke);
      border-radius:10px;color:inherit;background:var(--swn-control);font:inherit;padding:0 6px}
    input{width:100%;background:var(--swn-well)}
    button{cursor:pointer;font-size:20px}
    button:disabled{opacity:.45;cursor:default}
    :focus-visible{outline:2px solid var(--swn-accent);outline-offset:-2px}
    output{display:block;padding:4px 4px 0;font-size:14px;overflow-wrap:anywhere;max-height:2.7em;overflow:auto}
  `
  read?:()=>Group[]|undefined
  closeFind?:()=>void
  private query=''
  private composing=false
  private hits:Hit[]=[]
  private at=0
  private marked?:HTMLElement
  private bottom=innerHeight
  private top=0
  private origin=0
  private get field(){return this.renderRoot.querySelector('input')!}

  constructor(){
    super()
    let stop:(()=>void)|undefined
    this.addController({
      hostUpdated:()=>{
        if(this.isConnected)stop??=watchKeyboard(this.field,(top,bottom)=>{
          this.top=top;this.bottom=bottom;this.reveal()
        })
      },
      hostDisconnected:()=>{stop?.();stop=undefined;this.clearMark();this.hits=[]}
    })
    for(const type of ['keydown','keyup','keypress'])this.addEventListener(type,e=>e.stopPropagation())
  }
  open(panel:HTMLElement){
    this.origin=scrollY
    this.top=0
    this.bottom=innerHeight
    this.query=''
    this.composing=false
    panel.append(this)
    this.requestUpdate()
    void this.updateComplete.then(()=>{
      if(!this.isConnected)return
      this.field.value=''
      this.field.focus({preventScroll:true})
      panel.scrollIntoView({block:'nearest',behavior:'instant'})
    })
  }
  restore(){window.scrollTo({top:this.origin,behavior:'instant'})}
  private clearMark(){
    this.marked?.removeAttribute('data-swn-round-hit')
    this.marked=undefined
  }
  private reveal(){
    const hit=this.marked
    if(!hit?.isConnected || !this.isConnected)return
    const panel=this.parentElement!
    const top=Math.max(this.top,panel.offsetHeight)+8
    const end=panel.parentElement?.querySelector('[data-swn-round-next]')?.parentElement
    const floor=end && getComputedStyle(end).position==='fixed'?end.getBoundingClientRect().top:innerHeight
    centerResult(hit,{top,bottom:Math.min(this.bottom,floor)-8})
  }
  refresh(step=0){
    if(!this.isConnected || this.composing || !this.hasUpdated)return
    const groups=this.read?.()
    if(!groups)return this.remove()
    const query=clean(this.field.value).toLowerCase()
    const hits=query?matches(groups,query):[]
    if(!query && !this.query)return
    const previous=query===this.query?this.hits[this.at]:undefined
    this.clearMark()
    this.at=resultIndex(hits,previous,step,(a,b)=>a.target===b.target && a.caption===b.caption)
    this.query=query
    this.hits=hits
    this.marked=hits[this.at]?.target
    this.marked?.setAttribute('data-swn-round-hit','')
    this.requestUpdate()
    if(!query)void this.updateComplete.then(()=>{if(this.isConnected && !this.query)this.restore()})
    else void this.updateComplete.then(()=>this.reveal())
  }
  private key(e:KeyboardEvent){
    if(this.composing||e.isComposing)return
    if(e.key==='Escape'){e.preventDefault();this.closeFind?.()}
    if(e.key==='Enter'){e.preventDefault();this.refresh(e.shiftKey?-1:1)}
  }
  render(){
    const n=this.hits.length
    const message=!this.query?'查找已展开的选项':n?(this.at+1)+'/'+n+'　'+this.hits[this.at]!.caption:'没有匹配的选项'
    return html`<div>
      <input type="search" aria-label="查找战斗选项" placeholder="查找选项" maxlength="100"
        @compositionstart=${()=>{this.composing=true}} @compositionend=${()=>{this.composing=false;this.refresh()}}
        @input=${()=>this.refresh()} @keydown=${this.key}>
      <button type="button" aria-label="上一个匹配" ?disabled=${n<2} @click=${()=>this.refresh(-1)}>↑</button>
      <button type="button" aria-label="下一个匹配" ?disabled=${n<2} @click=${()=>this.refresh(1)}>↓</button>
      <button type="button" aria-label="关闭查找并返回" @click=${()=>this.closeFind?.()}>×</button>
    </div><output aria-live="polite">${message}</output>`
  }
}

export const makeRoundFind=ownedElement('swn-round-find',RoundFind,'战斗查找')
