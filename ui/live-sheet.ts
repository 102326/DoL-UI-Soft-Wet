import type {StoneFree} from '../sdk/connect'

const slide={enterMs:156,exitMs:94,y:18,opacity:.58}

// The original Back action may destroy the entire department synchronously.
// Only its non-interactive rim survives. Never retain a native control, copy
// a canvas or delay returning focus to the list for an exit animation.
export function sheetMotion(host:StoneFree){
  const track=host.surfaceMotion?.(document.body)
  let surface:HTMLElement|undefined
  let rim:HTMLElement|undefined
  function remove(){
    rim?.remove()
    rim=undefined
  }
  function stop(){
    track?.stop()
    surface=undefined
    remove()
  }
  return {
    stop,
    enter(node:HTMLElement,animate:boolean){
      if(!track)return
      if(!animate)stop()
      if(rim)track.retarget(rim,node)
      remove()
      surface=node
      if(animate)track.to(node,true,slide)
    },
    retire(node:HTMLElement){
      if(node===surface)stop()
    },
    exit(node:HTMLElement,height:number){
      if(!track || surface!==node || !height)return
      surface=undefined
      rim=document.createElement('div')
      rim.dataset.swnRim=''
      rim.setAttribute('aria-hidden','true')
      rim.style.pointerEvents='none'
      rim.style.height=height+'px'
      document.body.append(rim)
      track.retarget(node,rim)
      track.to(rim,false,slide,remove)
    }
  }
}

// Product chrome for an existing widget. The owner, not the frame, decides
// whether Back means a native action (shop) or just a presentation change.
export function liveSheet(host:StoneFree,node:HTMLElement,title:string,back:string,request:()=>boolean,
    motion:ReturnType<typeof sheetMotion>,animate=true){
  if(!host.presentSheet || node.hasAttribute('data-swn-sheet'))return
  const button=document.createElement('button')
  button.type='button'
  button.dataset.swnReturn=''
  button.textContent=back
  // A capture listener can release this sheet and open a new one on the
  // same node during a click. Retire the callback with the actual frame.
  let active=true
  let returning=false
  function backRequest(){
    if(!active || returning || button.parentElement!==node || !node.matches(':popover-open'))return false
    const height=node.offsetHeight
    returning=true
    try{
      const accepted=request()
      if(accepted && !node.matches(':popover-open'))motion.exit(node,height)
      return accepted
    }finally{
      returning=false
      if(!active)motion.retire(node)
    }
  }
  button.onclick=backRequest
  node.dataset.swnSheet=''
  node.prepend(button)
  function clear(){
    active=false
    if(!returning)motion.retire(node)
    button.onclick=null
    button.remove()
    delete node.dataset.swnSheet
  }
  const frame=host.presentSheet(node,button,title,backRequest)
  if(!frame || frame.signal.aborted){clear();return}
  frame.signal.addEventListener('abort',clear,{once:true})
  motion.enter(node,animate)
  return {button,...frame}
}
