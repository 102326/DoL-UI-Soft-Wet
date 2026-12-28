'use strict'

// Gold Experience Contract 1. These are observations of Next's own markup,
// not an API for other mods. Return only enumerated values across CDP.
const fields = {
  passage: ['single', 'missing', 'ambiguous'],
  rail: ['desk', 'sheet', 'folded', 'unmarked', 'unmounted'],
  fold: ['stowed', 'expanded'],
  wardrobe: ['wide', 'compact', 'manual', 'unmarked', 'style-absent', 'outside'],
  shelf: ['projected', 'organize', 'unmarked', 'outside'],
  shop: ['browse', 'split', 'sheet', 'store', 'manual', 'unmarked', 'style-absent', 'outside'],
  round: ['summary', 'plan', 'focused', 'expanded', 'manual', 'unmarked', 'style-absent', 'outside'],
  overlay: ['marked', 'native-only', 'unmarked', 'closed'],
  focus: ['body', 'rail', 'tabs', 'inventory', 'list', 'shop', 'round', 'overlay', 'passage', 'other']
}

// Serialized as a single synchronous expression. Do not carry evidence from
// detect into collect: the active document may have changed between calls.
function inspect(collect) {
  const roots = document.querySelectorAll('#passages')
  const root = roots[0]
  if (roots.length > 1) return {status: 'unsupported'}
  if (!root?.hasAttribute('data-sw-next')) return {status: 'unavailable'}
  if (!root.matches('body > #story > #passages')) return {status: 'unsupported'}
  const binding = Object.getOwnPropertyDescriptor(root, Symbol.for('soft-wet.next.bindTheme'))
  if (typeof binding?.value !== 'function') return {status: 'unsupported'}
  if (!collect) return {status: 'available'}

  const overview = bar => {
    const value = bar.getAttribute('data-swn-overview')
    return value === null ? 'unmarked' : ['desk', 'sheet', 'folded'].includes(value) ? value : 'unknown'
  }
  const pages = root.querySelectorAll(':scope > .passage:not(.passage-out)')
  const page = pages.length === 1 ? pages[0] : null
  const bars = document.querySelectorAll('#ui-bar')
  const rail = bars.length === 1 ? bars[0] : null
  const state = {
    status: 'available',
    passage: page ? 'single' : pages.length ? 'ambiguous' : 'missing',
    rail: !rail ? 'unknown' : !rail.hasAttribute('data-sw-next') ? 'unmounted' :
      overview(rail),
    fold: !rail ? 'unknown' : rail.classList.contains('stowed') ? 'stowed' : 'expanded',
    overlay: 'unknown', focus: 'unknown',
    wardrobe: 'unknown', shelf: 'unknown', shop: 'unknown', round: 'unknown'
  }
  // The desk uses a dialog under #passages. Thalia keeps a div in the
  // current passage, even when closed. Never count an outgoing copy.
  const shells = [...root.querySelectorAll('#customOverlayContainer')].filter(el =>
    el.parentElement === root || page?.contains(el))
  const shell = shells.length === 1 ? shells[0] : null
  const marked = root.hasAttribute('data-swn-window')
  const native = root.hasAttribute('data-swn-native-only')
  if (page && shells.length <= 1 && !(marked && native)) {
    if (!shell || !shell.getClientRects().length) state.overlay = marked ? 'unknown' : 'closed'
    else if (shell.matches('dialog[open],div.customOverlayContainer'))
      state.overlay = marked ? 'marked' : native ? 'native-only' : 'unmarked'
  }
  const active = document.activeElement
  if (active) {
    if (active === document.body) state.focus = 'body'
    else if (shell?.contains(active)) state.focus = 'overlay'
    else if (rail?.contains(active)) state.focus = 'rail'
    else if (!root.contains(active)) state.focus = 'other'
    else if (page?.contains(active)) {
      state.focus = active.closest('#wardrobeLinks') ? 'tabs' :
        active.closest('[data-swn-inventory]') ? 'inventory' :
        active.closest('#wardrobeList') ? 'list' :
        active.closest('#clothingShop-div') ? 'shop' :
        active.closest('#listContainer,[data-swn-round-summary],[data-swn-round-plan]') ? 'round' : 'passage'
    }
  }
  if (!page) return state

  // A missing stylesheet alone cannot establish a saved preference.
  function mode(key, value) {
    const n = document.head.querySelectorAll('style[data-swn-module="'+key+'Enabled"]').length
    if (n === 1) return value
    return !n && value === 'unmarked' ? 'style-absent' : 'unknown'
  }
  const count = selector => page.querySelectorAll(selector).length
  if (page.id === 'passage-wardrobe') {
    const tools = page.querySelectorAll('[data-swn-wardrobe-tools]')
    const layouts = [...page.querySelectorAll('[data-swn-wardrobe]')]
    if (page.hasAttribute('data-swn-wardrobe')) layouts.push(page)
    const original = tools[0]?.querySelector(':scope > button[data-swn-original]')
    if (!tools.length && !layouts.length) state.wardrobe = mode('wardrobe', 'unmarked')
    if (tools.length === 1 && !layouts.length && !original && tools[0].matches(':has(> button:only-child)'))
      state.wardrobe = mode('wardrobe', 'manual')
    if (tools.length === 1 && layouts.length === 1 && original && layouts[0].contains(tools[0])) {
      const value = layouts[0].getAttribute('data-swn-wardrobe')
      state.wardrobe = mode('wardrobe', value === 'wide' || value === 'compact' ? value : 'unknown')
    }
    const pane = count('[data-swn-inventory]')
    const aux = count('#wardrobeList[data-swn-aux]')
    const more = page.querySelectorAll('[data-swn-wardrobe-tools] > details[data-swn-more]')
    const enhanced = ['wide', 'compact'].includes(state.wardrobe)
    if (!pane && !aux && !more.length) state.shelf = 'unmarked'
    else if (enhanced && more.length === 1 && count('#wardrobeList') === 1) {
      if (!pane && !aux && more[0].open) state.shelf = 'organize'
      if (pane === 1 && aux === 1 && !more[0].open &&
          count('[data-swn-inventory] + #wardrobeList[data-swn-aux]')) state.shelf = 'projected'
    }
  } else state.wardrobe = state.shelf = 'outside'

  if (page.id === 'passage-clothing-shop') {
    const shops = page.querySelectorAll('#clothingShop-div')
    const manual = count('button[data-swn-shop-restore] + #clothingShop-div')
    const lists = page.querySelectorAll('#clothingShop-div > #clothes-list[data-swn-shop]')
    const store = shops[0]?.hasAttribute('data-swn-store')
    if (shops.length === 1 && lists.length <= 1 && !(manual && (store || lists.length))) {
      const layout = lists[0]?.getAttribute('data-swn-shop')
      state.shop = mode('shop', manual ? 'manual' : !lists.length ? store ? 'store' : 'unmarked' :
        ['browse', 'split', 'sheet'].includes(layout) ? layout : 'unknown')
    }
  } else state.shop = 'outside'

  const raw = count('[data-swn-round-restore]')
  const plan = count('[data-swn-round-plan]')
  const summary = count('[data-swn-round-summary]')
  if (raw === 1 && !plan && !summary) state.round = mode('round', 'manual')
  else if (!raw && plan === 1 && summary <= 1) {
    const edit = page.querySelectorAll('[data-swn-round-plan] > header > button[aria-pressed]')
    const value = edit.length === 1 && edit[0].getAttribute('aria-pressed')
    state.round = mode('round', value === 'true' ? 'focused' : value === 'false' ? 'expanded' : 'plan')
  } else if (!raw && !plan && summary === 1) state.round = mode('round', 'summary')
  else if (!raw && !plan && !summary) {
    const turn = count('#listContainer') || (page.matches('[data-passage="Possessed Fight"]') &&
      count('#next a[data-passage="Possessed Fight"]'))
    state.round = turn ? mode('round', 'unmarked') : 'outside'
  }
  return state
}

module.exports = {
  contractVersion: 1,
  describe: () => ({name: 'soft-wet-next-layout', version: '1.0.0', capabilities: ['layout', 'focus']}),
  detect: ctx => ctx.client.evaluate('(' + inspect + ')(false).status'),
  collect: ctx => ctx.client.evaluate('(' + inspect + ')(true)'),
  redact(result) {
    const status = result?.status
    if (status !== 'available') return {status: ['unavailable', 'unsupported'].includes(status) ? status : 'failed'}
    const out = {status}
    for (const [key, allowed] of Object.entries(fields)) {
      const value = result[key]
      out[key] = allowed.includes(value) ? value : 'unknown'
    }
    return out
  }
}
