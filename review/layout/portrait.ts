// Three synthetic layers share a coordinate space. Reuse the workshop's
// original vectors; no game renderer or image capture is used.
const body = `<path d="M49 103l15 6-19 74q3 17-11 15-8-1-4-20zM151 103l-15 6 19 74q-3 17 11 15 8-1 4-20z" fill="#f2bf98"/>
  <use href="#trousers" fill="#566078"/><use href="#shoe" fill="#4a3734"/>
  <use href="#shirt" fill="#f6dbad"/><path d="M70 104h61m-62 9h64" stroke="#997651" stroke-width="3"/> `
export const fabrics=['#d18861','#437c87','#9c84ae','#8a9468','#6585b9'] as const
const coat=(color:string)=>`<use href="#jacket" fill="${color}"/>
  <use href="#jacket" fill="url(#lit)"/>
  <path d="M72 86l12 34-7 61m51-95-12 34 7 61M59 143l18 4m46 0 18-4" stroke="#ebcba4" fill="none"/>`
const head=`<use href="#scarfwrap" fill="#dbba7e"/><use href="#head" transform="translate(34 0) scale(.66)"/>`
const defs = new XMLSerializer().serializeToString(document.querySelector('svg defs')!)
const images = [body,head,...fabrics.map(coat)].map(layer=>{
  const source=`<svg xmlns="http://www.w3.org/2000/svg" width="600" height="972" viewBox="0 0 200 324">
    ${defs}<g stroke="#19212b" stroke-width="2" stroke-linejoin="round">${layer}</g></svg>`
  const image=new Image()
  image.src='data:image/svg+xml;charset=utf-8,'+encodeURIComponent(source)
  return image
})
const ready=Promise.all(images.map(image=>image.decode()))
export const formats=[
  {label:'常规立绘',width:200,height:324},
  {label:'宽幅立绘',width:360,height:336},
  {label:'三倍立绘',width:600,height:972}
] as const
let request=0
export async function paintPortrait(area:HTMLElement,index:number,fabric:number,hold?:Promise<void>) {
  const revision=++request
  delete area.dataset.drawn
  const {width,height}=formats[index]!
  await ready
  if(hold)await hold
  if(revision!==request || !area.isConnected)return
  const scale=Math.min(width/200,height/324)
  const parts=[images[0]!, images[fabric+2]!, images[1]!]
  area.querySelectorAll('canvas').forEach((canvas,i)=>{
    // Coat changes must not clear and resample the two unchanged layers.
    if(i!==1 && canvas.width===width && canvas.height===height)return
    canvas.width=width
    canvas.height=height
    const ctx=canvas.getContext('2d')!
    ctx.drawImage(parts[i]!, (width-200*scale)/2, (height-324*scale)/2,200*scale,324*scale)
  })
  area.dataset.drawn=String(revision)
}
