import {previous, strengthRange, validMode, type Mode} from '../weather/preferences.ts'
import {defaultOrder,validOrder} from './shortcuts.ts'

// Deliberately separate from the released game's preferences.
const reviewKey = 'soft-wet.next.review.v1'
export const accents = {
  tide: ['潮蓝', '#8fc9fc'],
  sage: ['松绿', '#8dd5bd'],
  iris: ['鸢紫', '#c2acf8'],
  sand: ['浅金', '#edc08b']
} as const
// RGB channels let each glass surface keep its own opacity. Shared tool
// windows consume only the opaque surface and ink, plus the player's accent.
export const palettes = {
  ink: {
    name:'墨线', sheet:'23 24 27', rail:'26 30 37', window:'28 32 40',
    surface:'#20232a', raised:'#20242c', well:'#0d0f12', ink:'#edf1f8', muted:'#b3bcc9'
  },
  pine: {
    name:'松影', sheet:'19 31 30', rail:'22 40 38', window:'24 43 40',
    surface:'#1d302c', raised:'#203630', well:'#091614', ink:'#e4f3eb', muted:'#afc8be'
  },
  dusk: {
    name:'暮砂', sheet:'35 27 25', rail:'44 34 31', window:'46 36 32',
    surface:'#352924', raised:'#3b2f29', well:'#1a100d', ink:'#f7ece1', muted:'#d5bfb1'
  }
} as const
// 1.0 preserves unknown keys. Keep all new fields under one key so old
// installs can still edit their own preferences without losing these.
export const shopTypes={game:'沿用游戏',feminine:'女性及中性',female:'仅女性',masculine:'男性及中性',all:'全部'} as const
export type ShopType=keyof typeof shopTypes
const nextDefaults={
  shortcutOrder:defaultOrder,shortcutLayout:'edge' as 'edge'|'bottom',
  shopType:'game' as ShopType,weatherMode:'off' as Mode,weatherStrength:60,rainFlow:false,prismMotion:false,
  shopEnabled:true,wardrobeEnabled:true,roundEnabled:true,overlaysEnabled:true,choicesEnabled:true,
  compactStats:false,readingCue:false,column:54,choiceAlign:'left' as 'left'|'center',fontName:'',customColor:''
}
type NextPreferences=typeof nextDefaults
export interface Preferences extends NextPreferences {
  font: number
  typeface: string
  line: number
  gap: number
  controls: number
  glass: boolean
  clarity: number
  palette: keyof typeof palettes
  accent: keyof typeof accents
  edgeEnabled: boolean
  edgeSwipe: boolean
  edgeSide: 'left' | 'right'
  edgeY: number
}
export const defaults: Readonly<Preferences> = Object.freeze({
  ...nextDefaults,
  font: 100, typeface:'', line: 165, gap: 12, controls: 100,
  glass: true, clarity: 64, palette: 'ink', accent: 'tide',
  edgeEnabled: true, edgeSwipe: true, edgeSide: 'right', edgeY: .68
})
export const limits = {
  column:[24,84,2], font: [50, 150, 5], line: [130, 210, 5], gap: [0, 32, 2],
  controls: [85, 140, 5], clarity: [0, 100, 1], weatherStrength:strengthRange
} as const
export type Scale = keyof typeof limits

