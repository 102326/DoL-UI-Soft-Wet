// Decoration only. A surface may stop without cancelling the owner's window motion.
export interface Painter {
  draw(width: number, height: number, seconds: number): void
  release?(): void
}
export type Brush = (canvas: HTMLCanvasElement) => Painter | null

export function mountGraphic(slot: HTMLElement, brush: Brush, clock: () => number, fps = 30) {
  const doc = slot.ownerDocument
  const view = doc.defaultView!
  const canvas = doc.createElement('canvas')
  canvas.setAttribute('aria-hidden','true')
  canvas.style.cssText = 'position:absolute;inset:0;width:100%;height:100%;pointer-events:none'
  const reduced = view.matchMedia('(prefers-reduced-motion: reduce)')
  let painter: Painter | null = null
  let visible = false, paused = false, suspended = false, dead = false
  // A finite target keeps phase across display ticks. Infinity follows
  // actual rAF opportunities. A non-positive rate paints on invalidation.
  const period = fps>0 ? 1000/fps : Infinity
  const tolerance = Math.min(.8,period/8)
  let frame:number|undefined, deadline:number|undefined
  const size = new ResizeObserver(invalidate)
  const visibility = new IntersectionObserver(entries => {
    visible = entries.at(-1)?.isIntersecting === true
    invalidate()
  })
  function cancel() {
    if (frame!==undefined) view.cancelAnimationFrame(frame)
    frame = undefined
  }
  function release() {
    if (dead) return
    dead = true
    cancel()
    size.disconnect()
    visibility.disconnect()
    doc.removeEventListener('visibilitychange',invalidate)
    reduced.removeEventListener('change',invalidate)
    canvas.removeEventListener('webglcontextlost',release)
    canvas.removeEventListener('contextlost',release)
    canvas.remove()
    const old = painter
    painter = null
    old?.release?.()
  }
  function tick(now: number) {
    frame = undefined
    if (dead || !visible || suspended || doc.hidden || !painter) return
    if (deadline===undefined || now+tolerance>=deadline) {
      if (!slot.isConnected) return release()
      const w = slot.clientWidth, h = slot.clientHeight
      if (!w || !h) return
      const scale = Math.min(view.devicePixelRatio, 2, Math.sqrt(1500000 / (w*h)))
      const width = Math.max(1, Math.round(w*scale)), height = Math.max(1, Math.round(h*scale))
      if (canvas.width !== width) canvas.width = width
      if (canvas.height !== height) canvas.height = height
      // Never replay missed ticks. After a long stall start with a full
      // interval. Set this before calling user code, which may invalidate.
      if (!period || deadline===undefined || now-deadline>250) deadline=now+period
      else deadline+=(1+Math.floor((now+tolerance-deadline)/period))*period
      try {
        painter.draw(width,height,clock())
      } catch (error) {
        console.warn('Stone Free surface stopped',error)
        return release()
      }
    }
    if (frame===undefined && !dead && !paused && !suspended && !doc.hidden && !reduced.matches && fps>0)
      frame = view.requestAnimationFrame(tick)
  }
  function invalidate() {
    cancel()
    deadline = undefined
    if (!dead && visible && !suspended && !doc.hidden) frame = view.requestAnimationFrame(tick)
  }
  try { painter = brush(canvas) }
  catch (error) { console.warn('Stone Free surface unavailable',error) }
  if (!painter) {release(); return null}
  try {
    slot.append(canvas)
    canvas.addEventListener('webglcontextlost',release)
    canvas.addEventListener('contextlost',release)
    doc.addEventListener('visibilitychange',invalidate)
    reduced.addEventListener('change',invalidate)
    size.observe(slot)
    visibility.observe(slot)
  } catch (error) {
    // No handle has reached the caller. Roll back the painter as well as
    // the listeners already attached, even if the final observer failed.
    try { release() }
    catch (cleanup) { throw new AggregateError([error,cleanup],'Surface mount and rollback failed') }
    throw error
  }
  return {
    invalidate, release,
    pause(value: boolean) { if (value !== paused) {paused = value; invalidate()} },
    suspend(value: boolean) { if (value !== suspended) {suspended = value; invalidate()} }
  }
}

const vertex = `#version 300 es
out vec2 uv;
void main() {
  vec2 corner = vec2((gl_VertexID << 1) & 2, gl_VertexID & 2);
  uv = vec2(corner.x, 1. - corner.y);
  gl_Position = vec4(corner * 2. - 1.,0.,1.);
}`

// Only continuously painted layers may defer linking until a later draw.
// A one-shot or paused painter still needs a result on the first call.
export function fragment(source: string, tint: () => readonly [number, number, number],
  options?: {deferLink?:boolean}): Brush {
  return canvas => {
    const gl = canvas.getContext('webgl2',{antialias:false, depth:false, stencil:false, premultipliedAlpha:false})
    if (!gl) return null
    const program = gl.createProgram()
    if (!program) {
      gl.getExtension('WEBGL_lose_context')?.loseContext()
      return null
    }
    const release = () => {
      gl.useProgram(null)
      gl.deleteProgram(program)
      gl.getExtension('WEBGL_lose_context')?.loseContext()
    }
    try {
      const pending=options?.deferLink && gl.getExtension('KHR_parallel_shader_compile')
      const shaders:WebGLShader[]=[]
      for (const [kind, code] of [[gl.VERTEX_SHADER,vertex],[gl.FRAGMENT_SHADER,source]] as const) {
        const shader = gl.createShader(kind)!
        gl.shaderSource(shader,code)
        gl.compileShader(shader)
        gl.attachShader(program,shader)
        gl.deleteShader(shader)
        shaders.push(shader)
      }
      gl.linkProgram(program)
      if(options?.deferLink)gl.flush()
      const link=()=>{
        if (!gl.getProgramParameter(program,gl.LINK_STATUS)) {
          for(const shader of shaders)
            if(!gl.getShaderParameter(shader,gl.COMPILE_STATUS))throw Error(gl.getShaderInfoLog(shader) || 'Compile failed')
          throw Error(gl.getProgramInfoLog(program) || 'Link failed')
        }
        gl.useProgram(program)
        return {time:gl.getUniformLocation(program,'time'),color:gl.getUniformLocation(program,'tint')}
      }
      let uniforms=options?.deferLink?undefined:link()
      return {
        draw(width,height,seconds) {
          // Poll only on a visible owner's existing frame. No background
          // timer or listener can outlive a cancelled or replaced surface.
          if(!uniforms){
            if(pending && !gl.getProgramParameter(program,pending.COMPLETION_STATUS_KHR))return
            uniforms=link()
          }
          gl.viewport(0,0,width,height)
          gl.uniform1f(uniforms.time,seconds)
          gl.uniform3f(uniforms.color,...tint())
          gl.drawArrays(gl.TRIANGLES,0,3)
        }, release
      }
    } catch (error) { release(); throw error }
  }
}
