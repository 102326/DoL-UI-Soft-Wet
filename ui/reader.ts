import type { PreferenceStore } from './preferences'
import { material, materialFields } from './material'
import css from './reader.css?inline'

interface Reader {
  shell: HTMLElement
  text: HTMLElement
  sidebar: HTMLElement
  toggle: HTMLButtonElement
  dismiss: HTMLButtonElement
  content: HTMLElement
}

const owners = new WeakMap<HTMLElement, () => void>()

// The caller supplies live nodes. No cloning, HTML replacement or story listeners.
export function bindReader({shell, text, sidebar, toggle, dismiss, content}: Reader, store: Pick<PreferenceStore,'subscribe'>) {
  owners.get(shell)?.()
  const doc = shell.ownerDocument
  const narrow = doc.defaultView!.matchMedia('(max-width: 760px)')
  const style = doc.createElement('style')
  style.textContent = css
  doc.head.append(style)
  const initial = {inert:content.inert, hidden:sidebar.hidden, popover:sidebar.popover, expanded:toggle.getAttribute('aria-expanded')}
  const restore = new Map<HTMLElement, Map<string, () => void>>()
  function update(node: HTMLElement, values: Record<string,string>) {
    let original = restore.get(node)
    if (!original) restore.set(node, original = new Map())
    for (const [key,value] of Object.entries(values)) {
      const before = node.style.getPropertyValue(key)
      if (before === value) continue
      if (!original.has(key)) {
        const priority = node.style.getPropertyPriority(key)
        original.set(key, () => node.style.setProperty(key,before,priority))
      }
      node.style.setProperty(key,value)
    }
  }

  let collapsed = false
  let ownsFocus = false
  function syncToggle() {
    const open = narrow.matches ? sidebar.matches(':popover-open') : !sidebar.hidden
    toggle.setAttribute('aria-expanded',String(open))
  }
  function dismissal() {
    sidebar.hidePopover()
  }
  function releaseRail() {
    if (!ownsFocus) return
    ownsFocus = false
    content.inert = initial.inert
    if (toggle.isConnected) toggle.focus({preventScroll:true})
  }
  function onToggle() {
    if (!sidebar.matches(':popover-open')) releaseRail()
    syncToggle()
  }
  function layout() {
    if (sidebar.matches(':popover-open')) dismissal()
    releaseRail()
    if (sidebar.contains(doc.activeElement) && (narrow.matches || collapsed)) toggle.focus({preventScroll:true})
    sidebar.popover = narrow.matches ? 'auto' : null
    sidebar.hidden = !narrow.matches && collapsed
    syncToggle()
  }
  function switchRail() {
    if (narrow.matches) {
      sidebar.showPopover()
      dismiss.focus()
      ownsFocus = true
      content.inert = true
    } else {
      collapsed = !collapsed
      sidebar.hidden = collapsed
    }
    syncToggle()
  }
  layout()
  sidebar.addEventListener('toggle',onToggle)
  dismiss.addEventListener('click',dismissal)
  toggle.addEventListener('click',switchRail)
  narrow.addEventListener('change',layout)
  const stopMaterial = store.subscribe([...materialFields,'controls'],p=>{
    const {'--swn-accent':accent,...glass} = material(p)
    update(shell,{'--swn-accent':accent,'--swn-action-size':15*p.controls/100+'px'})
    update(sidebar,glass)
  })
  const stopReading = store.subscribe(['font','line','gap'],p=>{
    update(text,{'--swn-font':p.font/100+'rem','--swn-line':String(p.line/100),'--swn-gap':p.gap+'px'})
  })
  function dispose() {
    if (owners.get(shell)!==dispose) return
    owners.delete(shell)
    stopReading()
    stopMaterial()
    narrow.removeEventListener('change',layout)
    toggle.removeEventListener('click',switchRail)
    sidebar.removeEventListener('toggle',onToggle)
    dismiss.removeEventListener('click',dismissal)
    if (sidebar.matches(':popover-open')) dismissal()
    releaseRail()
    sidebar.popover = initial.popover
    sidebar.hidden = initial.hidden
    if (initial.expanded===null) toggle.removeAttribute('aria-expanded')
    else toggle.setAttribute('aria-expanded',initial.expanded)
    for (const original of restore.values()) for (const undo of original.values()) undo()
    style.remove()
  }
  owners.set(shell,dispose)
  return dispose
}
