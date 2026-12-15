export const names={global:'全局',rail:'侧栏',reading:'正文',closet:'衣柜',shop:'服装店',wear:'衣柜 · 穿上',buy:'服装店 · 购买'}
export const fields={base:'底色',ink:'文字',accent:'强调色',trim:'点缀色',normal:'常态',hover:'悬停',pressed:'按下'}
export type Area=keyof typeof names
export type Field=keyof typeof fields
export type Palette=Partial<Record<Field,string>>
export type Draft={preset:number, local:Partial<Record<Area,Palette>>}
export const presets=[
 ['墨线','#191b1f','#e5e7eb','#92c8fa','#c3cbd9'],
 ['松间','#19221f','#e2ede5','#8fd9b7','#e7ce94'],
 ['暮紫','#211e29','#ede5f6','#c5b0fa','#ebaec8'],
 ['黑金','#191815','#f3ecdd','#eac175','#c5b29d'],
 ['赤夜','#241c20','#f4e5df','#f59788','#d3af8a'],
 ['极简','#191a1b','#eaeaea','#d5d6d7','#adafb2']
] as const
export const initial=():Draft=>({preset:0,local:{}})
export const parent=(area:Area):Area=>area==='wear'?'closet':area==='buy'?'shop':'global'
export const isAction=(area:Area)=>area==='wear'||area==='buy'
export const swatches=['#191b1f','#30343f','#e7e9f0','#92c8fa','#8fd9b7','#c5b0fa','#f0c183','#f59788']
const rgb=(s:string)=>[1,3,5].map(i=>parseInt(s.slice(i,i+2),16))
function mix(a:string,b:string,k:number){
 const dest=rgb(b)
 return '#'+rgb(a).map((v,i)=>Math.round(v*(1-k)+dest[i]!*k).toString(16).padStart(2,'0')).join('')
}
function light(s:string){
 return rgb(s).reduce((total,v,i)=>{
  const c=v/255
  return total+[.2126,.7152,.0722][i]!*(c<=.04045?c/12.92:((c+.055)/1.055)**2.4)
 },0)
}
export function contrast(a:string,b:string){
 const x=light(a)+.05,y=light(b)+.05
 return Math.max(x/y,y/x)
}
function best(bg:string){
 return contrast(bg,'#ffffff')>contrast(bg,'#000000')?'#ffffff':'#000000'
}
function readable(bg:string,color:string){
 if(contrast(bg,color)>=4.5)return color
 const end=best(bg)
 for(let i=1;i<=20;i++){
  const c=mix(color,end,i/20)
  if(contrast(bg,c)>=4.5)return c
 }
 return end
}
export function surface(d:Draft,area:Area){
 const [,base,ink,accent,trim]=presets[d.preset]??presets[0]
 const a:Record<"base"|"ink"|"accent"|"trim",string>={base,ink,accent,trim,...d.local.global}
 if(area!=='global'){
  a.base=mix(a.base,'#ffffff',area==='reading'?0:area==='rail'?.025:.05)
  Object.assign(a,d.local[area])
 }
 const actual={base:a.base,ink:readable(a.base,a.ink),accent:readable(a.base,a.accent),trim:readable(a.base,a.trim)}
 const muted=readable(a.base,mix(a.base,actual.ink,.68))
 return {raw:a,actual,style:{'--base':a.base,'--ink':actual.ink,'--accent':actual.accent,'--trim':actual.trim,'--muted':muted}}
}
export function action(d:Draft,area:Area){
 const a=surface(d,parent(area)).raw
 const local=d.local[area]
 const normal=local?.normal??a.accent
 const raw={normal,hover:local?.hover??mix(normal,'#ffffff',.18),pressed:local?.pressed??mix(normal,'#000000',.22)}
 const style:Record<string,string>={}
 for(const [key,c] of Object.entries(raw)){
  style['--'+key]=c
  style['--'+key+'Text']=readable(c,'#10141a')
 }
 return {raw,actual:raw,style}
}
export const key='softwet.study.themeC.1'
export function load():Draft{
 try{
  const value=JSON.parse(localStorage.getItem(key)??'null')
  if(!value||!Number.isInteger(value.preset)||!presets[value.preset])return initial()
  const d=initial();d.preset=value.preset
  for(const a of Object.keys(names) as Area[]){
   const fields=isAction(a)?['normal','hover','pressed']:['base','ink','accent','trim']
   for(const f of fields as Field[]){
    const c=value.local?.[a]?.[f]
    if(typeof c==='string'&&/^#[a-f0-9]{6}$/i.test(c))(d.local[a]??={})[f]=c
   }
  }
  return d
 }catch{return initial()}
}
