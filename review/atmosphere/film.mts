// Neutral, fixed-seed optical reference for the settings pane study.
// Run once in the offline fixture, outside any measured scene. The two
// axes of the vector field encode forward advection in CSS pixels/frame.
export function bakeFilm(sampleTimes:number[]=[]){
  const w=56,h=384,n=40,tau=2*Math.PI
  const surface=(width:number,height:number)=>{
    const c=document.createElement('canvas')
    c.width=width;c.height=height
    return c.getContext('2d')!
  }
  const sheet=surface(n*w,h),flow=surface(n*w,h),streak=surface(w,h)
  const pic=sheet.createImageData(w,h),speed=flow.createImageData(w,h)
  const sin=(v:number)=>Math.sin(tau*v)
  const unit=(x:number)=>x-Math.floor(x)
  const advance=(t:number)=>t+.192+.033*sin(2*t+.26)+.007*sin(4*t+.18)
  const lane=(t:number,id:number)=>id===0?advance(t):id===1?advance(t)+.077*sin(t-.28):
    t+.17+id*.222+.043*sin(2*t+.37*id)
  const channel=(y:number,id:number)=>{
    const k=y/h
    const main=8.2+2.1*sin(4*k+.17)+1.2*sin(7*k+.13)+.44*sin(19*k+.6)
    if(!id)return main
    const join=unit(k-advance(.28)+.5)-.5
    const arm=17.4+1.55*sin(k*3+.82)+.93*sin(k*9+.2)
    if(id===1)return arm+(main-arm)*Math.exp(-(join*join/.0016))
    return id%2?arm:main
  }
  // The same near field is used for atlas, blending, vector reprojection
  // and sub-frame reference. At an overlap a single vector may be wrong.
  function frame(t:number){
    const drops=Array.from({length:6},(_,i)=>({
      pos:lane(t,i)*h,shift:(lane(t+1/n,i)-lane(t,i))*h,r:i===0?2.9:i===1?2.35:1.4+.5*sin(.16*i)
    }))
    for(let y=0;y<h;y++){
      const row=drops.map(({pos,shift,r},i)=>{
        const dy=unit((pos-y-.5+13)/h)*h-13
        const tail=Math.max(0,1-dy/(r*33))
        const x=channel(y+.5,i)
        return {x,dy,tail,r,shift,dx:channel(y+.5+shift,i)-x}
      })
      for(let x=0;x<w;x++){
        const k=(y*w+x)*4
        let light=0,alpha=0,dx=0,dy=0,nearest=Infinity
        if(x<26)for(const drop of row){
          const d=x+.5-drop.x,r=drop.r
          const score=Math.abs(d)*3+Math.abs(drop.dy)
          if(score<nearest){dx=drop.dx;dy=drop.shift;nearest=score}
          const u=d/r,v=drop.dy/(r*1.47)
          const core=Math.hypot(u,v)
          const cover=Math.min(1,Math.max(0,(1.16-core)*r))
          const glint=Math.exp(-8*((u+.34)**2+(v-.38)**2))
          const caustic=Math.max(0,-v+.35*u)*Math.min(1,core)
          const thread=drop.dy>0?Math.max(0,1.4-Math.abs(d-.3)/(.33+r*.25*drop.tail))*drop.tail:0
          const weight=Math.max(cover*.95,thread*.53)
          if(weight>alpha){
            alpha=weight
            light=cover>.15 ? .16+.99*glint+.87*caustic:.64+.32*sin(y*.019)
          }
        }
        pic.data.set([light*209,light*235,light*249+16,alpha*255],k)
        speed.data.set([128+8*dx,128+4*dy,0,255],k)
      }
    }
  }
  // Independently bake a fine distant layer. Keep the centre transparent.
  let seed=1934
  const rand=()=>((seed=(Math.imul(seed,1664525)+1013904223)>>>0)/4294967296)
  for(let k=0;k<70;k++){
    const x=1+rand()*50,y=rand()*h,r=.3+rand()**3*1.5,l=k%7===0?24+46*rand():r*2
    for(const shift of [0,h]){
      const g=streak.createLinearGradient(x,y+shift-l,x,y+shift)
      g.addColorStop(0,'#95cef300');g.addColorStop(1,'#c7edff9a')
      streak.fillStyle=g
      streak.beginPath()
      streak.ellipse(x,y+shift-l/2,r*.6,l/2,.055,0,tau)
      streak.fill()
    }
  }
  for(let i=0;i<n;i++){
    frame(i/n)
    sheet.putImageData(pic,w*i,0)
    flow.putImageData(speed,w*i,0)
  }
  const references=sampleTimes.map(ms=>{
    frame(ms/4000)
    return {ms,pixels:btoa(Array.from(pic.data,v=>String.fromCharCode(v)).join(''))}
  })
  return {references,tile:streak.canvas.toDataURL('image/webp',.95),film:sheet.canvas.toDataURL('image/webp',.97),
    flow:flow.canvas.toDataURL('image/png'),width:w,height:h,count:n}
}
export type Film=ReturnType<typeof bakeFilm>
