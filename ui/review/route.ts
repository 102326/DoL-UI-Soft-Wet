// Optional offline reader exercise. The production entry is game.ts.
import {createApp} from 'vue'
import type {createDialog} from '../../host/dialog'
import type {PreferenceStore} from '../preferences'
import Route from './Route.vue'
import css from './route.css?inline'

export function mountRoutes(dialog:typeof createDialog,root:ShadowRoot,button:HTMLButtonElement,
    store:PreferenceStore,settings:(from:HTMLElement)=>void){
  let plan={point:'0',mode:'步行',returning:false}
  let app:ReturnType<typeof createApp>|undefined
  const surface=dialog(button.ownerDocument,css,'route-title',close,unmount,{enterMs:0,exitMs:0},root)
  surface.panel.classList.add('route')
  const slot=surface.panel.appendChild(document.createElement('div'))
  function unmount(){
    app?.unmount()
    app=undefined
  }
  function close(){surface.close()}
  function open(){
    if(app)return
    app=createApp(Route,{panel:surface.panel,store,settings,initial:plan,onClose:close,
      onSave(next:typeof plan){plan=next;close()}})
    app.mount(slot)
    surface.show(button)
  }
  button.addEventListener('click',open)
  return ()=>{
    button.removeEventListener('click',open)
    surface.dispose()
  }
}
