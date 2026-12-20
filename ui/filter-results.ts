// Scroll only the native list. Use as much of the first result as fits
// without losing the query, including in a resized or panned viewport.
export function showFirstResult(area:HTMLElement,field:HTMLInputElement,first:Element){
  const win=area.ownerDocument.defaultView!
  const v=win.visualViewport
  const box=area.getBoundingClientRect(),r=field.getBoundingClientRect()
  const top=Math.max(box.top,v?.offsetTop??0)+6
  const bottom=Math.min(box.bottom,v?v.offsetTop+v.height:win.innerHeight)-6
  if(r.top<top || r.top>=bottom || bottom-top<r.height)return
  const row=first.getBoundingClientRect()
  if(!row.height || row.top<r.bottom)return
  const distance=Math.min(row.bottom-bottom,r.top-top)
  if(distance>0)area.scrollTop+=Math.ceil(distance)
}
