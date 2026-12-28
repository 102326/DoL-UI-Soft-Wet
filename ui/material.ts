import {readableAccent} from './accent'
import { accents, palettes, type Preferences } from './preferences'

export const materialFields=['palette','accent','customColor','glass','clarity'] as const

export function accentValue(p:Pick<Preferences,'palette'|'accent'|'customColor'>){
  const base=palettes[p.palette]
  return p.customColor?readableAccent(p.customColor,base.raised,base.ink):accents[p.accent][1]
}

// Both draft and saved views derive their material from the same input.
export function material(p: Readonly<Pick<Preferences,typeof materialFields[number]>>) {
  const colors=palettes[p.palette]
  return {
    '--swn-sheet':colors.sheet,
    '--swn-rail':colors.rail,
    '--swn-surface':colors.surface,
    '--swn-window':colors.window,
    '--swn-raised':colors.raised,
    '--swn-border-subtle':'#dce7ff1a',
    '--swn-fill-subtle':'#edf3ff08',
    '--swn-sheen':'#e0eaff07',
    '--swn-well':colors.well,
    '--swn-text':colors.ink,
    '--swn-secondary':colors.muted,
    '--swn-accent':accentValue(p),
    '--swn-control-font':'system-ui,"Microsoft YaHei",sans-serif',
    '--swn-control-radius':'10px',
    '--swn-tab-mark':'min(48%,3.25rem)',
    '--swn-tab-shadow':'inset 0 1px color-mix(in srgb,var(--swn-accent) 22%,transparent)',
    '--swn-control':'color-mix(in srgb,var(--swn-raised) 94%,var(--swn-text))',
    '--swn-stroke':'color-mix(in srgb,var(--swn-secondary) 35%,var(--swn-raised))',
    '--swn-current':'color-mix(in srgb,var(--swn-accent) 14%,var(--swn-raised))',
    '--swn-emphasis':'color-mix(in srgb,var(--swn-accent) 68%,var(--swn-raised))',
    '--swn-hover':'color-mix(in srgb,var(--swn-raised) 87%,var(--swn-text))',
    '--swn-pressed':'color-mix(in srgb,var(--swn-accent) 23%,var(--swn-raised))',
    '--swn-danger':'#ffb0a8',
    '--swn-primary-text':'#16181a',
    '--swn-density': String(p.glass ? .96 - p.clarity * .0065 : 1),
    '--swn-blur': p.glass ? 'blur(24px) saturate(1.28)' : 'none',
    '--swn-rim-light':p.glass?'radial-gradient(ellipse 75% 72px at 32% 0%,#f6fbff0d,transparent)':'none'
  }
}
