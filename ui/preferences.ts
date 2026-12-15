// Deliberately separate from the released game's preferences.
const reviewKey = 'soft-wet.next.review.v1'
export const accents = {
  tide: ['潮蓝', '#8fc9fc'],
  sage: ['松绿', '#8dd5bd'],
  iris: ['鸢紫', '#c2acf8'],
  sand: ['浅金', '#edc08b']
} as const
export interface Preferences {
  font: number
  line: number
  gap: number
  controls: number
  glass: boolean
  clarity: number
  accent: keyof typeof accents
  edgeEnabled: boolean
  edgeSwipe: boolean
  edgeSide: 'left' | 'right'
  edgeY: number
}
export const defaults: Readonly<Preferences> = Object.freeze({
  font: 100, line: 165, gap: 12, controls: 100,
  glass: true, clarity: 64, accent: 'tide',
  edgeEnabled: true, edgeSwipe: true, edgeSide: 'right', edgeY: .68
})
export const limits = {
  font: [50, 150, 5], line: [130, 210, 5], gap: [0, 32, 2],
  controls: [85, 140, 5], clarity: [0, 100, 1]
} as const
export type Scale = keyof typeof limits

function decode(value: unknown): Preferences {
  const result = {...defaults}
  if (!value || typeof value !== 'object') return result
  for (const field of Object.keys(limits) as Scale[]) {
    const [min,max,step] = limits[field]
    const n: unknown = Reflect.get(value, field)
    if (typeof n === 'number' && Number.isFinite(n) && n >= min && n <= max && (n-min)%step === 0)
      result[field] = n
  }
  for (const field of ['glass','edgeEnabled','edgeSwipe'] as const) {
    const flag: unknown = Reflect.get(value, field)
    if (typeof flag === 'boolean') result[field] = flag
  }
  if ('edgeSide' in value && (value.edgeSide==='left'||value.edgeSide==='right')) result.edgeSide=value.edgeSide
  if ('edgeY' in value && typeof value.edgeY==='number' && value.edgeY>=0 && value.edgeY<=1) result.edgeY=value.edgeY
  if ('accent' in value && typeof value.accent === 'string' && Object.hasOwn(accents, value.accent))
    result.accent = value.accent as Preferences['accent']
  return result
}

type Field = keyof Preferences
const fields = Object.keys(defaults) as Field[]

// Compute against the snapshot taken when editing began, never against a
// newer view that may already contain changes from another control.
export function preferenceChanges(base: Readonly<Preferences>, draft: Readonly<Preferences>) {
  const patch: Partial<Preferences> = {}
  fields.forEach(<K extends Field>(field: K) => {
    if (draft[field] !== base[field]) patch[field] = draft[field]
  })
  return patch
}

export function preferences(storage: () => Pick<Storage,'getItem'|'setItem'>, key=reviewKey) {
  const listeners = new Set<(changed: readonly Field[]) => void>()
  let notifying = 0
  function readRecord(): Record<string,unknown> {
    const text = storage().getItem(key)
    if (text !== null) {
      try {
        const data: unknown = JSON.parse(text)
        if (data && typeof data === 'object' && !Array.isArray(data)) return {...data}
      } catch { /* Recover on an explicit save, never on mount. */ }
    }
    return {}
  }
  let raw: Record<string,unknown> | undefined
  try { raw = readRecord() } catch { /* Retry unavailable storage before writing. */ }
  let saved = decode(raw)

  return {
    read: () => ({...saved}),
    subscribe<K extends Field>(scope: readonly K[], listener: (p: Readonly<Pick<Preferences,K>>) => void) {
      const keys = [...scope]
      function send() {
        const view = Object.fromEntries(keys.map(k => [k, saved[k]])) as Pick<Preferences,K>
        notifying++
        try { listener(view) } finally { notifying-- }
      }
      const notify = (changed: readonly Field[]) => {
        if (keys.some(k => changed.includes(k))) send()
      }
      listeners.add(notify)
      try { send() } catch (error) { listeners.delete(notify); throw error }
      return () => { listeners.delete(notify) }
    },
    commit(patch: Partial<Preferences>) {
      if (notifying) throw Error('Cannot save preferences inside a preference listener')
      // Reading a newer format may fall back. An invalid edit must fail as a
      // unit instead of silently resetting one field and saving the others.
      const checked = decode(patch)
      for (const [name,value] of Object.entries(patch)) {
        if (!Object.hasOwn(checked,name) || checked[name as Field] !== value)
          throw Error('Invalid preference edit')
      }
      const edits = preferenceChanges(saved, {...saved,...patch})
      if (!Object.keys(edits).length) return
      const record = {...(raw ?? readRecord()),...edits}
      const next = decode(record)
      const changed = fields.filter(k => saved[k] !== next[k])
      storage().setItem(key, JSON.stringify(record))
      raw = record
      saved = next
      for (const notify of [...listeners]) {
        if (!listeners.has(notify)) continue
        try { notify(changed) } catch { console.error('Preference view update failed') }
      }
    }
  }
}
export type PreferenceStore = ReturnType<typeof preferences>
