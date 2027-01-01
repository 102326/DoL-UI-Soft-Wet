import {bedroomDoor} from './bedroom'
import {commands} from './commands'
import commandCss from './commands.css?inline'
import {immersion} from './immersion'
import readingCss from './immersion.css?inline'
import {readingDrawer} from './reading-drawer'
import {readingPosition} from './reading-position'
import {readingCue} from './reading-cue'
import {connect} from '../sdk/connect'
import type {StoneFree,Region,Palette} from '../sdk/connect'
import { palettes, preferences, type PreferenceStore } from './preferences'
import { themeBinding } from './theme-binding'
import { accentValue, material, materialFields } from './material'
import { columnRule, readingArea, readingFont, readingPreview, readingTokens } from './reading'
import {formDividers} from './form-dividers'
import { localFonts } from './local-font'
import { mountSettings } from './settings-entry'
import { mountEdge } from './edge'
import { overview } from './overview'
import { weatherPanel } from './weather'
import { clothingShop } from './shop'
import { currentPassage } from './passage'
import { feedback } from './feedback'
import { wardrobe } from './wardrobe'
import { roundView } from './round'
import { nativeOverlays } from './native-overlays'
import type { AvoidTargets } from './placement'
import css from './game.css?inline'
import characterCss from './overview.css?inline'
import shopCss from './shop.css?inline'
import catalogCss from './shop-catalog.css?inline'
import sheetCss from './live-sheet.css?inline'
import wardrobeCss from './wardrobe.css?inline'
import shelfCss from './wardrobe-shelf.css?inline'
import wardrobeActionsCss from './wardrobe-actions.css?inline'
import roundCss from './round.css?inline'
import toneCss from './round-tone.css?inline'
import savesCss from './save-cards.css?inline'
import overlayCss from './native-overlays.css?inline'
import nativeControls from './native-controls.css?inline'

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
  const undo:(()=>void)[]=[
    ()=>passages.removeAttribute('data-sw-next'),
    ()=>rail.removeAttribute('data-sw-next'),
    ()=>style.remove(),
    ()=>edgeSlot.remove()
  ]
  // Document shortcuts see the shadow host instead of the input. Keep keys
  // in our own dialogs, after their handlers, without cancelling native typing.
  const dialogKey=(event:Event)=>{
    if(event.composedPath().some(n=>n instanceof HTMLDialogElement))event.stopPropagation()
  }
  function unwind(){
    const failures:unknown[]=[]
    for(const stop of undo.splice(0).reverse()){
      try {stop()} catch(error){failures.push(error)}
    }
    return failures
  }
  function release(){
    const errors=unwind()
    if(errors.length)reportFailure(new AggregateError(errors,'SoftWetNext cleanup failed'))
  }
  function reportFailure(error:AggregateError):never{
    // Host 0.1.7 catches entry failures and only reports the entry id.
    console.warn(error)
    throw error
  }

  try {
    for(const key of ['keydown','keypress','keyup']){
      undo.push(()=>root.removeEventListener(key,dialogKey))
      root.addEventListener(key,dialogKey)
    }
    document.body.append(edgeSlot)
    rail.dataset.swNext=''
    passages.dataset.swNext=''
    document.head.append(style)
    style.textContent=css+characterCss+nativeControls+readingCss
    const binding=themeBinding(passages)
    undo.push(binding.dispose)
    const surfaces=['#ui-bar[data-sw-next]','#passages[data-sw-next]',binding.selector]
    const railVars=document.createElement('style')
    const readingVars=document.createElement('style')
    const faceRule=document.createElement('style')
    for(const rule of [railVars,readingVars,faceRule])undo.push(()=>rule.remove())
    document.head.append(railVars,readingVars,faceRule)
    const prose=readingArea()
    undo.push(prose.leave)
    const dividers=formDividers()
    undo.push(dividers.leave)
    const history=readingDrawer(host,store,passages,root)
    undo.push(history.dispose)
    let reader:ReturnType<typeof immersion>|undefined
    const cue=readingCue(passages,root)
    const position=readingPosition(passages,()=>{history.reset();reader?.end()},cue)
    undo.push(position.dispose)
    const fonts=localFonts(document,store,family=>{faceRule.textContent=readingFont(family)})
    undo.push(fonts.dispose)
    undo.push(store.subscribe([...materialFields,'controls'],p=>{
      const tokens=Object.entries(material(p)).map(([name,value])=>name+':'+value).join(';')
      railVars.textContent=`${surfaces.join(',')}{
        ${tokens}; --swn-action:${p.controls/100}rem; --swn-ink:var(--swn-text);
      }`
    }))
    undo.push(store.subscribe(['palette','accent','customColor'],p=>{
      const {surface,ink}=palettes[p.palette]
      publish({accent:accentValue(p),surface,text:ink})
    }))
    undo.push(store.subscribe(['font','line','gap','controls','column','choiceAlign'],p=>{
      readingVars.textContent=`#passages[data-sw-next]{${readingTokens(p)}}`+columnRule(p)
    }))
    // A stowed rail can still report a full-size entry beyond the viewport.
    // Resolve on dismissal so folding and scrolling while the sheet was open count.
    function returnTarget(){
      const rect=opener.getBoundingClientRect()
      if(!rail.classList.contains('stowed') && rect.width && rect.height &&
        opener.contains(document.elementFromPoint(rect.x+rect.width/2,rect.y+rect.height/2)))return opener
      return rail.querySelector<HTMLElement>('#ui-bar-toggle') ?? opener
    }
    const layoutChanged=()=>edge.refresh()
    const pages=new Set<PageAdapter>()
    const view=overview(host,nodes,layoutChanged,()=>[...pages].some(page=>page.engaged()))
    undo.push(view.leave)
    const climate=weatherPanel(host,nodes,store,root,view.watchSky)
    undo.push(climate.dispose)
    const settings=mountSettings(host.createDialog,opener,store,{root,fonts,returnTarget,weather:climate.preview,
      report:()=>({
        ...feedback(passages,store.read(),__NEXT_BUILD__,host.version,climate.preview.legacy),
        revealPicker:opener.matches('[data-sf-sole-interface]:not([data-swn-revealed])')?()=>{
          opener.toggleAttribute('data-swn-revealed',true)
          return !!rail.querySelector<HTMLElement>('#sf-choose')?.getClientRects().length
        }:undefined
      }),
      reading(panel){
      const page=currentPassage(passages)
      if(page && page.getClientRects().length && !page.hasAttribute('data-swn-trial'))
        return readingPreview(page,panel)
    }})
    undo.push(settings,()=>opener.removeAttribute('data-swn-revealed'))
    let overlays:ReturnType<typeof nativeOverlays>|undefined
    let ready=false
    let covered=false
    function updateTools(){
      const hide=covered || !!reader?.active
      edge.setBlocked(hide)
      view.refresh(hide)
      if(ready)climate.refresh()
    }
    function cover(blocked:boolean){
      covered=blocked
      reader?.mask(blocked)
      updateTools()
    }
    const edge=mountEdge(host.createLayer,store,{
      anchor:opener,parent:edgeSlot,root,returnTarget,
      region:nodes,onBack:host.onBack,windowChanged:climate.refresh,
      offer(key){
        if(key==='settings')return {run:settings.openFrom}
        if(!ready || covered || reader?.active || root.querySelector(':modal'))return
        if(key==='wardrobe' || key==='mirror')return bedroomDoor(passages,key)
        if(key==='history')return history.available()?{run:history.open}:undefined
        if(key==='immersion')return reader?.available()?{run:reader.open}:undefined
        const client=overlays
        const choice=client?.offer(key)
        if(choice)return {target:choice.target,run:origin=>{if(client===overlays)choice.run(origin)}}
      },
      avoid(){
        const targets:AvoidTargets={
          folded:rail.matches('.stowed')?[...rail.querySelectorAll<HTMLElement>('#story-caption > #mobileStats,#ui-bar-toggle')]:undefined,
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
    reader=immersion(host,nodes,store,root,history,updateTools,cue)
    undo.push(reader.dispose)
    // A setting owns the adapter and its CSS. A passage change leaves the
    // current page, while disabling also drops the adapter itself.
    function rules(name:string,source:string){
      const node=document.createElement('style')
      node.dataset.swnModule=name
      node.textContent=source
      undo.push(()=>node.remove())
      return (on:boolean)=>{if(on)document.head.append(node);else node.remove()}
    }
    function enable(key:'shopEnabled'|'wardrobeEnabled'|'roundEnabled'|'choicesEnabled',source:string,create:()=>PageAdapter){
      let page:PageAdapter|undefined
      const style=rules(key,source)
      function stop(){
        if(page){pages.delete(page);page.leave();page=undefined}
      }
      undo.push(stop)
      undo.push(store.subscribe([key],p=>{
        stop()
        style(p[key])
        if(p[key]){
          page=create()
          pages.add(page)
          if(ready)page.refresh()
        }
        if(ready)edge.refresh()
      }))
    }
    enable('shopEnabled',shopCss+catalogCss,()=>clothingShop(host,nodes,layoutChanged,root,store))
    undo.push(store.subscribe(['shopEnabled'],p=>{
      if(ready)dividers.refresh(currentPassage(passages),p.shopEnabled)
    }))
    enable('wardrobeEnabled',wardrobeCss+shelfCss+wardrobeActionsCss,()=>wardrobe(host,nodes))
    enable('roundEnabled',roundCss+toneCss,()=>roundView(nodes,store,layoutChanged))
    enable('choicesEnabled',commandCss,()=>commands(passages))
    // Optional packages style their own actions. Expose only the saved switch.
    undo.push(()=>passages.removeAttribute('data-sw-next-commands'))
    undo.push(store.subscribe(['choicesEnabled'],p=>{
      passages.toggleAttribute('data-sw-next-commands',p.choicesEnabled)
    }))
    const sheet=rules('sheet',sheetCss)
    undo.push(store.subscribe(['shopEnabled','wardrobeEnabled'],p=>sheet(p.shopEnabled || p.wardrobeEnabled)))
    const overlay=rules('overlaysEnabled',overlayCss+savesCss)
    undo.push(()=>overlays?.leave())
    undo.push(store.subscribe(['overlaysEnabled'],p=>{
      overlays?.leave()
      overlays=undefined
      overlay(p.overlaysEnabled)
      if(p.overlaysEnabled)overlays=nativeOverlays(nodes,cover,climate.refresh)
      passages.toggleAttribute('data-swn-native-only',!overlays)
      if(ready){
        if(overlays)overlays.watch()
        else cover(false)
        edge.refresh()
      }
    }))
    undo.push(()=>passages.removeAttribute('data-swn-native-only'))
    undo.push(store.subscribe(['glass','weatherMode','weatherStrength','rainFlow'],()=>{if(ready)climate.refresh()}))
    undo.push(store.subscribe(['compactStats'],p=>rail.toggleAttribute('data-swn-compact',p.compactStats)))
    undo.push(()=>rail.removeAttribute('data-swn-compact'))
    return {dispose:release,leave(){
      ready=false
      reader?.leave()
      history.leave(position.sessionReady())
      position.leave()
      dividers.leave()
      prose.leave()
      overlays?.leave()
      for(const page of pages)page.leave()
      view.leave()
      settings.leave()
      edge.leave()
    },refresh(){
      const page=currentPassage(passages)
      prose.refresh(page)
      dividers.refresh(page,store.read().shopEnabled)
      history.refresh(page)
      reader?.refresh(page)
      position.refresh(page)
      ready=true
      if(overlays)overlays.watch()
      else cover(false)
      for(const page of pages)page.refresh()
      climate.refresh()
      edge.refresh()
    }}
  } catch(error){
    const errors=unwind()
    if(errors.length)reportFailure(new AggregateError([error,...errors],'SoftWetNext mount and cleanup failed',{cause:error}))
    throw error
  }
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
