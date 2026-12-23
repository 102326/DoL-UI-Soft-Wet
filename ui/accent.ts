// Use the player's color as long as it works for both signs of contrast.
// All themed controls use sRGB, including the pressed save button.
type RGB=[number,number,number]
const bytes=(hex:string)=>[1,3,5].map(i=>parseInt(hex.slice(i,i+2),16)) as RGB
const mix=(a:RGB,b:RGB,weight:number)=>a.map((v,i)=>Math.round(v*(1-weight)+b[i]!*weight)) as RGB
const linear=(channel:number)=>{
  const n=channel/255
  return n<=.04045?n/12.92:((n+.055)/1.055)**2.4
}
const light=([r,g,b]:RGB)=>.2126*linear(r)+.7152*linear(g)+.0722*linear(b)
const enough=(bright:RGB,dark:RGB)=>(light(bright)+.05)/(light(dark)+.05)>=4.55
const ink=bytes('#16181a')

export function readableAccent(hex:string,surface:string,text:string){
  const input=bytes(hex),base=bytes(surface),hover=mix(base,bytes(text),.13)
  for(let i=0;i<=100;i++){
    const color=mix(input,[255,255,255],i/100)
    if(enough(color,hover) && enough(color,mix(base,color,.23)) &&
       enough(mix(color,[0,0,0],.16),ink))
      return '#'+color.map(c=>c.toString(16).padStart(2,'0')).join('')
  }
  return '#ffffff'
}
