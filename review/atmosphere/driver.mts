// Serialisable for the study's dedicated worker. One animation loop drives
// the two narrow strips, never a full-viewport or backdrop-sized canvas.
export function renderBands(targets:(HTMLCanvasElement|OffscreenCanvas)[],source:string,
  density:number,images:HTMLImageElement[],method:number){
  const cleanups:(()=>void)[]=[]
  function release(){
    for(const fn of cleanups.splice(0).reverse())fn()
  }
  function open(canvas:HTMLCanvasElement|OffscreenCanvas,index:number){
    const gl=canvas.getContext('webgl2',{alpha:true,premultipliedAlpha:false,antialias:false,
      depth:false,stencil:false,preserveDrawingBuffer:false}) as WebGL2RenderingContext|null
    if(!gl)throw Error('webgl2')
    cleanups.push(()=>gl.getExtension('WEBGL_lose_context')?.loseContext())
    const program=gl.createProgram()!
    cleanups.push(()=>{gl.useProgram(null);gl.deleteProgram(program)})
    const vertex='#version 300 es\nvoid main(){gl_Position=vec4(vec2((gl_VertexID<<1)&2,gl_VertexID&2)*2.-1.,0.,1.);}'
    for(const [kind,text] of [[gl.VERTEX_SHADER,vertex],[gl.FRAGMENT_SHADER,source]] as const){
      const shader=gl.createShader(kind)!
      gl.shaderSource(shader,text)
      gl.compileShader(shader)
      gl.attachShader(program,shader)
      gl.deleteShader(shader)
      if(!gl.getShaderParameter(shader,gl.COMPILE_STATUS))throw Error(gl.getShaderInfoLog(shader)??'compile')
    }
    gl.linkProgram(program)
    if(!gl.getProgramParameter(program,gl.LINK_STATUS))throw Error(gl.getProgramInfoLog(program)??'link')
    gl.useProgram(program)
    const phase=gl.getUniformLocation(program,'phase')
    gl.uniform2f(gl.getUniformLocation(program,'scale'),density,canvas.height)
    gl.uniform1i(gl.getUniformLocation(program,'method'),method)
    for(const [slot,image] of images.entries()){
      gl.activeTexture(gl.TEXTURE0+slot)
      const texture=gl.createTexture()
      cleanups.push(()=>gl.deleteTexture(texture))
      gl.bindTexture(gl.TEXTURE_2D,texture)
      gl.pixelStorei(gl.UNPACK_COLORSPACE_CONVERSION_WEBGL,gl.NONE)
      gl.texParameteri(gl.TEXTURE_2D,gl.TEXTURE_MIN_FILTER,gl.LINEAR)
      gl.texParameteri(gl.TEXTURE_2D,gl.TEXTURE_MAG_FILTER,gl.LINEAR)
      gl.texParameteri(gl.TEXTURE_2D,gl.TEXTURE_WRAP_S,gl.CLAMP_TO_EDGE)
      gl.texImage2D(gl.TEXTURE_2D,0,gl.RGBA,gl.RGBA,gl.UNSIGNED_BYTE,image)
      gl.uniform1i(gl.getUniformLocation(program,slot?'motion':'film'),slot)
    }
    gl.viewport(0,0,canvas.width,canvas.height)
    return (time:number)=>{
      if(gl.isContextLost())throw Error('context lost')
      gl.uniform1f(phase,time/4000+index*.39)
      gl.drawArrays(gl.TRIANGLES,0,3)
    }
  }
  try{
    const painters=targets.map(open)
    return {draw(t:number){for(const paint of painters)paint(t)},release}
  }catch(e){release();throw e}
}

// The small worker protocol is private to this review. A late post cannot
// authorise a different surface, or change a closed one.
export function renderThread(create:typeof renderBands){
  const scope=self as unknown as {onmessage?:(e:MessageEvent)=>void;postMessage:(d:unknown)=>void}
  let bands:ReturnType<typeof create>|undefined,seq='',id:number|undefined,calls=0
  function stop(){
    if(id!==undefined)cancelAnimationFrame(id)
    id=undefined
  }
  function paint(t:number){
    bands?.draw(t)
    calls++
  }
  function fail(){
    stop()
    bands?.release()
    scope.postMessage({seq,kind:'fault'})
  }
  scope.onmessage=event=>{
    const m=event.data
    if(seq && seq!==m.seq)return
    try{
      if(m.kind==='start'){
        seq=m.seq
        bands=create(m.targets,m.source,m.density,[],0)
        paint(m.t)
        scope.postMessage({seq,kind:'ready'})
      }else if(m.kind==='play'){
        stop()
        calls=0
        const begin=performance.now()
        const next=()=>{
          try{
            paint(m.t+performance.now()-begin)
            id=requestAnimationFrame(next)
          }catch{fail()}
        }
        next()
      }else if(m.kind==='still'){
        stop()
        paint(m.t)
        scope.postMessage({seq,kind:'paused',calls})
      }else if(m.kind==='stop'){
        stop()
        bands?.release()
        bands=undefined
      }
    }catch{fail()}
  }
}
