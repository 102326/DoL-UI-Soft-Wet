import { accents, palettes, type Preferences } from './preferences'

export const materialFields=['palette','accent','glass','clarity'] as const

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
    '--swn-accent': accents[p.accent][1],
    '--swn-density': String(p.glass ? .97 - p.clarity * .006 : 1),
    '--swn-blur': p.glass ? 'blur(26px) saturate(.86)' : 'none'
  }
}
