// Plain pipes between native controls become anonymous grid cells. Collapse
// just those dividers to spaces. Keep the original Text nodes, their siblings
// and all game/extension controls in place, including during a redraw.
export function wardrobeActions(body:HTMLElement,outfits:HTMLElement){
  const hidden=new Map<Text,string>()
  const foreign='[data-sf-owner],[data-sw-owner]'
  const action='.wardrobe-action:not(.wardrobeItem)'
  const label='label:has(> :is(input[name=radiobutton-wardrobeoption],input[name=radiobutton-delete-outfit],input#checkbox-wardroberepeat,a.macro-link))'
  function clean(parent:HTMLElement,selector:string){
    if(parent.matches(foreign))return
    for(const node of parent.childNodes){
      if(!(node instanceof Text) || !/^\s*\|\s*$/.test(node.data))continue
      const before=node.previousElementSibling,after=node.nextElementSibling
      if(!before?.matches(selector) || before.matches(foreign) || !after || after.matches(foreign))continue
      if(!after.matches(selector+',br,#randomClothingConfigure'))continue
      hidden.set(node,node.data)
      node.data=' '
    }
  }
  function restore(node:Text,value:string){
    if(node.data===' ')node.data=value
    hidden.delete(node)
  }
  const changes=new MutationObserver(sync)
  function sync(){
    changes.disconnect()
    const list=body.querySelector<HTMLElement>(':scope > #wardrobeList')
    for(const [node,value] of hidden){
      const parent=node.parentElement
      if(!parent || (parent!==body && parent!==outfits && parent!==list) || parent.matches(foreign))restore(node,value)
      else if(node.data!==' ')hidden.delete(node)
    }
    clean(body,action)
    clean(outfits,label)
    if(list)clean(list,label+','+action)
    for(const el of [body,outfits,list])if(el)changes.observe(el,{childList:true})
  }
  sync()
  return ()=>{
    changes.disconnect()
    for(const [node,value] of hidden)restore(node,value)
  }
}
