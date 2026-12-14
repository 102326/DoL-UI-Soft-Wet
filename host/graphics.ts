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
  let frame = 0, last = -Infinity
  const size = new ResizeObserver(invalidate)
  const visibility = new IntersectionObserver(entries => {
    visible = entries.at(-1)?.isIntersecting === true
    invalidate()
  })
  function cancel() {
    if (frame) view.cancelAnimationFrame(frame)
    frame = 0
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
    painter?.release?.()
    painter = null
  }
  function tick(now: number) {
    frame = 0
    if (dead || !visible || suspended || doc.hidden || !painter) return
    if (now - last >= 1000 / fps - .8) {
      if (!slot.isConnected) return release()
      const w = slot.clientWidth, h = slot.clientHeight
      if (!w || !h) return
      const scale = Math.min(view.devicePixelRatio, 2, Math.sqrt(1500000 / (w*h)))
      const width = Math.max(1, Math.round(w*scale)), height = Math.max(1, Math.round(h*scale))
      if (canvas.width !== width) canvas.width = width
      if (canvas.height !== height) canvas.height = height
      try {
        painter.draw(width,height,clock())
        last = now
      } catch (error) {
        console.warn('Stone Free surface stopped',error)
        return release()
      }
    }
    if (!dead && !paused && !reduced.matches) frame = view.requestAnimationFrame(tick)
  }
  function invalidate() {
    cancel()
    last = -Infinity
    if (!dead && visible && !suspended && !doc.hidden) frame = view.requestAnimationFrame(tick)
  }
  try { painter = brush(canvas) }
  catch (error) { console.warn('Stone Free surface unavailable',error) }
  if (!painter) {release(); return null}
  slot.append(canvas)
  canvas.addEventListener('webglcontextlost',release)
  canvas.addEventListener('contextlost',release)
  doc.addEventListener('visibilitychange',invalidate)
  reduced.addEventListener('change',invalidate)
  size.observe(slot)
  visibility.observe(slot)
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

// Materials provide the fragment program. The consumer never owns a GL handle.
export function fragment(source: string, tint: () => readonly [number, number, number]): Brush {
  return canvas => {
    const gl = canvas.getContext('webgl2',{antialias:false, depth:false, stencil:false, premultipliedAlpha:false})
    if (!gl) return null
    const program = gl.createProgram()!
    const release = () => {
      gl.useProgram(null)
      gl.deleteProgram(program)
      gl.getExtension('WEBGL_lose_context')?.loseContext()
    }
    try {
      for (const [kind, code] of [[gl.VERTEX_SHADER,vertex],[gl.FRAGMENT_SHADER,source]] as const) {
        const shader = gl.createShader(kind)!
        gl.shaderSource(shader,code)
        gl.compileShader(shader)
        gl.attachShader(program,shader)
        gl.deleteShader(shader)
        if (!gl.getShaderParameter(shader,gl.COMPILE_STATUS)) throw Error(gl.getShaderInfoLog(shader) ?? 'Compile failed')
      }
      gl.linkProgram(program)
      if (!gl.getProgramParameter(program,gl.LINK_STATUS)) throw Error(gl.getProgramInfoLog(program) ?? 'Link failed')
      gl.useProgram(program)
      const time = gl.getUniformLocation(program,'time')
      const color = gl.getUniformLocation(program,'tint')
      return {
        draw(width,height,seconds) {
          gl.viewport(0,0,width,height)
          gl.uniform1f(time,seconds)
          gl.uniform3f(color,...tint())
          gl.drawArrays(gl.TRIANGLES,0,3)
        }, release
      }
    } catch (error) { release(); throw error }
  }
}
