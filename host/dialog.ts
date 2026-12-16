export { mountGraphic, fragment } from './graphics'
import { surfaceMotion, type Entrance } from './motion'

// This layer knows about the browser, not Vue, preferences or the game.
export function createLayer(doc: Document, css: string, parent: HTMLElement = doc.body, shared?: ShadowRoot) {
  // A supplied root belongs to the caller. Each layer owns only its slot,
  // stylesheet and motion, including when disposed before its siblings.
  const root = shared ?? doc.createElement('div').attachShadow({ mode: 'open' })
  if (root.ownerDocument!==doc || root.mode!=='open') throw new Error('Expected a local open root')
  const style = doc.createElement('style')
  style.textContent = css
  const slot = doc.createElement('div')
  root.append(style, slot)
  if (!shared) parent.append(root.host)
  const motion = surfaceMotion(slot)
  return {
    slot, motion,
    dispose() {
      motion.stop()
      if (!shared) root.host.remove()
      else { slot.remove(); style.remove() }
    }
  }
}

export function createDialog(doc: Document, css: string, labelId: string, cancel: () => void,
                             closed: () => void, effect: Entrance, shared?: ShadowRoot) {
  const layer = createLayer(doc, css, doc.body, shared)
  const panel = doc.createElement('dialog')
  panel.setAttribute('aria-labelledby', labelId)
  layer.slot.append(panel)
  let trigger: HTMLElement | undefined
  let closing = false
  const events = new AbortController()
  panel.addEventListener('cancel', event => {
    event.preventDefault()
    if (panel.open && !closing) cancel()
  }, { signal: events.signal })
  panel.addEventListener('keydown', event => {
    if (event.key !== 'Escape' || event.defaultPrevented) return
    event.preventDefault()
    if (!closing && !event.isComposing && !event.altKey && !event.metaKey && !event.ctrlKey &&
        !event.shiftKey && !event.repeat) cancel()
  }, { signal: events.signal })

  // Animate the painted surface itself. Opacity on a masking ancestor would
  // isolate backdrop-filter from the page for the duration of the transition.
  function content() {
    const child=panel.firstElementChild
    return child instanceof HTMLElement ? child : panel
  }
  function finish() {
    if (!trigger) return
    const target = trigger
    // A native close queues its notification. The user can already have
    // moved elsewhere by the time it reaches us.
    const restore = panel.open || !doc.activeElement || doc.activeElement===doc.body
    trigger = undefined
    closing = false
    layer.motion.stop()
    try { closed() } finally {
      if (!trigger && panel.open) panel.close()
      if (restore && !trigger && !panel.open && target.isConnected) target.focus({preventScroll:true})
    }
  }
  // Native close events are queued and can arrive after another showModal().
  panel.addEventListener('close',()=>{ if (!panel.open) finish() },{signal:events.signal})

  return {
    panel,
    get closing(){return closing},
    show(from: HTMLElement) {
      if (events.signal.aborted || (panel.open && !closing)) return
      trigger = from
      closing = false
      const sheet=content()
      sheet.inert = false
      if (!panel.open) panel.showModal()
      else panel.querySelector<HTMLElement>('[autofocus]')?.focus({preventScroll:true})
      if (panel.open && !closing) layer.motion.to(sheet,true,effect)
    },
    close() {
      if (!panel.open || closing || events.signal.aborted) return
      closing = true
      const sheet=content()
      sheet.inert = true
      layer.motion.to(sheet,false,effect,finish)
    },
    dispose() {
      events.abort()
      try { finish() } finally { layer.dispose() }
    }
  }
}
