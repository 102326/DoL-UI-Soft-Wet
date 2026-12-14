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
  font: [80, 150, 5], line: [130, 210, 5], gap: [0, 32, 2],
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

export function preferences(storage: () => Pick<Storage,'getItem'|'setItem'>, key=reviewKey) {
  const listeners = new Set<() => void>()
  let saved = {...defaults}
  try { saved = decode(JSON.parse(storage().getItem(key) ?? 'null')) }
  catch { /* An unavailable or malformed record never gets written on mount. */ }
  return {
    read: () => ({...saved}),
    subscribe(listener: (value: Readonly<Preferences>) => void) {
      const notify = () => listener({...saved})
      listeners.add(notify)
      try { notify() } catch (error) { listeners.delete(notify); throw error }
      return () => { listeners.delete(notify) }
    },
    commit(draft: Preferences) {
      const next = decode(draft)
      storage().setItem(key, JSON.stringify(next))
      saved = next
      // A failed view must not turn a successful write into a storage error.
      for (const notify of [...listeners]) {
        if (!listeners.has(notify)) continue
        try { notify() } catch (error) { console.error('Preference view update failed', error) }
      }
    }
  }
}
export type PreferenceStore = ReturnType<typeof preferences>
