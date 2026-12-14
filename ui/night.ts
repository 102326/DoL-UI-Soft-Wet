// The coast is painted once per size. Ripples, reflection, shaft and rain stay live.
type Context = CanvasRenderingContext2D
const tau = Math.PI*2
const clamp = (v:number)=>Math.min(1,Math.max(0,v))
function seed(n:number) {
  return () => ((n = Math.imul(n,1664525)+1013904223 >>> 0)/4294967296)
}
const random = seed(215)
const grid = Float32Array.from({length:65536},random)
const sample = (x:number,y:number)=>grid[(x&255)+((y&255)<<8)]!
function noise(x:number,y:number) {
  const i=Math.floor(x), j=Math.floor(y)
  let u=x-i,v=y-j
  u*=u*(3-2*u); v*=v*(3-2*v)
  return (sample(i,j)*(1-u)+sample(i+1,j)*u)*(1-v)+(sample(i,j+1)*(1-u)+sample(i+1,j+1)*u)*v
}
function cloud(x:number,y:number) {
  return noise(x,y)*.48+noise(x*2.12,y*2.12)*.26+noise(x*4.4,y*4.4)*.15+
    noise(x*9,y*9)*.075+noise(x*18,y*18)*.035
}
function glow(c:Context,x:number,y:number,r:number,color:string) {
  const g=c.createRadialGradient(x,y,0,x,y,r)
  g.addColorStop(0,color);g.addColorStop(1,color.slice(0,7)+'00')
  c.fillStyle=g;c.fillRect(x-r,y-r,2*r,2*r)
}
function sky(c:Context,w:number,h:number,red:boolean) {
  const rows=Math.ceil(h*.7)
  const pixels=c.createImageData(w,rows), data=pixels.data
  const rand=seed(17)
  const radius=Math.min(.233,w/h*.115)
  for(let j=0,k=0;j<rows;j++){
    const y=j/h
    for(let i=0;i<w;i++){
      const x=(i-w*.355)/h
      const d=Math.sqrt(x*x+(y-.348)**2)/radius
      const f=cloud(x*2+8,y*6+2)
      const m=cloud(x*2.65+f,y*13+f+7)
      const haze=clamp((m-.35)*3)
      const grain=(rand()-.5)*6
      const line=clamp(y*1.48)
      let r,g,b
      if (red) {
        const fire=1/(.25+d*d*.42)
        const veil=clamp((f*.58+m*.42-.405)*5)
        const rim=clamp(1-Math.abs(d-1)*4)
        r=22+line*116+fire*103+rim*36
        g=17+line*22+fire*16
        b=36+line*22+fire*2
        if(d<=1) {
          const rock=cloud(x*32+f,y*31+m)
          const mare=clamp((cloud(x*13+rock,y*12+rock)-.37)*3)
          const light=mare*.61+rock*.39+rim*.55
          r=153+light*144;g=26+light*109;b=23+light*65
        }
        const a=veil*(.32+.65*clamp((y-.24)*3.7))
        r+=(22+fire*27-r)*a;g+=(18+fire*5-g)*a;b+=(37-b)*a
      } else {
        const light=clamp(1.22-d*.23)*(.33+.67*line)
        const fog=clamp((line-.72)*4)
        const layer=(1-haze*.48)*clamp(.7+(f-.48)*2.6)
        const l=light*layer+fog*.25
        r=12+line*15+104*l;g=23+line*32+128*l;b=43+line*36+132*l
      }
      data[k++]=r+grain;data[k++]=g+grain;data[k++]=b+grain;data[k++]=255
    }
  }
  c.putImageData(pixels,0,0)
}

