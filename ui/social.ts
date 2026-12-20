import type {LoaderWindow} from '../sdk/connect'
import {optionalMod} from './optional-mod'

const key='MoreLoveInterestsAndNPCAvatars'
const list='#customOverlayContent > .relation-display > :is(.npc-relations,.secondary-npcs).relation-box-list'
const standalone='div#passage-content > img.icon[ml-src^="img/misc/icon/social/"]'
const hidden='[hidden],.hidden,[inert],[aria-hidden=true],[data-sf-owner],[data-sw-owner]'

interface ModWindow extends LoaderWindow {
  maplebirch?:{services?:{modules?:{get?:(id:string)=>{avatars?:unknown;overlapping?:Set<string>}|undefined}}}
}

// Deadwood checks for overlap on its first initialization. Installing the
// avatar pack later can leave both providers active. Only suppress its plain
// decorative duplicate once the adjacent, player-selected image has loaded.
export function socialAvatars(panel:HTMLElement){
  const win:ModWindow|null=panel.ownerDocument.defaultView
  const modules=win?.maplebirch?.services?.modules
  if(!optionalMod(win,'NPC Avatars Mod') || !optionalMod(win,'deadwood-reblooms') ||
     !modules?.get?.(key)?.avatars || !modules.get('DeadwoodReblooms')?.overlapping?.has?.(key))return
  const marked=new Set<HTMLImageElement>()
  function sync(){
    const keep=new Set<HTMLImageElement>()
    for(const row of panel.querySelectorAll(list+' > .relation-box > .relation-description')){
      if(row.querySelectorAll('img').length!==2)continue
      const primary=row.querySelector<HTMLImageElement>(':scope > '+standalone)
      const other=primary?.parentElement?.nextElementSibling
      if(!primary?.complete || !primary.naturalWidth || !primary.naturalHeight || primary.closest(hidden) ||
         !primary.getClientRects().length || getComputedStyle(primary).visibility!=='visible' ||
         !(other instanceof HTMLImageElement) || !other.matches('img[class="icon"][alt=""][src^="data:image/png;base64,"]') ||
         other.getAttributeNames().some(k=>!['class','alt','src','data-swn-duplicate'].includes(k)))continue
      keep.add(other)
    }
    for(const n of marked)if(!keep.has(n)){
      n.removeAttribute('data-swn-duplicate')
      marked.delete(n)
    }
    for(const n of keep)if(!marked.has(n)){
      n.setAttribute('data-swn-duplicate','')
      marked.add(n)
    }
  }
  function resource(e:Event){
    if(e.target instanceof HTMLImageElement && e.target.matches(standalone))sync()
  }
  const changes=new MutationObserver(sync)
  changes.observe(panel,{childList:true,subtree:true,attributes:true,
    attributeFilter:['src','ml-src','alt','class','id','style','hidden','inert','aria-hidden','data-sf-owner','data-sw-owner']})
  panel.addEventListener('load',resource,true)
  panel.addEventListener('error',resource,true)
  sync()
  return ()=>{
    changes.disconnect()
    panel.removeEventListener('load',resource,true)
    panel.removeEventListener('error',resource,true)
    for(const n of marked)n.removeAttribute('data-swn-duplicate')
  }
}
