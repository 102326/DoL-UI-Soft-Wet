import {currentPassage} from './passage'
import {passageBody} from './reading'

const destinations={
  wardrobe:{passage:'Wardrobe',label:/^(衣柜|衣櫃|Wardrobe)$/i},
  mirror:{passage:'Mirror',label:/^(镜子|鏡子|Mirror)$/i}
}
type Door=keyof typeof destinations
const unavailable='[data-sw-owner],[data-sf-owner],[inert],[hidden],[disabled],.hidden,[aria-hidden=true],[aria-disabled=true]'
const used=new WeakSet<HTMLAnchorElement>()

function find(passages:HTMLElement,id:Door){
  const page=currentPassage(passages)
  if(!page?.matches('#passage-bedroom[data-passage="Bedroom"]') ||
    Reflect.get(window,'SugarCube')?.State?.passage!=='Bedroom' || page.querySelector('.error') ||
    document.querySelector(':modal,:popover-open,#ui-overlay.open,#ui-bar.gateBlur'))return
  const body=passageBody(page)
  const {passage,label}=destinations[id]
  const candidates=page.querySelectorAll<HTMLAnchorElement>('a[data-passage="'+passage+'"]')
  const link=candidates[0]
  if(candidates.length!==1 || !link || used.has(link) || link.parentElement!==body ||
    !link.matches('.link-internal.macro-link[role=link][tabindex="0"]') || link.hasAttribute('href') ||
    link.childElementCount || link.onclick || link.closest(unavailable) ||
    !label.test(link.textContent.trim().replace(/^\(\d+\)\s*/,'')))return
  const box=link.getBoundingClientRect()
  if(!box.width || !box.height || !link.checkVisibility?.({checkOpacity:true,checkVisibilityCSS:true}) ||
    getComputedStyle(link).pointerEvents==='none')return
  const click=Reflect.get(window,'jQuery')?._data?.(link,'events')?.click
  if(click?.length===1 && click[0]?.namespace==='aria-clickable.macros' && typeof click[0].handler==='function')
    return {link,handler:click[0].handler}
}

// Keep the identity of both the original link and its native click binding.
// A replacement or an unanswered request is never retried on the player's behalf.
export function bedroomDoor(passages:HTMLElement,id:Door){
  const offered=find(passages,id)
  if(!offered)return
  const {link,handler}=offered
  return {target:link,run(){
    const live=find(passages,id)
    if(live?.link!==link || live.handler!==handler)return
    used.add(link)
    link.click()
  }}
}
