// Thalia keeps dismissed notices in #passages with a zero-sized box.
// During an achievement notification its own close target can sit exactly
// over the window's close target. Leave both original controls in place.
export function noticeRoom(passages:HTMLElement,panel:HTMLElement){
  const win=passages.ownerDocument.defaultView!
  const key='--swn-notice-room'
  let notices:HTMLElement[]=[]
  let frame=0
  const observed=new ResizeObserver(schedule)
  const changed=new MutationObserver(schedule)
  function schedule(){
    if(!frame)frame=win.requestAnimationFrame(measure)
  }
  function measure(){
    frame=0
    if(!panel.isConnected || !passages.dataset.swnWindow)return
    const bounds=panel.getBoundingClientRect()
    let end=0
    for(const el of notices){
      if(el.parentElement!==passages || !el.matches('.feat.feat-overlay[id^="feat-"]') ||
         el.matches('[hidden],.hidden,[inert],[aria-hidden=true],[data-sw-owner],[data-sf-owner]') ||
         !el.querySelector(':scope > .closeFeat[id^="closeFeat-"]'))continue
      const r=el.getBoundingClientRect()
      if(!r.width || !r.height || r.bottom<=0 || r.right<=bounds.left || r.left>=bounds.right ||
         r.top>win.innerHeight/2 || getComputedStyle(el).visibility!=='visible')continue
      end=Math.max(end,r.bottom)
    }
    const value=end?Math.ceil(end+6)+'px':''
    if(panel.style.getPropertyValue(key)!==value)panel.style.setProperty(key,value)
  }
  function clear(){
    observed.disconnect()
    changed.disconnect()
    win.removeEventListener('resize',schedule)
    if(frame)win.cancelAnimationFrame(frame)
    frame=0
    notices=[]
    panel.style.removeProperty(key)
  }
  function refresh(){
    clear()
    notices=[...passages.querySelectorAll<HTMLElement>(':scope > .feat.feat-overlay[id^="feat-"]')]
    if(!notices.length)return
    for(const item of notices){
      observed.observe(item)
      changed.observe(item,{attributes:true,attributeFilter:['style','class','hidden','aria-hidden','inert','data-sf-owner','data-sw-owner']})
    }
    win.addEventListener('resize',schedule)
    schedule()
  }
  return {refresh,clear}
}
