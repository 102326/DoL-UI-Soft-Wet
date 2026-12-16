import {connect} from '../sdk/connect'
import type {StoneFree,Region,Palette} from '../sdk/connect'
import { accents, preferences, type PreferenceStore } from './preferences'
import { material } from './material'
import { readingPreview, readingTokens } from './reading'
import { mountSettings } from './settings-entry'
import { mountEdge } from './edge'
import { overview } from './overview'
import { clothingShop } from './shop'
import { wardrobe } from './wardrobe'
import { roundView } from './round'
import css from './game.css?inline'
import characterCss from './overview.css?inline'
import shopCss from './shop.css?inline'
import sheetCss from './live-sheet.css?inline'
import wardrobeCss from './wardrobe.css?inline'
import roundCss from './round.css?inline'

declare const __NEXT_BUILD__: string
function attach(host:StoneFree, opener:HTMLButtonElement, nodes:Region, publish:(colors:Palette)=>void, store:PreferenceStore) {
  const {rail,caption,passages}=nodes
  const edgeSlot=document.createElement('div')
  edgeSlot.dataset.swNextTools=''
  // The native bar stacks at 300. A left-docked grip must still receive taps.
  edgeSlot.style.cssText='position:relative;z-index:301'
  const style=document.createElement('style')
  const undo:(()=>void)[]=[]
  function release(){
    for(const stop of undo.splice(0).reverse())stop()
    edgeSlot.remove()
    style.remove()
    rail.removeAttribute('data-sw-next')
    passages.removeAttribute('data-sw-next')
  }

  function native(action:'character'|'journal') {
    const labels=action==='character'?['CHARACTERISTICS','属性','屬性']:['JOURNAL','日志','日誌']
    const buttons=caption.querySelectorAll<HTMLButtonElement>(
      '#overlayButtons > button.link-internal.macro-button, #overlayButtons > .sidebarButtonSplit > button.link-internal.macro-button')
    const found=[...buttons].filter(b=>labels.includes(b.textContent.trim().toUpperCase()))
    const target=found[0]
    if(found.length===1 && target?.isConnected && !target.matches(':disabled,[aria-disabled=true]') &&
      !target.closest('[inert],[hidden]') && target.getClientRects().length)return target
  }

  try {
    document.body.append(edgeSlot)
    rail.dataset.swNext=''
    passages.dataset.swNext=''
    document.head.append(style)
    style.textContent=css+characterCss+shopCss+wardrobeCss+roundCss+sheetCss
    const railVars=document.createElement('style')
    const readingVars=document.createElement('style')
    document.head.append(railVars,readingVars)
    undo.push(()=>{railVars.remove();readingVars.remove()})
    undo.push(store.subscribe(['accent','glass','clarity','controls'],p=>{
      const m=material(p)
      railVars.textContent=`#ui-bar[data-sw-next],#passages[data-sw-next]{
        --swn-accent:${m['--sw-accent']}; --swn-button:${p.controls}%;
        --swn-density:${m['--sw-density']}; --swn-blur:${m['--sw-blur']};
      }`
    }))
    undo.push(store.subscribe(['accent'],p=>{
      publish({accent:accents[p.accent][1],surface:'#20232a',text:'#edf1f8'})
    }))
    undo.push(store.subscribe(['font','line','gap','controls'],p=>{
      readingVars.textContent=`#passages[data-sw-next]{${readingTokens(p)}}`
    }))
    // A stowed rail can still report a full-size entry beyond the viewport.
    // Resolve on dismissal so folding and scrolling while the sheet was open count.
    function returnTarget(){
      const rect=opener.getBoundingClientRect()
      if(!rail.classList.contains('stowed') && rect.width && rect.height &&
        opener.contains(document.elementFromPoint(rect.x+rect.width/2,rect.y+rect.height/2)))return opener
      return rail.querySelector<HTMLElement>('#ui-bar-toggle') ?? opener
    }
    const settings=mountSettings(host.createDialog,opener,store,{returnTarget,reading(panel){
      const current=passages.querySelectorAll<HTMLElement>(':scope > .passage:not(.passage-out)')
      const page=current[0]
      if(current.length===1 && page && page.getClientRects().length && !page.hasAttribute('data-swn-trial'))
        return readingPreview(page,panel)
    }})
    undo.push(settings)
    const storeView=clothingShop(host,passages)
    undo.push(storeView.leave)
    const closet=wardrobe(host,nodes)
    undo.push(closet.leave)
    const round=roundView(nodes,store,()=>edge.refresh())
    undo.push(round.leave)
    const view=overview(host,nodes,()=>edge.refresh(),()=>storeView.engaged() || closet.engaged() || round.engaged())
    undo.push(view.leave)
    const syncOverlay=()=>{
      edgeSlot.hidden=rail.classList.contains('gateBlur') ||
        !!document.querySelector('#ui-overlay.open') ||
        !!passages.querySelector('#customOverlayContainer')?.getClientRects().length
      view.refresh(edgeSlot.hidden)
    }
    const state=new MutationObserver(syncOverlay)
    const watch=()=>{
      state.disconnect()
      for(const node of [rail,document.getElementById('ui-overlay'),passages.querySelector('#customOverlayContainer')]){
        if(node)state.observe(node,{attributes:true,attributeFilter:['class','style','hidden','inert','data-swn-fitting']})
      }
      syncOverlay()
    }
    undo.push(()=>state.disconnect())
    const edge=mountEdge(host.createLayer,store,{
      anchor:opener,parent:edgeSlot,returnTarget,
      actions:{
        settings:settings.openFrom,
        character:()=>native('character')?.click(),
        journal:()=>native('journal')?.click()
      },
      available:key=>key==='settings'||((key==='character'||key==='journal') && !!native(key)),
      avoid:()=>({
        controls:[...document.querySelectorAll<HTMLElement>('#ui-bar button, #ui-bar[data-swn-overview] :is(#img,#stats), #passages :is(button,a,input,select,textarea)')],
        reading:[...passages.querySelectorAll<HTMLElement>('.passage > :is(p,h1,h2)')]
      })
    })
    undo.push(edge)
    return {dispose:release,leave(){state.disconnect();storeView.leave();closet.leave();round.leave();view.leave();settings.leave()},
      refresh(){watch();storeView.refresh();closet.refresh();round.refresh();edge.refresh()}}
  } catch(error){release();throw error}
}

const host=connect('SoftWetNext',__NEXT_BUILD__)
// A passage can replace every native root without starting a new UI session.
let session:PreferenceStore|undefined
if(host)host.registerInterface({
  id:'SoftWetNext',title:'Soft & Wet',
  entry:{id:'sw-next-settings',title:'界面设置'},
  mount:(button,nodes,publish)=>attach(host,button,nodes,publish,
    session ??= preferences(()=>localStorage,'soft-wet.next.game.v1'))
})
