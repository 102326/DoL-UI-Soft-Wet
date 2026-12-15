import type {createDialog} from './dialog'
import {renderWidget, type GameWindow, type sidebar} from './dol'
import css from './panels.css?inline'

export interface PanelContent {
  /** Plain DOM for a code extension; abort listeners when this opening ends. */
  element: HTMLElement
  close():void
  signal:AbortSignal
}

export type PanelSpec = {id:string; title:string} & (
  {widget:string; render?:never} |
  {widget?:never; render(content:PanelContent):void}
)

export interface PanelHandle {
  open(origin?:HTMLElement):void
  dispose():void
}

export interface Palette {
  accent:string
  surface:string
  text:string
}

const neutral:Palette={accent:'#aad0eb',surface:'#23272e',text:'#edf0f5'}
const style=(node:HTMLElement, colors:Palette)=>{
  node.style.setProperty('--sf-accent',colors.accent)
  node.style.setProperty('--sf-surface',colors.surface)
  node.style.setProperty('--sf-text',colors.text)
}

export function panels(win:GameWindow, region:ReturnType<typeof sidebar>, createSurface:typeof createDialog) {
  let colors=neutral
  const views=new Set<()=>void>()
  function theme(value:Palette=neutral){
    if(![value.accent,value.surface,value.text].every(color=>typeof color==='string' && /^#[a-f0-9]{6}$/i.test(color)))
      throw Error('Invalid Stone Free palette')
    colors={...value}
    for(const apply of views)apply()
  }

  function registerPanel(spec:PanelSpec):PanelHandle {
    const {id,title}=spec
    if('widget' in spec ? typeof spec.widget!=='string'||!/^[a-zA-Z_][a-zA-Z0-9_]*$/.test(spec.widget)||'render' in spec
      : typeof spec.render!=='function')throw Error('Provide one Widget or a render function')
    let display:PanelHandle['open']|undefined
    const dispose=region.add({id,title,attach(button){
      button.style.cssText='display:block;box-sizing:border-box;width:calc(100% - 16px);min-height:44px;margin:6px auto;color:var(--sf-accent);border-radius:12px'
      let dialog:ReturnType<typeof createDialog>|undefined
      let session:AbortController|undefined
      let projected:HTMLElement|undefined
      const apply=()=>{
        style(button,colors)
        if(dialog)style(dialog.panel,colors)
        if(projected)style(projected,colors)
      }
      function clear(){
        const old=session
        session=undefined
        projected?.remove()
        projected=undefined
        dialog?.panel.replaceChildren()
        old?.abort()
      }
      function leave(){
        const old=dialog
        dialog=undefined
        try {old?.dispose()} finally {clear()}
      }
      function close(){dialog?.close()}
      function open(origin:HTMLElement=button){
        if(!button.isConnected || !origin.isConnected)return
        if(dialog?.panel.open){
          if(dialog.closing)dialog.show(origin)
          return
        }
        const surface=dialog??=createSurface(win.document,css,'sf-title',close,clear,{enterMs:115,exitMs:85,y:5})
        const doc=win.document
        const sheet=doc.createElement('section')
        const header=doc.createElement('header')
        const heading=doc.createElement('h2')
        heading.id='sf-title'
        heading.textContent=title
        const dismiss=doc.createElement('button')
        dismiss.type='button'
        dismiss.textContent='关闭'
        dismiss.autofocus=true
        header.append(heading,dismiss)
        const content=doc.createElement('div')
        content.className='sf-content'
        sheet.append(header,content)
        surface.panel.replaceChildren(sheet)
        const opening=session=new AbortController()
        const requestClose=()=>{if(session===opening)close()}
        dismiss.onclick=requestClose
        try {
          apply()
          surface.show(origin)
          // Explicit opens are the only render boundary. A reflow, theme change
          // or a new sidebar anchor must never replay a side-effectful macro.
          if(spec.widget!==undefined){
            const slot=doc.createElement('slot')
            content.append(slot)
            const root=surface.panel.getRootNode()
            if(!(root instanceof ShadowRoot))throw Error('Missing panel root')
            const area=projected=doc.createElement('div')
            area.dataset.sfWidget=id
            style(area,colors)
            root.host.append(area)
            renderWidget(win,area,spec.widget)
          }else spec.render({element:content,signal:opening.signal,close:requestClose})
        }catch{
          if(session===opening)leave()
          console.warn('[Stone Free] Panel failed:',id)
        }
      }
      const activate=()=>open()
      button.addEventListener('click',activate)
      display=open
      views.add(apply)
      apply()
      return {leave,dispose(){
        display=undefined
        views.delete(apply)
        button.removeEventListener('click',activate)
        leave()
      }}
    }})
    return {open(origin){display?.(origin)},dispose}
  }
  return {registerPanel,theme}
}
