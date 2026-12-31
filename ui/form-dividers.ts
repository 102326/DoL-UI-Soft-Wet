// A pipe in its own text node must not become a line of its own when
// labels wrap. Preserve the original node and restore it on withdrawal.
// Do not suppress prose, including when a mod edits an existing text node.
const foreign='[data-sf-owner],[data-sw-owner],[hidden],.hidden,[inert],[contenteditable]'
const row='.settingsGrid :is(.settingsToggleItem,.settingsToggleItemWide,.settingsToggleIndent,.radiobuttonsfrom-container)'
const links='#hairDescription > .no-numberify'
const control='label:has(> :is(input.macro-radiobutton,input.macro-radiovar,input.macro-checkbox)),a.macro-link.link-internal'
const swatch='label:has(> :is(span.grey-shadow,span[class^="eye-"]) + input.macro-radiobutton[type=radio]:is([name="radiobutton-cosmeticschoice"],[name="radiobutton--lenschoice"]))'
export function formDividers(){
  const edits=new Map<Text,string>()
  let form:HTMLElement|undefined
  function adjacent(node:Text,key:'previousSibling'|'nextSibling'){
    // A translated macro can leave several adjacent whitespace nodes.
    // Do not cross other text, comments or an unrecognised control.
    let edge=node[key]
    while(edge instanceof Text&&!edge.data.trim())edge=edge[key]
    return edge
  }
  function eligible(node:Text){
    const prev=adjacent(node,'previousSibling'),next=adjacent(node,'nextSibling')
    if(!(prev instanceof Element)||!(next instanceof Element)||prev.matches(foreign)||next.matches(foreign))return false
    if(node.parentElement===form)return prev.matches(swatch)&&next.matches(swatch)&&
      !prev.querySelector(foreign)&&!next.querySelector(foreign)&&
      prev.querySelector('input')?.name===next.querySelector('input')?.name
    return next.matches(control) && (prev.matches(control)||prev.matches('a.link-internal.macro-link + mouse.tooltip'))
  }
  function restore(node:Text,original:string){
    if(node.data===' ')node.data=original
    edits.delete(node)
  }
  function sync(){
    if(!form)return
    observer.disconnect()
    for(const [node,original] of edits){
      const target=node.parentElement
      if(!target||!form.contains(target)||target.closest(foreign)||!eligible(node))restore(node,original)
      else if(node.data!==' ')edits.delete(node)
    }
    const targets=form.querySelector(':scope > '+swatch)?[form]:form.querySelectorAll(row+','+links)
    for(const target of targets){
      if(target.closest(foreign))continue
      for(const node of target.childNodes){
        if(node instanceof Text&&/^\s*\|\s*$/.test(node.data)&&eligible(node)){
          edits.set(node,node.data)
          node.data=' '
        }
      }
    }
    observer.observe(form,{subtree:true,childList:true,attributeFilter:['data-sf-owner','data-sw-owner','hidden','inert']})
  }
  const observer=new MutationObserver(sync)
  function leave(){
    observer.disconnect()
    form=undefined
    for(const [node,original] of edits)restore(node,original)
  }
  function findForm(page:HTMLElement|undefined,shopEnabled:boolean){
    if(!page)return
    if(page.id==='passage-start')return page.querySelector<HTMLElement>('#settingsStart > #startOptions')??undefined
    const anchor=page.id==='passage-settings'?'#settingsOptions:has(+ #settingsDiv)':
      page.id==='passage-attitudes'?'.settingsGrid':page.id==='passage-mirror'?'#mirror':
      shopEnabled&&page.matches('[data-passage="Cosmetics Dyes"],[data-passage="Pharmacy Lenses"]')?swatch:undefined
    if(!anchor)return
    const roots=[page,...page.querySelectorAll<HTMLElement>(':scope > div[id^="passage-"]')]
      .filter(n=>!n.matches(foreign)&&n.querySelector(':scope > '+anchor))
    if(roots.length===1)return roots[0]
  }
  return {leave,refresh(page:HTMLElement|undefined,shopEnabled:boolean){
    const source=findForm(page,shopEnabled)
    if(source===form)return
    leave()
    form=source
    sync()
  }}
}
