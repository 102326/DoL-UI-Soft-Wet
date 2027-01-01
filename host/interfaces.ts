import { type Attachment,type GameWindow,type Region,type sidebar } from './dol'
import type { Palette,panels,PanelHandle } from './panels'

export interface InterfaceSpec {
  id:string
  title:string
  entry:{id:string;title:string}
  mount(button:HTMLButtonElement,nodes:Region,publish:(theme:Palette)=>void):Attachment
}

const key='stone-free.next.interface'
const native='native'

// Registration is independent of the loader order. Only one product may publish
// a palette. New choices apply on reload, never by tearing down a live form.
export function interfaces(win:GameWindow, region:ReturnType<typeof sidebar>, tools:ReturnType<typeof panels>){
  const products=new Map<string,InterfaceSpec>()
  let active:InterfaceSpec|undefined
  let remove:(()=>void)|undefined
  let mounted:HTMLButtonElement|undefined
  let picker:PanelHandle|undefined
  let preference:string|null=null
  try{preference=win.localStorage.getItem(key)}catch{ /* storage is optional */ }
  function reconcile(){
    const selected=preference!==null ? products.get(preference)
      : products.size===1 ? products.values().next().value : undefined
    if(active!==selected){
      remove?.()
      remove=undefined
      active=selected
      if(selected){
        remove=region.add({...selected.entry,attach(button,nodes){
          let live=true
          const reset=()=>{
            live=false
            button.removeAttribute('data-sf-sole-interface')
            if(mounted===button)mounted=undefined
            tools.theme()
          }
          try {
            const owner=selected.mount(button,nodes,value=>{
              if(live && active===selected)tools.theme(value)
            })
            mounted=button
            button.toggleAttribute('data-sf-sole-interface',products.size===1)
            return {refresh:()=>owner.refresh?.(),leave:()=>owner.leave?.(),
              dispose(){reset();owner.dispose()}}
          }catch(error){reset();throw error}
        }})
      }
    }
    mounted?.toggleAttribute('data-sf-sole-interface',products.size===1)
    if(!products.size){
      picker?.dispose()
      picker=undefined
    }else picker??=tools.registerPanel({id:'sf-choose',title:'选择主界面',render({element}){
      const doc=element.ownerDocument
      const list=doc.createElement('select')
      list.setAttribute('aria-label','主界面')
      list.add(new Option('原版',native))
      for(const item of products.values())list.add(new Option(item.title,item.id))
      list.value=active?.id ?? native
      const note=doc.createElement('p')
      note.setAttribute('role','status')
      note.textContent='切换界面需要重新载入。请先自行保存游戏进度。'
      const save=doc.createElement('button')
      save.type='button'
      save.textContent='下次启动生效'
      save.onclick=()=>{
        if(list.value!==native && !products.has(list.value))return
        try{
          win.localStorage.setItem(key,list.value)
          note.textContent='已保存界面选择。重新载入会丢失未保存的游戏进度。'
          if(!reload.isConnected)element.append(reload)
        }catch{note.textContent='无法保存，当前界面保持不变。'}
      }
      const reload=doc.createElement('button')
      reload.type='button'
      reload.textContent='已保留进度，立即重载'
      reload.onclick=()=>win.location.reload()
      list.onchange=()=>reload.remove()
      element.append(list,note,save)
    }})
  }
  return (item:InterfaceSpec)=>{
    if(!item.id || item.id===native || products.has(item.id))throw Error('Invalid or duplicate interface')
    products.set(item.id,item)
    try{reconcile()}catch(error){
      products.delete(item.id)
      reconcile()
      throw error
    }
    return ()=>{
      if(products.get(item.id)!==item)return
      products.delete(item.id)
      reconcile()
    }
  }
}
