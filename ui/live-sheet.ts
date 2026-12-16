import type {StoneFree} from '../sdk/connect'

// Product chrome for an existing widget. The owner, not the frame, decides
// whether Back means a native action (shop) or just a presentation change.
export function liveSheet(host:StoneFree,node:HTMLElement,title:string,back:string,request:()=>boolean){
  if(!host.presentSheet || node.hasAttribute('data-swn-sheet'))return
  const button=document.createElement('button')
  button.type='button'
  button.dataset.swnReturn=''
  button.textContent=back
  // A capture listener can release this sheet and open a new one on the
  // same node during a click. Retire the callback with the actual frame.
  let active=true
  function backRequest(){
    return active && button.parentElement===node && node.matches(':popover-open') && request()
  }
  button.onclick=backRequest
  node.dataset.swnSheet=''
  node.prepend(button)
  function clear(){
    active=false
    button.onclick=null
    button.remove()
    delete node.dataset.swnSheet
  }
  const frame=host.presentSheet(node,button,title,backRequest)
  if(!frame || frame.signal.aborted){clear();return}
  frame.signal.addEventListener('abort',clear,{once:true})
  return {button,...frame}
}