// Restrict user-supplied CSS to one quoted family name or one RGB color.
export const validFontName=(name:string)=>name.length<=80 && name===name.trim() &&
  /^[\p{L}\p{M}\p{N} _.,()'\-]+$/u.test(name) && !/^swn-/i.test(name)
export const validColor=(color:string)=>/^#[a-f\d]{6}$/i.test(color)

function decode(value: unknown): Preferences {
  const result = {...defaults}
  if (!value || typeof value !== 'object') return result
  for (const field of Object.keys(limits) as Scale[]) {
    const [min,max,step] = limits[field]
    const n: unknown = Reflect.get(value, field)
    if (typeof n === 'number' && Number.isFinite(n) && n >= min && n <= max && (n-min)%step === 0)
      result[field] = n
  }
  for (const field of ['glass','edgeEnabled','edgeSwipe','compactStats','readingCue','rainFlow','prismMotion',
    'shopEnabled','wardrobeEnabled','roundEnabled','overlaysEnabled','choicesEnabled'] as const) {
    const flag: unknown = Reflect.get(value, field)
    if (typeof flag === 'boolean') result[field] = flag
  }
  if('weatherMode' in value && validMode(value.weatherMode))result.weatherMode=value.weatherMode
  if('shortcutLayout' in value && (value.shortcutLayout==='bottom'||value.shortcutLayout==='edge'))result.shortcutLayout=value.shortcutLayout
  if('shortcutOrder' in value && validOrder(value.shortcutOrder))result.shortcutOrder=value.shortcutOrder
  if ('shopType' in value && typeof value.shopType==='string' && Object.hasOwn(shopTypes,value.shopType))
    result.shopType=value.shopType as ShopType
  if ('choiceAlign' in value && (value.choiceAlign==='left'||value.choiceAlign==='center'))result.choiceAlign=value.choiceAlign
  if ('fontName' in value && typeof value.fontName==='string' && validFontName(value.fontName))result.fontName=value.fontName
  if ('customColor' in value && typeof value.customColor==='string' && validColor(value.customColor))result.customColor=value.customColor
  if ('edgeSide' in value && (value.edgeSide==='left'||value.edgeSide==='right')) result.edgeSide=value.edgeSide
  if ('edgeY' in value && typeof value.edgeY==='number' && value.edgeY>=0 && value.edgeY<=1) result.edgeY=value.edgeY
  if ('typeface' in value && typeof value.typeface==='string' && /^[a-f0-9]{32}$/.test(value.typeface))
    result.typeface=value.typeface
  if ('palette' in value && typeof value.palette === 'string' && Object.hasOwn(palettes, value.palette))
    result.palette = value.palette as Preferences['palette']
  if ('accent' in value && typeof value.accent === 'string' && Object.hasOwn(accents, value.accent))
    result.accent = value.accent as Preferences['accent']
  return result
}

type Field = keyof Preferences
const fields = Object.keys(defaults) as Field[]

function extension(record:Record<string,unknown>){
  const data=record.next2
  return data && typeof data==='object' && !Array.isArray(data)?data:{}
}

function fromRecord(record:Record<string,unknown>){
  const extra=extension(record)
  const values={...record}
  for(const key of Object.keys(nextDefaults))values[key]=Reflect.get(extra,key)
  return decode(values)
}

function merge(record:Record<string,unknown>,edits:Partial<Preferences>){
  let extra:Record<string,unknown>|undefined
  for(const [name,value] of Object.entries(edits)){
    if(Object.hasOwn(nextDefaults,name)){
      extra??={...extension(record)}
      extra[name]=value
    }else record[name]=value
  }
  if(extra)record.next2=extra
  return record
}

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
  function readRecord(store:Pick<Storage,'getItem'>): Record<string,unknown> {
    const text = store.getItem(key)
    let record:Record<string,unknown>={}
    if (text !== null) {
      try {
        const data: unknown = JSON.parse(text)
        if (!data || typeof data !== 'object' || Array.isArray(data))return {}
        record={...data}
      } catch { return {} }
    }
    const extra=extension(record)
    if(key==='soft-wet.next.game.v1' && !('weatherMode' in extra || 'weatherStrength' in extra)){
      const old=previous(store)
      if(old)record.next2={...extra,weatherMode:old.mode,weatherStrength:old.strength}
    }
    return record
  }
  let saved = {...defaults}
  try { saved = fromRecord(readRecord(storage())) } catch { /* Retry unavailable storage before writing. */ }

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
      // A different page may have saved since this view opened. Keep
      // its unedited fields, including keys this build doesn't know.
      const store = storage()
      const record = merge(readRecord(store),edits)
      const next = fromRecord(record)
      const changed = fields.filter(k => saved[k] !== next[k])
      store.setItem(key, JSON.stringify(record))
      saved = next
      for (const notify of [...listeners]) {
        if (!listeners.has(notify)) continue
        try { notify(changed) } catch { console.error('Preference view update failed') }
      }
    }
  }
}
export type PreferenceStore = ReturnType<typeof preferences>
