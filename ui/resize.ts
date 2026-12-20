// A column switch or a changed inset can resize the very box we measured.
// Defer just the observer-driven writes. Initial layout and user actions
// still run synchronously, and a replaced view cancels any pending work.
export function resizeOnFrame(update:()=>void){
  let frame:number|undefined
  const observer=new ResizeObserver(()=>{
    frame??=requestAnimationFrame(()=>{
      frame=undefined
      update()
    })
  })
  return {
    observe:(target:Element)=>observer.observe(target),
    unobserve:(target:Element)=>observer.unobserve(target),
    disconnect(){
      observer.disconnect()
      if(frame!==undefined)cancelAnimationFrame(frame)
      frame=undefined
    }
  }
}
