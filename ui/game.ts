import {connect} from '../sdk/connect'
import type {StoneFree,Region,Palette} from '../sdk/connect'
import { accents, palettes, preferences, type PreferenceStore } from './preferences'
import { themeBinding } from './theme-binding'
import { material, materialFields } from './material'
import { readingFont, readingPreview, readingTokens } from './reading'
import { localFonts } from './local-font'
import { mountSettings } from './settings-entry'
import { mountEdge } from './edge'
import { overview } from './overview'
import { clothingShop } from './shop'
import { currentPassage } from './passage'
import { wardrobe } from './wardrobe'
import { roundView } from './round'
import { nativeOverlays } from './native-overlays'
import { optionalMod } from './optional-mod'
import type { AvoidTargets } from './placement'
import css from './game.css?inline'
import characterCss from './overview.css?inline'
import shopCss from './shop.css?inline'
import sheetCss from './live-sheet.css?inline'
import wardrobeCss from './wardrobe.css?inline'
import roundCss from './round.css?inline'
import overlayCss from './native-overlays.css?inline'
import mapleCss from './maplebirch.css?inline'
import cheatCss from './cheat.css?inline'
import deadwoodCss from './deadwood.css?inline'
import nativeControls from './native-controls.css?inline'
import partnerControls from './partner-controls.css?inline'

declare const __NEXT_BUILD__: string
interface PageAdapter {
  refresh():void
  leave():void
  engaged():boolean
  avoid?(targets:AvoidTargets):void
}

function attach(host:StoneFree, opener:HTMLButtonElement, nodes:Region, publish:(colors:Palette)=>void, store:PreferenceStore) {
  const {rail,passages}=nodes
  const edgeSlot=document.createElement('div')
  edgeSlot.dataset.swNextTools=''
  // The native bar stacks at 300. A left-docked grip must still receive taps.
  edgeSlot.style.cssText='position:relative;z-index:301'
  // Older hosts ignore the optional root and still mount isolated layers.
  const root=edgeSlot.appendChild(document.createElement('div')).attachShadow({mode:'open'})
  const style=document.createElement('style')
  const undo:(()=>void)[]=[]
  function release(){
    for(const stop of undo.splice(0).reverse())stop()
    edgeSlot.remove()
    style.remove()
    rail.removeAttribute('data-sw-next')
    passages.removeAttribute('data-sw-next')
  }

  try {
    document.body.append(edgeSlot)
    rail.dataset.swNext=''
    passages.dataset.swNext=''
    document.head.append(style)
    style.textContent=css+characterCss+shopCss+wardrobeCss+roundCss+sheetCss+overlayCss+mapleCss+cheatCss+deadwoodCss+nativeControls+partnerControls
    // Three integrations mount controls outside both game regions. Expose
    // the palette only to their own recognized surfaces, never to body.
    const binding=themeBinding(passages)
    undo.push(binding.dispose)
    const surfaces=['#ui-bar[data-sw-next]','#passages[data-sw-next]',binding.selector]
    if(optionalMod(window,'ModHub'))surfaces.push(
      'body > #modHubConfirmOverlay > .modhub-modal-dialog[data-swn-reload]',
      'body:has(#passages[data-swn-window=modloader] #modHubManagerToolsBtn[aria-controls=modHubManagerToolsMenu]) > #modHubManagerToolsMenu.modhub-manager-tools-menu[role=menu]')
    if(optionalMod(window,'maplebirch'))surfaces.push(
      'body > #MyConfig > #MyConfig_wrapper maplebirch-control-component > #maplebirch:has(> .content-container > textarea[ng-model="$ctrl.data.moduleText"][readonly])')
    if(optionalMod(window,'cheat extended'))surfaces.push(
      'body:has(#passages:is([data-swn-window=cheats],[data-swn-window=CEcheatMenu])) > #ui-dialog.open:has(> #ui-dialog-body > .CE-tab-sorter)')
    const railVars=document.createElement('style')
    const readingVars=document.createElement('style')
    const faceRule=document.createElement('style')
    document.head.append(railVars,readingVars,faceRule)
    undo.push(()=>{railVars.remove();readingVars.remove();faceRule.remove()})
    const fonts=localFonts(document,store,family=>{faceRule.textContent=readingFont(family)})
    undo.push(fonts.dispose)
    undo.push(store.subscribe([...materialFields,'controls'],p=>{
      const tokens=Object.entries(material(p)).map(([name,value])=>name+':'+value).join(';')
      railVars.textContent=`${surfaces.join(',')}{
        ${tokens}; --swn-action:${p.controls/100}rem; --swn-ink:var(--swn-text);
      }`
    }))
    undo.push(store.subscribe(['palette','accent'],p=>{
      const {surface,ink}=palettes[p.palette]
      publish({accent:accents[p.accent][1],surface,text:ink})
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
    const settings=mountSettings(host.createDialog,opener,store,{root,fonts,returnTarget,reading(panel){
      const page=currentPassage(passages)
      if(page && page.getClientRects().length && !page.hasAttribute('data-swn-trial'))
        return readingPreview(page,panel)
    }})
    undo.push(settings)
    const layoutChanged=()=>edge.refresh()
    const pages:PageAdapter[]=[
      clothingShop(host,nodes,layoutChanged),
      wardrobe(host,nodes),
      roundView(nodes,store,layoutChanged)
    ]
    for(const page of pages)undo.push(page.leave)
    const view=overview(host,nodes,layoutChanged,()=>pages.some(page=>page.engaged()))
    undo.push(view.leave)
    const overlays=nativeOverlays(nodes,blocked=>{
      edge.setBlocked(blocked)
      view.refresh(blocked)
    },host.onBack)
    undo.push(overlays.leave)
    const edge=mountEdge(host.createLayer,store,{
      anchor:opener,parent:edgeSlot,root,returnTarget,
      actions:{
        settings:settings.openFrom,
        character:origin=>overlays.open('character',origin),
        journal:origin=>overlays.open('journal',origin)
      },
      available:key=>key==='settings'||((key==='character'||key==='journal') && overlays.available(key)),
      avoid(){
        const targets:AvoidTargets={
          controls:[...rail.querySelectorAll('button'),
            ...passages.querySelectorAll<HTMLElement>(':is(button,a,input,select,textarea):not(.passage-out *)')],
          reading:[...passages.querySelectorAll<HTMLElement>('.passage:not(.passage-out) > :is(p,h1,h2)')]
        }
        view.avoid(targets)
        for(const page of pages)page.avoid?.(targets)
        return targets
      }
    })
    undo.push(edge)
    return {dispose:release,leave(){
      overlays.leave()
      for(const page of pages)page.leave()
      view.leave()
      settings.leave()
    },refresh(){
      overlays.watch()
      for(const page of pages)page.refresh()
      edge.refresh()
    }}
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
