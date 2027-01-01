import type {readingHistory} from './backlog'
import {watchKeyboard} from './keyboard-band'

// Use only sanitized snapshots. Keep inline runs searchable across emphasis,
// but never join words across a paragraph, break or page boundary.
function prose(root:Element,highlight=-1,length=0){
  let text=''
  function walk(node:Node){
    if(node instanceof Text){
      const start=text.length
      text+=node.data
      if(highlight<0 || highlight>=text.length || highlight+length<=start)return
      const match=node.splitText(Math.max(0,highlight-start))
      if(highlight+length<text.length)match.splitText(highlight+length-Math.max(start,highlight))
      const mark=document.createElement('mark')
      match.replaceWith(mark)
      mark.append(match)
      return
    }
    const block=node instanceof Element && node.matches('p,div,br,hr,blockquote,li,h3,ul,ol')
    if(block)text+='\n'
    for(const child of Array.from(node.childNodes))walk(child)
    if(block)text+='\n'
  }
  walk(root)
  return text
}

export function historySearch(book:ReturnType<typeof readingHistory>,wrapper:HTMLElement,
  stream:HTMLElement,section:(i:number)=>HTMLElement){
  const toggle=wrapper.querySelector<HTMLButtonElement>('[data-find]')!
  const bar=wrapper.querySelector<HTMLElement>('.history-search')!
  const input=bar.querySelector('input')!
  const count=bar.querySelector('output')!
  const [prev,next]=bar.querySelectorAll('button')
  const footer=wrapper.querySelector('footer')!
  let release:(()=>void)|undefined
  let original:DocumentFragment|undefined,top=0,footerHidden:HTMLElement['hidden']=false
  let texts:string[]=[],hits:number[]=[],index=0,term=''
  function restore(){
    if(!original)return
    stream.replaceChildren(original)
    original=undefined
    footer.hidden=footerHidden
    stream.scrollTop=top
  }
  function show(delta:number){
    const total=hits.length
    prev!.disabled=next!.disabled=total<2
    if(!term){
      count.textContent=''
      return restore()
    }
    if(!original){
      top=stream.scrollTop
      footerHidden=footer.hidden
      original=document.createDocumentFragment()
      original.append(...stream.childNodes)
      footer.hidden=true
    }
    if(!total){
      count.textContent='0'
      stream.textContent='已保留的正文中没有匹配文字。'
      return
    }
    index=(index+delta+total)%total
    count.textContent=(index+1)+' / '+total
    // Each page holds at most 16 Ki UTF-16 units. Encode offset and page
    // together so a common single character never allocates a DOM per hit.
    const pos=hits[index]!
    const article=section(Math.floor(pos/65536))
    prose(article.querySelector('div')!,pos%65536,term.length)
    stream.replaceChildren(article)
    const mark=article.querySelector('mark')
    if(mark)stream.scrollTop+=mark.getBoundingClientRect().top-stream.getBoundingClientRect().top-stream.clientHeight/3
  }
  function find(){
    if(bar.hidden)return
    term=input.value.trim()
    hits=[]
    index=0
    if(term){
      const pattern=new RegExp(term.replace(/[.*+?^${}()|[\]\\]/g,'\\$&'),'giu')
      for(let i=0;i<book.length;i++){
        const text=texts[i]??=prose(section(i).querySelector('div')!)
        for(const hit of text.matchAll(pattern))hits.push(i*65536+hit.index!)
      }
    }
    show(0)
  }
  function reset(){
    release?.()
    release=undefined
    bar.hidden=true
    toggle.setAttribute('aria-expanded','false')
    input.value=term=''
    texts=[]
    hits=[]
    show(0)
  }
  toggle.onclick=()=>{
    if(!bar.hidden){reset();toggle.focus({preventScroll:true});return}
    bar.hidden=false
    toggle.setAttribute('aria-expanded','true')
    const dialog=wrapper.closest('dialog')!
    const stop=watchKeyboard(input,(top,bottom)=>{
      dialog.style.setProperty('--history-top',top+'px')
      dialog.style.setProperty('--history-bottom',Math.max(0,innerHeight-bottom)+'px')
      const mark=stream.querySelector('mark')
      if(mark && input.matches(':focus'))stream.scrollTop+=mark.getBoundingClientRect().top-stream.getBoundingClientRect().top-stream.clientHeight/3
    })
    release=()=>{
      stop()
      dialog.style.removeProperty('--history-top')
      dialog.style.removeProperty('--history-bottom')
    }
    input.focus({preventScroll:true})
  }
  input.oninput=e=>{if(!(e as InputEvent).isComposing && term!==input.value.trim())find()}
  input.addEventListener('compositionend',find)
  input.onkeydown=e=>{
    if(e.isComposing)return
    if(e.key==='Enter'){e.preventDefault();show(e.shiftKey?-1:1)}
    if(e.key==='Escape'){e.preventDefault();e.stopPropagation();reset();toggle.focus({preventScroll:true})}
  }
  prev!.onclick=()=>show(-1)
  next!.onclick=()=>show(1)
  reset()
  return reset
}
