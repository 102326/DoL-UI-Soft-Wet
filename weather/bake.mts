// Offline art source. Only the compressed, transparent stills ship.
// One WebP per weather, with three independently cropped planes. All
// distances below are CSS pixels at the window, never the viewport.
import {chromium} from 'playwright'
import {mkdir,writeFile} from 'node:fs/promises'
import {createHash} from 'node:crypto'
import {resolve} from 'node:path'

function render(kind:'rain'|'snow'|'fog'|'condensation'){
  const scale=kind==='fog' ? .5 : 1.25, height=896, half=192, gutter=16, circle=2*Math.PI
  let seed={rain:3105,snow:1934,fog:4909,condensation:1306}[kind]
  const next=()=>((seed=(Math.imul(seed,1664525)+1013904223)>>>0)/4294967296)
  const between=(lo:number,hi:number)=>lo+(hi-lo)*next()
  const surface=document.createElement('canvas')
  surface.width=6*half*scale
  surface.height=height*scale
  const c=surface.getContext('2d',{willReadFrequently:true})!
  c.scale(scale,scale)
  function dot(x:number,y:number,r:number,fill:string|CanvasGradient){
    c.fillStyle=fill
    c.beginPath();c.arc(x,y,r,0,circle);c.fill()
  }
  function soft(r:number,color:string){
    const g=c.createRadialGradient(0,0,0,0,0,r)
    g.addColorStop(0,color)
    g.addColorStop(1,'rgba(192,220,244,0)')
    dot(0,0,r,g)
  }
  // Repaint the same geometry across a vertical join. Random choices are
  // made outside this loop, so even a partly clipped drop wraps exactly.
  function wrap(x:number,y:number,r:number,draw:()=>void){
    y=(y%height+height)%height
    for(const offset of [0,-height,height]){
      if(y+offset< -r || y+offset>height+r)continue
      c.save();c.translate(x,y+offset);draw();c.restore()
    }
  }
  // A pendant bead is darker along the upper lens, with a sky reflection,
  // a small catchlight and a second, inverted crescent at its lower edge.
  function bead(x:number,y:number,r:number,aspect:number,alpha:number,lean=0){
    const long=Math.max(0,aspect-1)
    wrap(x,y,r*(aspect+2),()=>{
      c.globalAlpha=alpha
      c.scale(r,r)
      c.rotate(lean)
      const top=-1-long
      const path=new Path2D()
      path.moveTo(-.09,top)
      path.bezierCurveTo(.62,top,.96,-.57,1,.03)
      path.bezierCurveTo(1,.61,.68,.98,.08,1)
      path.bezierCurveTo(-.61,1.06,-1.03,.66,-1,.13)
      path.bezierCurveTo(-.97,-.54,-.78,top,-.09,top)
      c.save();c.translate(.11,.21);c.scale(1.11,1.05);c.fillStyle='#030713a8';c.fill(path);c.restore()
      const lens=c.createLinearGradient(-.1,top,.16,1)
      lens.addColorStop(0,'#b7d4f2aa')
      lens.addColorStop(.19,'#102233d9')
      lens.addColorStop(.42,'#070f1aee')
      lens.addColorStop(.62,'#4f739255')
      lens.addColorStop(.82,'#b4dcf2b5')
      lens.addColorStop(1,'#eefbffce')
      c.fillStyle=lens;c.fill(path)
      c.clip(path)
      c.lineCap='round'
      c.lineWidth=.21;c.strokeStyle='#e1f2ff94';c.stroke(path)
      c.strokeStyle='#effaff';c.lineWidth=.22
      c.beginPath();c.arc(.08,.04,.72,.79,2.12);c.stroke()
      c.translate(-.34,top*.56)
      c.rotate(.52);c.scale(.82,1.14)
      dot(0,0,.28,'#f9fdff')
    })
  }
  function rivulet(x:number,y:number,length:number,r:number){
    const turn=between(-4.6,4.6),drift=between(-3.3,3.3)
    wrap(x,y,length+r,()=>{
      c.lineCap='round'
      const track=new Path2D()
      track.moveTo(drift-turn,-length)
      track.bezierCurveTo(turn+drift,-length*.84,drift-turn,-length*.74,drift*.3,-length*.68)
      track.bezierCurveTo(turn*1.5,-length*.56,-turn,-length*.56,.6*turn,-length*.4)
      track.bezierCurveTo(1.4*turn,-length*.22,-.3*turn,-length*.1,0,0)
      for(const [offset,width,color] of [[0,1.09,'#02101aae'],[-.24,.25,'#d0eeff84'],[.38,.17,'#a6d3f860']] as const){
        const shine=c.createLinearGradient(0,-length,0,0)
        shine.addColorStop(0,'#9fc7ea00')
        shine.addColorStop(.3,color)
        shine.addColorStop(.37,'#90bade08')
        shine.addColorStop(.55,color)
        shine.addColorStop(.66,'#90bade28')
        shine.addColorStop(1,color)
        c.save();c.translate(offset*r,0)
        c.strokeStyle=shine;c.lineWidth=r*width;c.stroke(track);c.restore()
      }
    })
    for(let i=0;i<6;i++)bead(x+between(-3,3),y-length*(1+i/12),between(.5,1.1),1.5,.62)
    bead(x,y,r,1.91,.98,.05)
  }
  function rain(plane:number,right:boolean){
    if(plane===0){
      for(let i=0;i<16;i++){
        const y=(i+next()*.64)*height/16, x=between(5,15)+(i%2)*between(9,37)
        if(i%5===0)rivulet(x,y,between(32,68),between(2.8,4.2))
        else bead(x,y,between(2.1,4.6),between(1.12,1.82),.96,between(-.23,.23))
        for(let j=0;j<6;j++)
          bead(x+between(-6,6),y-between(6,50),between(.48,1.26),1.25,between(.49,.91))
      }
      for(let i=0;i<235;i++){
        const r=.53+next()**3*1.79
        bead(r+next()**1.4*134,height*next(),r,between(1,1.6),between(.52,.96))
      }
    }else if(plane===1){
      for(let i=0;i<5;i++)
        rivulet(between(6,15)+(i%2)*between(10,26),(i+next()*.63)*height/5,between(40,109),between(2.9,4.2))
    }else{
      // Defocused showers are behind the glass. Keep them far dimmer than
      // the sharp, hanging heads on the front plane.
      for(let i=0;i<135;i++){
        const depth=next(),length=11+depth*37, alpha=.16+depth*.41
        const angle=between(.16,.21)*(right?-1:1)
        wrap(between(-10,172),height*next(),length,()=>{
          c.rotate(angle)
          const line=c.createLinearGradient(0,-length,0,2)
          line.addColorStop(0,'#accde600')
          line.addColorStop(.9,'rgba(195,224,248,'+alpha+')')
          line.addColorStop(1,'#cee8ff00')
          c.fillStyle=line;c.fillRect(-.6,-length,.56+depth*.9,length+2)
        })
      }
    }
  }
  function snow(plane:number){
    if(plane===0){
      // A light rim of half-melted flecks resting against the frame.
      for(let j=0;j<7;j++){
        const y=height*next()
        for(let i=0;i<21;i++){
          const r=between(1.8,4.8)
          wrap(next()**3*10,y+between(-26,26),r,()=>soft(r,'#d5ecff4e'))
        }
      }
      return
    }
    if(plane===1){
      for(let i=0;i<34;i++){
        const sharp=i%5===0
        const r=sharp?between(3.7,6.7):between(1.8,4.3)
        const angle=next()*circle
        const x=sharp?between(10,39):between(2,105)
        // Broken, foreshortened crystals with soft, clumped centres.
        const tips=Array.from({length:6},()=>between(.45,1.1)*r)
        const tilt=between(.53,.94)
        wrap(x,(i+next())*height/34,r*2,()=>{
          c.rotate(angle)
          c.scale(tilt,1)
          soft(r*1.6,sharp?'#d5e9ff9f':'#fcffffc2')
          soft(r*1.06,'#f8ffffbd')
          c.lineWidth=sharp?1.07:1.52;c.lineCap='round'
          c.strokeStyle=sharp?'#f1faffed':'#f2f9ff77'
          c.beginPath()
          for(const size of tips){
            c.rotate(circle/6)
            const arm=sharp?size:size*.66
            c.moveTo(0,0);c.lineTo(0,arm)
            if(arm<3)continue
            c.moveTo(-arm*.23,arm*.82);c.lineTo(0,arm*.56);c.lineTo(arm*.31,arm*.74)
          }
          c.stroke()
        })
      }
    }else{
      for(let i=0;i<73;i++){
        const r=between(2.7,9),y=height*next()
        const x=between(-8,91)+Math.sin(3*circle*y/height)*10
        wrap(x,y,r*1.4,()=>{
          c.scale(.92,1.05)
          soft(r,'#edfaff84')
          if(r>5)soft(r*.79,'#deefff6b')
        })
      }
    }
  }
  // Wrapped low frequency value noise. Clouds must have structure across
  // a 50px strip too, so they vary more along the rim than across it.
  function field(rows:number){
    const samples=Array.from({length:rows*32},next)
    const smooth=(t:number)=>t*t*(3-2*t)
    const mix=(a:number,b:number,u:number)=>a+(b-a)*smooth(u)
    return (x:number,y:number)=>{
      x=(x+32)%32;y=(y/height+4)%1*rows
      const i=Math.floor(x),j=Math.floor(y)
      const line=(k:number)=>mix(samples[k*32+i]!,samples[k*32+(i+1)%32]!,x-i)
      return mix(line(j),line((j+1)%rows),y-j)
    }
  }
  function veil(plane:number,wet:boolean,right=false){
    const low=field(6),mid=field(17),detail=field(45),fine=field(89)
    const img=c.createImageData(half*scale,height*scale)
    const clamp=(x:number)=>Math.max(0,Math.min(1,x))
    const start=between(1,6)
    const bank=field(4),eddy=field(9),wave=field(32),wisp=field(61),curl=field(123)
    const phase=next()*circle+(right?1.64:0)
    for(let row=0;row<img.height;row++)for(let col=0;col<img.width;col++){
      const y=row/scale,x=col/scale-gutter
      const u=start+x/91
      const waveY=low(u,y)
      let strength:number
      if(wet){
        const dy=y+65*(waveY-.5)+.11*x+10*mid(u,y)
        const dx=start+(x+14*waveY)/61
        const ripple=detail(dx*1.9,dy)*.18+fine(dx*4,dy)*.065
        const blend=mid(dx,dy)*.64+ripple
        const fringe=clamp((-8+waveY*55+24*blend-x)/26)
        strength=fringe*(.14+blend*.29)*clamp(1.7*low(u+.3,y))
      }else{
        // Wind-sheared fog banks. Large pockets of clear air between
        // short, fine wisps keep the edge from reading as a shaded bar.
        const z=start+x/45+.15*Math.cos(phase)
        const bend=eddy(z*.37,y)*50+mid(z*.69,y)*21
        const t=y+bend+.26*x*(right?1:-1)
        const v=z+.51*mid(z*.42,t)+.24*detail(z,t)
        const swirl=t+16*wave(v*.59,t)+7*wisp(v,t)+4*curl(v*1.5,t)
        const soft=bank(.47*v,t)
        const gap=clamp(1.5*soft+waveY*.86-.7)
        const mist=eddy(.56*v,swirl)*.25+wave(.56*v,swirl)*.34+
          wisp(1.23*v,swirl)*.18+curl(v*2.2,swirl)*.13+fine(v*4.6,swirl)*.10
        const cloud=clamp((mist-.35)*3.7)
        const ridge=clamp((wisp(.41*z,t)+.35*curl(1.24*z,t)-.57)*2.2)
        strength=plane===0 ? .08*gap :
          plane===1 ? cloud**1.55*(.28+.43*gap) :
          (.23+.66*soft)*(.44*clamp((mist-.3)*3.35)**1.5+.17*ridge)
      }
      const off=(row*img.width+col)*4
      img.data[off]=wet?171:plane===2?157:190
      img.data[off+1]=wet?201:plane===2?199:211
      img.data[off+2]=wet?212:plane===2?220:222
      img.data[off+3]=Math.round(strength*125)*2
    }
    const film=document.createElement('canvas')
    film.width=img.width;film.height=img.height
    film.getContext('2d')!.putImageData(img,0,0)
    c.drawImage(film,-gutter,0,half,height)
  }
  function dew(plane:number){
    if(plane===2){veil(plane,true);return}
    // Round beads grow in clusters on the cold side. Leave broad clear
    // patches between clusters instead of sprinkling the whole sheet.
    for(let i=0;i<(plane?9:24);i++){
      const x=between(2,24)+(i%4===0?between(7,33):0),y=height*next()
      const width=between(6,16),length=between(10,40)
      for(let k=0;k<(plane?13:38);k++){
        const angle=next()*circle,dist=Math.sqrt(next())
        const r=between(.58,1.32)+(k%9===0?1.19:0)
        bead(x+Math.cos(angle)*dist*width,y+Math.sin(angle)*dist*length,r,1,plane ? .58 : .86)
      }
    }
    if(!plane)for(let i=0;i<390;i++)
      bead(1+next()**2*31,height*next(),between(.42,1.04),1,between(.41,.8))
  }
  for(let plane=0;plane<3;plane++)for(const right of [false,true]){
    c.save()
    c.translate((plane*2+(right?2:0))*half,0)
    if(right)c.scale(-1,1)
    c.beginPath();c.rect(0,0,half,height);c.clip()
    c.translate(gutter,0)
    if(kind==='rain')rain(plane,right)
    if(kind==='snow')snow(plane)
    if(kind==='fog')veil(plane,false,right)
    if(kind==='condensation')dew(plane)
    c.restore()
  }
  return surface.toDataURL('image/webp',.92).split(',')[1]!
}

const target=resolve(import.meta.dirname,'ribbons')
const browser=await chromium.launch({channel:'chrome',args:['--disable-gpu']})
try{
  const p=await browser.newPage({offline:true})
  await mkdir(target,{recursive:true})
  for(const key of ['rain','snow','fog','condensation'] as const){
    const value=await p.evaluate(render,key)
    const bytes=Buffer.from(value,'base64')
    if(bytes.subarray(8,12).toString()!=='WEBP')throw Error('Missing WebP encoder')
    await writeFile(resolve(target,key+'.webp'),bytes)
    console.log(key,bytes.length,createHash('sha256').update(bytes).digest('hex'))
  }
}finally{await browser.close()}
