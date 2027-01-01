import {html,nothing,render} from 'lit'
import {createRef,ref} from 'lit/directives/ref.js'
import {repeat} from 'lit/directives/repeat.js'
import {findSettings,sections,type Setting} from './settings-search'
import {watchKeyboard} from './keyboard-band'

export function mountFind(node:HTMLElement,index:Setting[],choose:(item:Setting)=>void,back:()=>void){
  const field=createRef<HTMLInputElement>(),list=createRef<HTMLElement>()
  let query='',active=0,results=findSettings(index,query)
  function textInput(e:InputEvent){
    if(e.isComposing)return
    query=(e.target as HTMLInputElement).value
    results=findSettings(index,query)
    active=0
    draw()
    if(list.value)list.value.scrollTop=0
  }
  function keys(e:KeyboardEvent){
    if(e.isComposing || e.keyCode===229 || e.ctrlKey || e.metaKey || e.altKey || e.shiftKey)return
    const n=results.length
    if(!n)return
    if(e.key==='Enter'){
      e.preventDefault()
      if(!e.repeat)choose(results[active]!)
    }else if(e.key==='ArrowDown'||e.key==='ArrowUp'){
      e.preventDefault()
      active=(active+(e.key==='ArrowDown'?1:-1)+n)%n
      draw()
      queueMicrotask(()=>{
        const container=list.value
        const row=container?.children[active]
        if(!row || !container)return
        const box=container.getBoundingClientRect(),item=row.getBoundingClientRect()
        if(item.top<box.top)container.scrollTop+=item.top-box.top
        else if(item.bottom>box.bottom)container.scrollTop+=item.bottom-box.bottom
      })
    }
  }
  let release:(()=>void)|undefined
  function focus(){
    const input=field.value
    const panel=input?.closest('dialog')
    if(!input || !panel)return
    input.focus({preventScroll:true})
    const stop=watchKeyboard(input,(top,bottom)=>{
      panel.style.setProperty('--find-top',top+'px')
      panel.style.setProperty('--find-height',(bottom-top)+'px')
    })
    release=()=>{
      stop()
      panel.style.removeProperty('--find-top')
      panel.style.removeProperty('--find-height')
    }
  }
  function draw(){
    render(html`

      <div class="find-bar">
        <svg aria-hidden="true" viewBox="0 0 24 24"><circle cx="10" cy="10" r="6.5"></circle><path d="m15 15 5.5 5.5"></path></svg>
        <input ${ref(field)} .value=${query} @input=${textInput} @compositionend=${textInput} role="combobox" aria-label="搜索设置" maxlength="56" aria-expanded="true" aria-autocomplete="list" aria-controls="setting-hits" aria-activedescendant=${results.length?'setting-hit-'+active:nothing} autocomplete="off" spellcheck="false" placeholder="搜索设置，如天气" enterkeyhint="go" @keydown=${keys}>
        <button class="sw-action" type="button" @click=${back}>返回</button>
      </div>
      <div ${ref(list)} id="setting-hits" role="listbox" aria-label="匹配的设置">
        ${repeat(results,item=>item.selector,(item,i)=>html`<button id=${'setting-hit-'+i} type="button" role="option" tabindex="-1" aria-selected=${i===active} @mousedown=${(e:Event)=>e.preventDefault()} @click=${()=>{choose(item)}}>
          <span>${item.label}${item.reason?html`<small>${item.reason}</small>`:nothing}</span>
          <small>${item.fonts?'字体与列宽':sections[item.section]}</small>
        </button>`)}
      </div>
      ${!results.length?html`<p class="find-none" role="status">没有匹配的设置，试试「字号」或「商店」。</p>`:nothing}
    `,node)
  }
  draw()
  focus()
  return ()=>{release?.();render(nothing,node)}
}
