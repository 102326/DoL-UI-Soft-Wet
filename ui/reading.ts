import type { Preferences } from './preferences'

type Reading = Pick<Preferences,'font'|'line'|'gap'|'controls'>
export type ReadingPreview = (values?: Reading, family?:string)=>boolean

export const readingTokens = (p:Reading) =>
  `--swn-font:${p.font}%;--swn-gap:${p.gap}px;--swn-line:${p.line/100};--swn-action:${p.controls/100}rem`

// A trial can temporarily show the system font while a saved face exists.
// Keep the game in charge when neither the current nor trial face is loaded.
export function readingFont(family:string,trial=false){
  if(!family)return ''
  const page='#story > #passages[data-sw-next] > .passage'+(trial?'[data-swn-trial]':':not([data-swn-trial])')
  return `${page}:where(:not(:has(> #passage-content))),
    ${page} > :where(div#passage-header + div#passage-content:has(+ div#passage-footer)){
    font-family:"${family}",system-ui,sans-serif
  }`
}

// MapleBirch separates the page into three sibling zones. Leave a partial
// wrapper alone rather than picking up controls from its header or footer.
export function passageBody(passage:HTMLElement){
  const zones=passage.querySelectorAll<HTMLElement>(':scope > :is(#passage-header,#passage-content,#passage-footer)')
  if(!zones.length)return passage
  if(zones.length===3 && zones[1]!.matches('div#passage-header + div#passage-content:has(+ div#passage-footer)'))return zones[1]
}

// Keep a live point on the first visible line. A long paragraph can start
// many screens above it. Do not copy, wrap or rewrite the original text.
function firstLine(passage:HTMLElement) {
  const body=passageBody(passage)
  if(!body)return
  const range=passage.ownerDocument.createRange()
  function visible(text:Text) {
    const start=text.data.search(/\S/)
    if(start<0)return
    range.selectNodeContents(text)
    const box=range.getBoundingClientRect()
    if(!box.width || box.bottom<=0 || box.top>=innerHeight)return
    let low=start,high=text.length-1
    if(box.top<0)while(low<high) {
      const mid=Math.floor((low+high)/2)
      range.setEnd(text,mid+1)
      if(range.getBoundingClientRect().bottom>0)high=mid
      else low=mid+1
    }
    range.setStart(text,low)
    range.setEnd(text,low+1)
    return range
  }
  for(const child of body.childNodes) {
    if(child instanceof Text && visible(child))return range
    if(child instanceof HTMLParagraphElement) {
      const walker=passage.ownerDocument.createTreeWalker(child,NodeFilter.SHOW_TEXT)
      for(let node=walker.nextNode();node;node=walker.nextNode())
        if(node instanceof Text && visible(node))return range
    }
  }
}

// One trial belongs to one settings window and one live passage. The saved
// rule on the parent remains authoritative while this override is visible.
export function readingPreview(passage:HTMLElement,panel:HTMLDialogElement):ReadingPreview {
  const style=passage.ownerDocument.createElement('style')
  let line:Range|undefined
  let y=0
  let observer:ResizeObserver|undefined
  const valid=()=>line?.startContainer instanceof Text && passage.contains(line.startContainer)
  function align(top:number){
    if(!line || !valid() || !passage.isConnected)return
    const delta=line.getBoundingClientRect().top-top
    if(Math.abs(delta)>.5)window.scrollBy({top:delta,behavior:'instant'})
  }
  // A short screen can put even the first line behind the sheet. Make
  // room to read it, then give the original position back on dismissal.
  function fit(){
    if(panel.open)align(Math.min(y,Math.max(0,innerHeight-panel.offsetHeight)*.32))
  }
  return (values,family='')=>{
    if(!values || !passage.isConnected){
      if(observer){
        observer.disconnect()
        observer=undefined
        window.removeEventListener('resize',fit)
        style.remove()
        align(y)
        passage.removeAttribute('data-swn-trial')
      }
      return false
    }
    // Switching tabs or rotating wide pauses the same draft. Don't take a
    // second bookmark in a layout that may already have reflowed.
    if(!valid()){
      line=firstLine(passage)
      if(!line)return false
      y=line.getBoundingClientRect().top
    }
    if(!observer){
      passage.setAttribute('data-swn-trial','')
      passage.ownerDocument.head.append(style)
      observer=new ResizeObserver(fit)
      observer.observe(panel)
      window.addEventListener('resize',fit)
    }
    style.textContent=`#passages[data-sw-next] > .passage[data-swn-trial]{${readingTokens(values)}}`+readingFont(family,true)
    fit()
    return true
  }
}
