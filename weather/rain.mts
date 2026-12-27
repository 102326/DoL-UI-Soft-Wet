// Offline generator only. The first 224 columns hold two independent
// pairs of 56px strips (wet pane and distant drips). After those come
// 150 frames of a 24px channel, read at 30 steps/s. No animation data
// or canvas code is evaluated in the game.
export function renderRain(){
  const height=832,step=56,scale=2,circle=2*Math.PI
  const sheet=document.createElement('canvas')
  const span=24,count=150
  sheet.width=(4*step+count*span)*scale
  sheet.height=height*scale
  const c=sheet.getContext('2d')!
  c.scale(scale,scale)
  let seed=178624
  const random=()=>((seed=(Math.imul(seed,1664525)+1013904223)>>>0)/4294967296)
  const between=(lo:number,hi:number)=>lo+(hi-lo)*random()
  // Wrap the same geometry, including the shine, at the vertical seam.
  function wrap(x:number,y:number,r:number,draw:()=>void){
    for(const dy of [0,height,-height]){
      if(y+dy < -r || y+dy>height+r)continue
      c.save();c.translate(x,y+dy);draw();c.restore()
    }
  }
  function pearl(x:number,y:number,size:number,stretch:number,alpha:number){
    wrap(x,y,7*size,()=>{
      c.globalAlpha=alpha
      c.scale(size,size)
      const shape=new Path2D()
      shape.moveTo(0,-stretch)
      shape.bezierCurveTo(.23,-.66*stretch,1.1,-.91,1,-.06)
      shape.bezierCurveTo(.97,1.16,-.92,1.31,-1,.08)
      shape.bezierCurveTo(-1.2,-.54,-.36,-.48*stretch,0,-stretch)
      const lens=c.createLinearGradient(-1,-.1,1,.14)
      lens.addColorStop(0,'#cceaffc9');lens.addColorStop(.18,'#89c9f552')
      lens.addColorStop(.4,'#00132ae0');lens.addColorStop(.69,'#030918cf')
      lens.addColorStop(.92,'#aeddfdb9');lens.addColorStop(1,'#07112efa')
      c.save();c.translate(.19,.24);c.fillStyle='#020815ab';c.fill(shape);c.restore()
      c.fillStyle=lens;c.fill(shape)
      const gloss=c.createLinearGradient(-.14,-1,0,1)
      gloss.addColorStop(0,'#afd6fc00');gloss.addColorStop(.5,'#d8eeff14');gloss.addColorStop(.8,'#ebfbffff');gloss.addColorStop(1,'#80bed482')
      c.fillStyle=gloss;c.fill(shape)
      c.lineCap='round';c.strokeStyle='#eefaff';c.lineWidth=.23
      c.beginPath();c.arc(-.06,-.16,.81,.8,2.32);c.stroke()
      c.fillStyle='#e1f4ffcf';c.beginPath();c.ellipse(-.53,-.55,.17,.35,.22,0,circle);c.fill()
    })
  }
  for(let edge=0;edge<2;edge++){
    c.save()
    c.translate(edge*step,0)
    c.beginPath();c.rect(0,0,step,height);c.clip()
    // Break up the sheen to keep the wet rim from looking like a border.
    for(let n=0;n<13;n++){
      const y=height*random(),x=between(0,16)
      wrap(x,y,54,()=>{
        c.save();c.scale(.29,.93)
        const wash=c.createRadialGradient(0,0,0,0,0,54)
        wash.addColorStop(0,'#a8dff517');wash.addColorStop(1,'#a8dff500')
        c.fillStyle=wash;c.fillRect(-54,-54,108,108);c.restore()
      })
    }
    for(let n=0;n<123;n++){
      const x=between(1,3)+(n%2)*between(16,36)
      pearl(x,height*random(),between(.59,1.64),between(1,1.7),between(.42,.85))
    }
    for(let n=0;n<8;n++){
      const x=between(21,41)
      const length=between(42,197)
      wrap(x,height*random(),length,()=>{
        const fade=c.createLinearGradient(0,0,0,length)
        fade.addColorStop(0,'#acddff00');fade.addColorStop(.62,'#b2daff30');fade.addColorStop(1,'#c2e7ff00')
        c.strokeStyle=fade;c.lineWidth=between(.4,1.4)
        c.beginPath();c.moveTo(0,0);c.bezierCurveTo(-6,length*.2,5,length*.65,0,length);c.stroke()
      })
    }
    c.restore()
    c.save();c.translate((2+edge)*step,0)
    for(let n=0;n<3;n++){
      const x=between(20,26),y=(n+.3+random()*.54)*height/3
      const length=between(100,168)
      wrap(x,y,length,()=>{
        const shine=c.createLinearGradient(0,-length,0,0)
        shine.addColorStop(0,'#b4dcff00');shine.addColorStop(.37,'#b4dcff39');shine.addColorStop(.62,'#68aff308');shine.addColorStop(1,'#d6f1ffa8')
        c.lineWidth=1.25;c.strokeStyle=shine
        c.beginPath();c.moveTo(-.43,-length);c.bezierCurveTo(1.1,-length*.7,-1.4,-length*.5,0,0);c.stroke()
      })
      pearl(x,y,between(2.2,3.1),4.15,.95)
    }
    c.restore()
  }
  // Each rivulet has a fixed course on the glass. A faster trickle
  // catches the main stream at the fork, then its old trail retreats.
  const sin=(x:number)=>Math.sin(circle*x)
  const phase=(y:number)=>(y/height+4)%1
  const advance=(t:number)=>t+.192+.033*sin(2*t+.26)+.007*sin(4*t+.18)
  const join=.28,junction=advance(join)
  function channel(lane:number,y:number){
    const k=phase(y)
    const track=7.7+2.2*sin(k*4+.17)+1.16*sin(k*7+.13)+.61*sin(k*21+.61)+.25*sin(k*35)
    if(!lane)return track
    const fork=Math.exp(-(((k-junction)/.035)**2))
    const branch=15.4+1.57*sin(k*3+.82)+.92*sin(k*9+.2)+.4*sin(k*17+.76)
    return branch+(track-branch)*fork
  }
  const countBeads=59
  const beads=Array.from({length:countBeads},(_,i)=>({
    y:(i+random())*height/countBeads,lane:i%2,side:between(-4,4),r:between(.72,1.52)
  }))
  for(let frame=0;frame<count;frame++){
    c.save()
    c.translate(4*step+span*frame,0)
    c.beginPath();c.rect(.75,0,span-1.5,height);c.clip()
    const t=frame/count
    for(let lane=0;lane<2;lane++){
      const travel=advance(t)
      const heads=lane
        ?[height*(travel+.077*sin(t-join)),height*(t+.47+.076*sin(t+.82)),height*(t+.802+.031*sin(2*t+.61))]
        :[height*travel,height*(t+.615+.053*sin(2*t+.38)),height*(t+.922+.029*sin(2*t+.15))]
      const u=t+lane*.24
      // Pull side beads into the approaching head. They collect again
      // only after the bright part of the stream has passed.
      for(const b of beads){
        if(b.lane!==lane)continue
        const near=Math.min(...heads.map(y=>phase(b.y-y)*height))
        const last=Math.min(...heads.map(y=>phase(y-b.y)*height))
        const pull=Math.min(near/18,1)
        const size=Math.min(1,last/150)*pull
        if(size>.24)pearl(channel(lane,b.y)+b.side*pull,b.y,b.r*size,1.37,.84)
      }
      for(let j=0;j<heads.length;j++){
        const y=heads[j]!
        const flow=(y/height-junction+4)%1
        const fresh=!lane&&!j?Math.exp(-(((flow-Math.round(flow))/.081)**2)):0
        const merging=lane===1 && j===0
        const mass=merging?Math.min(1,Math.max(0,(flow-.27)*8)+Math.max(0,1-flow*74)):1
        const radius=(lane?2.72:3.27)*(lane?[1,.89,.64]:[1,.85,.88])[j]!
        const w=radius*(.96+.075*sin(4*u+j)+.062*sin(7*u)+.23*fresh)
        const length=(lane?136:202)*[1,.85,.63][j]!*(1+.18*sin(3*u+j))
        const start=merging&&flow<.29?Math.min(length,flow*height):0
        const path=(d:number)=>{
          const aging=d/length
          const r=w*(.38+.36*Math.exp(-d*.079)+.11*Math.sin(phase(y-d)*circle*21)+.068*sin(aging*5)+.13*Math.exp(-140*(aging-.28)**2))
          const x=channel(lane,y-d)
          return {r,x}
        }
        wrap(0,y,length+4,()=>{
          if(merging)c.globalAlpha=Math.min(1,Math.max(0,1-flow*4.5)+Math.max(0,(flow-.29)*10))
          for(const [offset,width,color] of [[0,1.31,'#010916'],[-.64,.56,'#c9e8ff'],[.63,.4,'#b5d9f5']] as const){
            const streak=new Path2D()
            for(let n=Math.floor(start);n<=length;n++){
              const {x,r}=path(n)
              streak.lineTo(x+(offset-width/2)*r,-n)
            }
            for(let n=Math.floor(length);n>=Math.floor(start);n--){
              const {x,r}=path(n)
              streak.lineTo(x+(offset+width/2)*r,-n)
            }
            const blend=c.createLinearGradient(0,-length,0,0)
            blend.addColorStop(0,color+'00')
            blend.addColorStop(.28,color+'49')
            blend.addColorStop(.54,color+'86')
            blend.addColorStop(.87,color+'c7')
            blend.addColorStop(1,color+'c9')
            c.fillStyle=blend;c.fill(streak)
          }
        })
        pearl(channel(lane,y),y,w,4.35+.92*sin(t*5+.3+j),mass*(j ? .95 : 1))
      }
    }
    c.restore()
  }
  // Supersample the specular edges, then retain dark and light glass
  // with quantised alpha. Lossless WebP keeps adjacent frames isolated.
  const output=document.createElement('canvas')
  output.width=sheet.width/scale;output.height=sheet.height/scale
  const preview=output.getContext('2d')!
  preview.imageSmoothingQuality='high'
  preview.drawImage(sheet,0,0,output.width,output.height)
  const bitmap=preview.getImageData(0,0,output.width,output.height)
  const data=bitmap.data
  for(let i=0;i<data.length;i+=4){
    const alpha=data[i+3]!, red=data[i]!
    const dark=red<62
    const value=dark ? .88 : Math.max(.36,red/217)
    const band=i/4%output.width<step*4 ? 7 : 24
    data[i+3]=Math.min(255,Math.round(alpha*value/band)*band)
    data[i]=dark?3:210
    data[i+1]=dark?17:236
    data[i+2]=dark?32:255
  }
  preview.putImageData(bitmap,0,0)
  return output.toDataURL('image/webp',1).split(',')[1]!
}
