import type {StoneFree} from '../sdk/connect'

// Product chrome for an existing widget. The owner, not the frame, decides
// whether Back means a native action (shop) or just a presentation change.
export function liveSheet(host:StoneFree,node:HTMLElement,title:string,back:string,request:()=>boolean){
  if(!host.presentSheet || node.hasAttribute('data-swn-sheet'))return
  const button=document.createElement('button')
  button.type='button'
  button.dataset.swnReturn=''
  button.textContent=back
  button.onclick=request
  node.dataset.swnSheet=''
  node.prepend(button)
  function clear(){
    button.remove()
    delete node.dataset.swnSheet
  }
  const frame=host.presentSheet(node,button,title,request)
  if(!frame){clear();return}
  frame.signal.addEventListener('abort',clear,{once:true})
  return {button,...frame}
}