function coast(c:Context,w:number,h:number,red:boolean) {
  const rand=seed(1209)
  sky(c,w,h,red)
  const horizon=h*.672
  for (let n=0;n<3;n++) {
    c.fillStyle=(red ? ['#522437','#341d30','#201927']:['#415c74','#29435a','#1b3044'])[n]!
    c.beginPath();c.moveTo(0,h)
    for(let x=0;x<=w;x++){
      const slope=Math.abs(x/w-.4)
      const height=(.68+n*.045)-slope*(.28+noise(x/h*3,7+n)*.29)+noise(x/h*15,6+n)*.034
      c.lineTo(x,h*height+rand()*1.6)
    }
    c.lineTo(w,h);c.fill()
  }
  const sea=c.createLinearGradient(0,horizon,0,h)
  sea.addColorStop(0,red?'#652939':'#486780')
  sea.addColorStop(.38,red?'#291b30':'#193147')
  sea.addColorStop(1,'#0b1120')
  c.fillStyle=sea;c.fillRect(0,horizon,w,h)
  for(let i=0;i<w*2;i++){
    const t=rand()
    c.fillStyle=rand()<.45?'#00051638':'#ebfaff1b'
    c.fillRect(rand()*w,horizon+t*h*.33,(.01+rand()*.08)*h*(t+.18),.45+rand()*.95)
  }
  const mist=c.createLinearGradient(0,h*.50,0,h*.73)
  mist.addColorStop(0,'#ffffff00')
  mist.addColorStop(.72,red?'#fc483c33':'#acdaf829')
  mist.addColorStop(1,'#ffffff00')
  c.fillStyle=mist;c.fillRect(0,.50*h,w,.23*h)
  for(let i=0;i<65;i++) {
    const x=(rand()<.48?rand()*.25:.55+rand()*.44)*w
    const y=horizon-rand()*h*.025
    glow(c,x,y,h*(.006+rand()*.019),'#f6924c65')
    c.fillStyle=rand()<.65?'#ffbe76':'#fbdfbc';c.fillRect(x,y,rand()*2+1,1.3)
  }
  // The near headland and the lightkeeper's house.
  const shore = new Path2D()
  c.save();c.translate(w*.774,0);c.scale(h,h)
  c.fillStyle='#0d1220';shore.moveTo(-.49,1)
  for(let i=-.49;i<1.8;i+=.004){
    const top=.575+.18*clamp((-i-.08)*3)+.08*noise(i*12,7)-.052*noise(i*18,1)-rand()*.03
    shore.lineTo(i,top)
  }
  shore.lineTo(1.8,1);c.fill(shore)
  for(let i=0;i<82;i++){
    const x=.21+rand()*.95, y=.565-rand()*.19
    c.fillRect(x,y,.003,.64-y)
    for(let j=0;j<12;j++) {
      const v=y+(.61-y)*j/12, b=(v-y)*.17
      c.beginPath();c.moveTo(x,v)
      c.lineTo(x-b*rand()-.004,v+.033);c.lineTo(x,v+.022)
      c.lineTo(x+b*rand()+.004,v+.034);c.fill()
    }
  }
  c.fillStyle='#141826';c.fillRect(.052,.497,.144,.091)
  c.beginPath();c.moveTo(.038,.508);c.lineTo(.092,.457);c.lineTo(.17,.457);c.lineTo(.208,.508);c.fill()
  c.fillStyle='#edac69';c.fillRect(.092,.522,.018,.022);c.fillRect(.126,.522,.018,.022)
  const stone=c.createLinearGradient(-.051,0,.052,0)
  stone.addColorStop(0,red?'#f79466':'#b4b5ac');stone.addColorStop(.43,red?'#804343':'#52647a');stone.addColorStop(.78,'#1a2030')
  c.fillStyle=stone;c.beginPath();c.moveTo(-.052,.59);c.lineTo(-.03,.294);c.lineTo(.03,.294);c.lineTo(.052,.59);c.fill()
  c.fillStyle='#101528'
  c.fillRect(-.048,.28,.096,.02);c.fillRect(-.06,.271,.12,.007)
  c.fillRect(-.036,.209,.072,.065);c.fillRect(-.044,.202,.088,.009)
  for(let i=-3;i<=3;i++)c.fillRect(i*.019,.25,.003,.029)
  c.beginPath();c.moveTo(-.043,.204);c.lineTo(0,.169);c.lineTo(.043,.204);c.fill()
  c.fillRect(-.002,.132,.004,.053)
  c.fillStyle='#fff2bb';c.fillRect(-.031,.216,.057,.043)
  for(let n=0;n<3;n++)c.fillRect(-.021,.334+n*.085,.012,.023)
  glow(c,0,.237,.12,'#ffac4aaf')
  c.restore()
  const seaMask=new Path2D()
  seaMask.rect(0,0,w,h)
  seaMask.addPath(shore,new DOMMatrix([h,0,0,h,w*.774,0]))
  return seaMask
}

