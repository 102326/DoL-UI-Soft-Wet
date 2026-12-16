// One reversible track per owned layer. Only presentation choices cross the boundary.
export interface Entrance {
  enterMs: number
  exitMs: number
  x?: number
  y?: number
  opacity?: number
}

export function surfaceMotion(slot: HTMLElement) {
  const doc=slot.ownerDocument
  const reduce = doc.defaultView?.matchMedia?.('(prefers-reduced-motion: reduce)')
  let active: {
    animation: Animation
    node: HTMLElement
    opening: boolean
    done?: () => void
  } | undefined

  function stop() {
    const previous = active
    active = undefined
    if (!previous) return
    reduce?.removeEventListener('change', settle)
    doc.removeEventListener('visibilitychange', settle)
    previous.animation.cancel()
  }
  function settle() {
    const done = active?.done
    stop()
    done?.()
  }

  // Only the owner may hand its current track to a replacement surface.
  // The old node can already be detached by the originating click.
  function retarget(previous:HTMLElement, next:HTMLElement) {
    if (!active || active.node!==previous || !slot.contains(next)) return false
    const effect=active.animation.effect
    if (typeof KeyframeEffect==='undefined' || !(effect instanceof KeyframeEffect) || effect.target!==previous) return false
    try {
      effect.target=next
      if (effect.target!==next) return false
      active.node=next
      return true
    } catch { return false }
  }

  function to(node: HTMLElement, opening: boolean, spec: Entrance, done?: () => void) {
    if (!slot.contains(node)) return
    // The forward duration defines the track. An instant exit must not
    // disable its entrance or leave a previous entrance running.
    if (doc.hidden || reduce?.matches || !node.isConnected || typeof node.animate!=='function'
      || !(spec.enterMs>0) || (!opening && !(spec.exitMs>0))) {
      stop()
      done?.()
      return
    }

    if (active && active.node!==node) stop()
    if (active?.opening===opening) return
    let animation = active?.animation
    const time = Number(animation?.currentTime ?? (opening ? 0 : spec.enterMs))
    // play() would wrap at an endpoint. A same-task reversal is already there.
    if (opening ? time>=spec.enterMs : time<=0) {
      stop()
      done?.()
      return
    }
    try {
      if (!animation) {
        const offset = (spec.x ?? 0)+'px '+(spec.y ?? 0)+'px'
        const frames: PropertyIndexedKeyframes = {translate:[offset,'0px 0px']}
        if (spec.opacity!==undefined) frames.opacity=[spec.opacity,1]
        animation = node.animate(frames, {
          duration:spec.enterMs,fill:'both',easing:'cubic-bezier(.24,.68,.4,1)'
        })
        animation.currentTime = time
        reduce?.addEventListener('change',settle)
        doc.addEventListener('visibilitychange',settle)
      }
      const request = active = {animation,node,opening,done}
      animation.playbackRate = opening ? 1 : -spec.enterMs/spec.exitMs
      animation.play()
      // A new direction can share the very same finished promise.
      const finish = () => { if (active===request) settle() }
      animation.finished.then(finish,finish)
    } catch {
      // No usable animation backend. The caller still owns the requested end state.
      if (!active) animation?.cancel()
      stop()
      done?.()
    }
  }
  return { to, stop, retarget }
}
export type SurfaceMotion = ReturnType<typeof surfaceMotion>
