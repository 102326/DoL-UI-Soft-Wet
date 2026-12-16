import { accents, palettes, type Preferences } from './preferences'

export const materialFields=['palette','accent','glass','clarity'] as const

// Both draft and saved views derive their material from the same input.
export function material(p: Readonly<Pick<Preferences,typeof materialFields[number]>>) {
  const colors=palettes[p.palette]
  return {
    '--sw-sheet':colors.sheet,
    '--sw-rail':colors.rail,
    '--sw-surface':colors.surface,
    '--sw-well':colors.well,
    '--sw-text':colors.ink,
    '--sw-secondary':colors.muted,
    '--sw-accent': accents[p.accent][1],
    '--sw-density': String(p.glass ? .97 - p.clarity * .006 : 1),
    '--sw-blur': p.glass ? 'blur(26px) saturate(.86)' : 'none'
  }
}
