// One factory per feature. Call it before hiding the native entry or passing state.
export function ownedElement<T extends HTMLElement>(
  tag:`swn-${string}`,type:new()=>T,feature:string
){
  let warned=false
  return ():T|undefined=>{
    try{
      const registry=window.customElements
      if(!registry.get(tag)){
        try{registry.define(tag,type)}catch{ /* Read back even after a failed registration. */ }
      }
      if(registry.get(tag)===type){
        const node=document.createElement(tag)
        // Failed custom-element construction can return an unupgraded element.
        if(node instanceof type)return node
      }
    }catch{
      // Registry unavailable. Do not touch the host's entry.
    }
    if(!warned){
      warned=true
      console.warn('[SoftWetNext]',feature,tag,'组件注册或身份核验失败，保留原生入口')
    }
    return undefined
  }
}
