import { accents, type Preferences } from './preferences'

// Both draft and saved views derive their material from the same input.
export function material(p: Readonly<Pick<Preferences,'accent'|'glass'|'clarity'>>) {
  return {
    '--sw-accent': accents[p.accent][1],
    '--sw-density': String(p.glass ? .97 - p.clarity * .006 : 1),
    '--sw-blur': p.glass ? 'blur(26px) saturate(.86)' : 'none'
  }
}
