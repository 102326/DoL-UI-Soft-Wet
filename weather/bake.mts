// Maintainer tool only. Paint the four seamless ribbons once, offline.
// The browser which runs the game never executes this file.
import {chromium} from 'playwright'
import {mkdir,writeFile} from 'node:fs/promises'
import {createHash} from 'node:crypto'
import {resolve} from 'node:path'

function render(){
  let seed=0x582e1673
  function random(){
    seed=(Math.imul(seed,1664525)+1013904223)>>>0
    return seed/4294967296
  }
  const canvas=document.createElement('canvas')
  const w=canvas.width=256,h=canvas.height=1024
  const ctx=canvas.getContext('2d',{willReadFrequently:true})!
  const result:Record<string,string>={}
  const tau=2*Math.PI
  function store(name:string){
    result[name]=canvas.toDataURL('image/webp',.89).split(',')[1]!
    ctx.clearRect(0,0,w,h)
  }
  function repeat(x:number,y:number,paint:()=>void){
    for(const shift of [-h,0,h]){
      if(y+shift< -180 || y+shift>h+180)continue
      ctx.save()
      ctx.translate(x,y+shift)
      paint()
      ctx.restore()
    }
  }
  // Smooth value noise with a wrapped vertical lattice prevents a visible
  // join even when the strip scrolls by exactly one tile.
  function field(rows:number){
    const z=Array.from({length:rows},()=>Array.from({length:rows+12},random))
    const ease=(v:number)=>v*v*(3-2*v)
    const mix=(a:number,b:number,t:number)=>a+(b-a)*t
    return (x:number,y:number)=>{
      const u=Math.abs(x)*rows,v=(y+2*h)%h*rows/h
      const i=Math.floor(u),j=Math.floor(v)
      const row=z[j]!,next=z[(j+1)%rows]!
      const ratio=ease(u-i)
      return mix(mix(row[i]!,row[i+1]!,ratio),mix(next[i]!,next[i+1]!,ratio),ease(v-j))
    }
  }
  function cloud(strength:number,rgb:number[]){
    const texture=ctx.createImageData(w,h)
    const layers=[3,7,13,29,61,137].map(field)
    const large=field(4)
    for(let y=0;y<h;y++)for(let x=0;x<w;x++){
      const a=x/h
      const dx=large(a+.12,y+37)*.1,dy=large(a+.45,y-83)*140
      let n=0
      for(const [i,f] of layers.entries())n+=f(a+dx,y+dy)*.49**i
      const d=(y*w+x)*4
      texture.data[d]=rgb[0]!+n*22
      texture.data[d+1]=rgb[1]!+n*20
      texture.data[d+2]=rgb[2]!+n*17
      texture.data[d+3]=Math.max(0,n-.24)*strength
    }
    ctx.putImageData(texture,0,0)
  }

  cloud(49,[90,126,166])
  for(let i=0;i<345;i++){
    const x=random()*w,y=random()*h,depth=random()**2
    const len=12+75*depth+random()*34,width=.42+depth*1.9
    const opacity=.22+random()*.56,tilt=.12+random()*.09
    repeat(x,y,()=>{
      ctx.rotate(tilt)
      const light=ctx.createLinearGradient(0,-len,0,1)
      light.addColorStop(0,'rgba(138,190,230,0)')
      light.addColorStop(.78,'rgba(157,204,249,'+opacity*.65+')')
      light.addColorStop(.98,'rgba(222,244,255,'+opacity+')')
      light.addColorStop(1,'rgba(170,212,249,0)')
      ctx.fillStyle=light
      ctx.beginPath()
      ctx.moveTo(0,-len)
      ctx.lineTo(-width*.5,-2)
      ctx.quadraticCurveTo(0,2,width*.5,-2)
      ctx.fill()
    })
  }
  // The side of the glass can be just 39 CSS pixels wide with the
  // strongest part of its mask in the first 10. Give that strip a few
  // legible drops and slanted highlights, leaving the reading area clear.
  const afterRain=seed
  for(const side of [0,1]){
    for(let i=0;i<74;i++){
      const inset=3+random()**1.4*42
      const x=side?w-inset:inset,y=h*random()
      const depth=random()**2,len=15+depth*78,width=1.4+depth*2.9
      const tilt=.14+random()*.09,light=.5+random()*.48
      repeat(x,y,()=>{
        ctx.rotate(tilt)
        const streak=ctx.createLinearGradient(0,-len,0,0)
        streak.addColorStop(0,'rgba(144,195,240,0)')
        streak.addColorStop(.74,'rgba(160,208,247,'+light*.56+')')
        streak.addColorStop(1,'rgba(225,248,255,'+light+')')
        ctx.fillStyle=streak
        ctx.beginPath();ctx.moveTo(0,-len);ctx.lineTo(width*.5,-1)
        ctx.quadraticCurveTo(0,width*.68,-width*.5,-1);ctx.fill()
      })
    }
    for(let i=0;i<51;i++){
      const r=1.6+random()**2*5.9
      const inset=r+random()**1.5*31,x=side?w-inset:inset
      const aspect=1.1+random()*.7,y=h*random()
      repeat(x,y,()=>{
        ctx.scale(1,aspect)
        const glass=ctx.createLinearGradient(0,-r,0,r)
        glass.addColorStop(0,'rgba(186,223,255,.65)')
        glass.addColorStop(.42,'rgba(15,43,78,.83)')
        glass.addColorStop(.74,'rgba(101,178,225,.55)')
        glass.addColorStop(1,'rgba(223,245,255,.99)')
        ctx.fillStyle=glass
        ctx.beginPath();ctx.arc(0,0,r,0,tau);ctx.fill()
        ctx.fillStyle='#e0f6ff'
        ctx.beginPath();ctx.arc(-.28*r,-.38*r,r*.27,0,tau);ctx.fill()
      })
    }
  }
  seed=afterRain
  store('rain')

  cloud(47,[116,152,186])
  for(let i=0;i<420;i++){
    const x=random()*w,y=random()*h,r=.5+random()**3*6,a=.36+random()*.61
    const star=i%13===0 && r>3,angle=random()*tau
    repeat(x,y,()=>{
      ctx.rotate(angle)
      const glow=ctx.createRadialGradient(0,0,0,0,0,r*2)
      glow.addColorStop(0,'rgba(242,252,255,'+a+')')
      glow.addColorStop(star ? .25 : .41,'rgba(196,225,255,'+a*(star ? .3 : .76)+')')
      glow.addColorStop(1,'rgba(164,207,250,0)')
      ctx.fillStyle=glow
      ctx.fillRect(-2*r,-2*r,4*r,4*r)
      if(!star)return
      ctx.strokeStyle='rgba(230,245,255,.92)'
      ctx.lineWidth=1.6
      for(let j=0;j<6;j++){
        ctx.rotate(tau/6)
        ctx.beginPath()
        ctx.moveTo(0,0);ctx.lineTo(0,r*1.65)
        ctx.moveTo(-r*.42,r*1.25);ctx.lineTo(0,r*.85);ctx.lineTo(r*.42,r*1.25)
        ctx.stroke()
      }
    })
  }
  store('snow')
  cloud(145,[120,149,177])
  store('fog')

  cloud(83,[107,141,170])
  for(let i=0;i<1450;i++){
    const x=random()*w,y=random()*h,r=.64+random()**6*8.3,aspect=1+random()*.24
    const streak=r>6 && random()>.45?45+random()*88:0
    repeat(x,y,()=>{
      if(streak){
        const trail=ctx.createLinearGradient(0,-streak,0,0)
        trail.addColorStop(0,'rgba(18,34,57,0)')
        trail.addColorStop(1,'rgba(18,34,57,.32)')
        ctx.strokeStyle=trail;ctx.lineWidth=r*.93;ctx.lineCap='round'
        ctx.beginPath();ctx.moveTo(r*.6,-streak)
        ctx.bezierCurveTo(r*1.2,-streak*.65,-r*.76,-streak*.55,0,-r*.6)
        ctx.stroke()
      }
      ctx.scale(1,aspect)
      const drop=ctx.createRadialGradient(-r*.18,r*.36,0,0,0,r*1.08)
      drop.addColorStop(0,'rgba(188,222,249,.36)')
      drop.addColorStop(.57,'rgba(8,29,49,.42)')
      drop.addColorStop(.83,'rgba(5,17,40,.78)')
      drop.addColorStop(1,'rgba(176,208,232,.31)')
      ctx.fillStyle=drop
      ctx.beginPath();ctx.arc(0,0,r,0,tau);ctx.fill()
      ctx.lineWidth=Math.max(.7,r*.21)
      ctx.strokeStyle='rgba(224,245,255,.94)'
      ctx.beginPath();ctx.arc(0,0,r*.67,3.6,4.56);ctx.stroke()
      ctx.strokeStyle='rgba(196,233,255,.63)'
      ctx.beginPath();ctx.arc(0,0,r*.87,.58,1.62);ctx.stroke()
    })
  }
  store('condensation')
  return result
}

const target=resolve(import.meta.dirname,'ribbons')
const browser=await chromium.launch({channel:'chrome',args:['--disable-gpu']})
try{
  const p=await browser.newPage({offline:true})
  const tiles=await p.evaluate(render)
  await mkdir(target,{recursive:true})
  for(const [key,value] of Object.entries(tiles)){
    const bytes=Buffer.from(value,'base64')
    if(bytes.subarray(8,12).toString()!=='WEBP')throw Error('Missing WebP encoder')
    await writeFile(resolve(target,key+'.webp'),bytes)
    console.log(key,bytes.length,createHash('sha256').update(bytes).digest('hex'))
  }
}finally{await browser.close()}
