import {defaults,limits,type Preferences} from './preferences'

type Reading = Pick<Preferences,'font'|'line'|'gap'|'controls'|'choiceAlign'|'column'>
export type ReadingPreview = (values?: Reading, family?:string)=>boolean

const readingProperties = (p:Reading) => ({
  '--swn-font':p.font+'%', '--swn-gap':p.gap+'px', '--swn-line':String(p.line/100),
  '--swn-action':p.controls/100+'rem', '--swn-choice-offset':p.choiceAlign==='center'?'50%':'0%',
  '--swn-choice-align':p.choiceAlign
})
export const readingTokens = (p:Reading) =>
  Object.entries(readingProperties(p)).map(([key,value])=>key+':'+value).join(';')

export function columnRule(p:Reading,trial=false){
  if(p.column===defaults.column)return ''
  const column=p.column===limits.column[1]?'none':p.column+'rem'
  const selector=trial?'[data-swn-trial]':':not([data-swn-trial])'
  return `#story > #passages[data-sw-next]:has(> .passage[data-swn-reading]${selector}:not(.passage-out)){max-width:${column}}`
}

// A trial can temporarily show the system font while a saved face exists.
// Keep the game in charge when neither the current nor trial face is loaded.
export function readingFont(family:string,trial=false){
  if(!family)return ''
  const page='#story > #passages[data-sw-next] > .passage'+(trial?'[data-swn-trial]':':not([data-swn-trial])')
  return `${page}:where(:not(:has(> div[id^="passage-"]))),
    ${page} > :where(div[data-swn-prose]),
    ${page} > :where(div[id^="passage-"]) > :where(div[data-swn-prose]){
    font-family:"${family}",system-ui,sans-serif
  }`
}

// An included passage can repeat its parent's zone. Require exactly one
// such child with native prose and an action, alongside only empty slots.
// Never infer a partner from the names or order of its zones.
function includedProse(outer:HTMLElement){
  const reserved='[data-sf-owner],[data-sw-owner],[hidden],.hidden,[aria-hidden=true],[inert],[role],[tabindex],[contenteditable]'
  if(outer.matches(reserved))return
  let inner:HTMLDivElement|undefined
  for(const child of outer.children){
    if(!(child instanceof HTMLDivElement)||child.matches(reserved))return
    if(child.id===outer.id){
      if(inner)return
      inner=child
    }else if(!child.id||child.childElementCount||child.textContent.trim()||
      child.getAttributeNames().some(k=>k!=='id'&&k!=='style'))return
  }
  if(inner?.querySelector(':scope > br')&&
     inner.querySelector(':scope > a.link-internal.macro-link[role=link][tabindex="0"][data-passage]')&&
     [...inner.childNodes].some(n=>n instanceof Text&&n.data.trim()))return inner
}

// Prefer a unique direct body. A mixed or ambiguous wrapper stays untouched.
export function passageBody(passage:HTMLElement){
  const children=[...passage.querySelectorAll<HTMLElement>(':scope > div[id^="passage-"]')]
  if(!children.length)return passage
  if(passage.querySelector(':scope > div[id]:not([id^="passage-"],#gameVersionDisplay,#gameVersionDisplay2,#customOverlayContainer)'))return
  const usable=children.filter(el=>!el.matches('[data-sf-owner],[data-sw-owner],[hidden],.hidden,[inert],[aria-hidden=true]'))
  const targets=usable.filter(el=>el.querySelector(':scope > :is(#wardrobeList,#clothingShop-div)') ||
    (el.querySelector('#next a[data-passage]') && el.querySelector('input[type=radio][id^="radiobutton-leftaction-"],#listContainer #listbox-leftaction')))
  if(targets.length)return targets.length===1?targets[0]:undefined
  const prose=usable.filter(el=>el.querySelector(':scope > :is(p,a.link-internal[data-passage],br)') ||
    [...el.childNodes].some(n=>n instanceof Text && n.data.trim()))
  if(prose.length===1)return prose[0]
  if(!prose.length){
    const included=usable.map(includedProse).filter(Boolean)
    if(included.length===1)return included[0]
  }
}

export function readingArea(){
  let current:HTMLElement|undefined,reading:HTMLElement|undefined
  function leave(){
    reading?.removeAttribute('data-swn-reading')
    reading=undefined
    current?.removeAttribute('data-swn-prose')
    current=undefined
  }
  return {leave,refresh(page?:HTMLElement){
    const body=page && passageBody(page)
    if(body===current && page===reading)return
    leave()
    if(body && page && !page.matches('#passage-start,#passage-start2,[data-swn-reading]') &&
        !body.closest('[data-sf-owner],[data-sw-owner]') &&
        !body.querySelector('#wardrobeList,#clothingShop-div,#next a[data-passage]') &&
        (body.querySelector(':scope > p,:scope > br') || [...body.childNodes].some(n=>n instanceof Text && n.data.trim()))){
      reading=page
      page.dataset.swnReading=''
    }
    if(body && body!==page && !body.hasAttribute('data-swn-prose')){
      body.dataset.swnProse=''
      current=body
    }
  }}
}

// Keep a live point on the first visible line. A long paragraph can start
// many screens above it. Do not copy, wrap or rewrite the original text.
export function firstLine(passage:HTMLElement) {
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
  const selector='#passages[data-sw-next] > .passage[data-swn-trial]'
  let extraRules:string|undefined
  function preview(values:Reading,family:string){
    // Only replace the sheet when a font or column rule changes or disappears.
    const extra=readingFont(family,true)+columnRule(values,true)
    const rule=style.sheet?.cssRules[0]
    if(extra!==extraRules || !(rule instanceof CSSStyleRule) || rule.selectorText!==selector){
      style.textContent=selector+'{'+readingTokens(values)+'}'+extra
      extraRules=extra
      return
    }
    for(const [key,value] of Object.entries(readingProperties(values))){
      if(rule.style.getPropertyValue(key)!==value)rule.style.setProperty(key,value)
    }
  }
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
        extraRules=undefined
        // The saved column and font both exclude the trial passage.
        passage.removeAttribute('data-swn-trial')
        align(y)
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
    preview(values,family)
    fit()
    return true
  }
}