export function night(isMoon:()=>boolean) {
  return (canvas:HTMLCanvasElement) => {
    const c=canvas.getContext('2d',{alpha:false})
    const plate=canvas.ownerDocument.createElement('canvas')
    const base=plate.getContext('2d',{alpha:false})
    if(!c || !base)return null
    let lastMoon: boolean | undefined, water: Path2D
    return {
      draw(w:number,h:number,t:number) {
        const red=isMoon()
        if(plate.width!==w || plate.height!==h || lastMoon!==red) {
          plate.width=w;plate.height=h
          water=coast(base,w,h,red)
          lastMoon=red
        }
        c.drawImage(plate,0,0)
        const rand=seed(909)
        const x=w*.774,y=h*.237
        const reach=h*(.85+.42*Math.cos(t*1.4))
        const beam=c.createLinearGradient(x,y,x-reach,y)
        beam.addColorStop(0,'#fff1b9aa');beam.addColorStop(1,'#ffe7b000')
        c.fillStyle=beam;c.globalAlpha=.13
        for(let k=0;k<8;k++){
          const spread=reach*(.04+k*.017)
          c.beginPath();c.moveTo(x,y)
          c.lineTo(x-reach,y-spread);c.lineTo(x-reach,y+spread+reach*.07*Math.sin(t*1.4));c.fill()
        }
        c.globalAlpha=1
        glow(c,x,y,h*.072,'#ffeda5fc')
        c.fillStyle='#fff9de';c.fillRect(x-h*.031,y-h*.016,h*.058,h*.033)
        c.save()
        c.clip(water,'evenodd')
        for(let i=0;i<410;i++){
          const v=rand(), spread=(rand()+rand()+rand()-1.5)*(.15+v*.45)
          const u=rand()*tau+t*(1+rand()*3)
          c.globalAlpha=(.45+.36*Math.sin(u))*(1-v*.55)
          const gold=i<76
          c.fillStyle=gold?'#ffc676':red?'#ff604a':'#8bc9ea'
          c.fillRect(w*(gold ? .61 : .355)+h*(spread*(gold ? .34 : 1)+Math.sin(u)*.012),h*(.674+v*.32),
            h*(.006+rand()*.04),.7+v*h*.004)
        }
        c.restore()
        if(red)return
        for(let n=0;n<3;n++) {
          c.strokeStyle=['#c3e6ff48','#badaff62','#d1ebff84'][n]!
          c.lineWidth=Math.max(.68,h*(.0016+.0011*n));c.beginPath()
          for(let i=0;i<w/h*(118-n*38);i++){
            const length=h*(.02+rand()*.035)*(1+n*.6)
            const v=((rand()+t*(1.02+n*.52))%1)*h*1.15
            const u=((rand()*w-v*.29+w)%w)
            c.moveTo(u,v);c.lineTo(u+length*.29,v-length)
          }
          c.stroke()
        }
        c.save();c.clip(water,'evenodd')
        c.strokeStyle='#a6e1ff66';c.lineWidth=.8
        for(let i=0;i<50;i++){
          const f=(rand()+t*1.63)%1
          c.globalAlpha=1-f;c.beginPath()
          c.ellipse(rand()*w*.63,h*(.7+rand()*.29),h*f*.038,h*f*.006,0,0,tau)
          c.stroke()
        }
        c.restore()
      },
      release(){plate.width=plate.height=0}
    }
  }
}
