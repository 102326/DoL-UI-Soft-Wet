// Used exclusively by the offline material comparison page.
import type * as Graphics from '../host/graphics'
import type { PreferenceStore, Preferences } from './preferences'
import type { Scene } from './studio'
import source from './current.frag?raw'

const palettes = {
  dusk: [1,.73,.37],
  rain: [.29,.77,1],
  moon: [1,.28,.21]
} as const

export function mount(host:typeof Graphics, store:PreferenceStore, rail:HTMLElement,
                      bar:HTMLElement, clock:()=>number) {
  const doc = rail.ownerDocument
  const narrow = doc.defaultView!.matchMedia('(max-width:760px)')
  const silk = doc.createElement('div')
  silk.setAttribute('aria-hidden','true')
  silk.style.cssText='position:absolute;inset:0 0 auto;pointer-events:none;z-index:-1;overflow:hidden;border-radius:inherit'
  let scene:Scene='rain', enabled=true, paused=false, closed=false
  let sheet:HTMLElement|undefined, draft:Pick<Preferences,'glass'|'clarity'>|undefined
  let current:ReturnType<typeof host.mountGraphic>=null
  function place(){
    if(closed)return
    const target=sheet ?? (narrow.matches ? bar : rail)
    if(silk.parentElement!==target)target.prepend(silk)
    silk.style.height=sheet?'142px':narrow.matches?'100%':'214px'
    current?.invalidate()
  }
  function sync(){
    if(closed)return
    const prefs=draft ?? store.read()
    silk.hidden=!enabled || !prefs.glass
    silk.style.opacity=String(.48+prefs.clarity*.0052)
    const color=palettes[scene].map(v=>Math.round(v*255)).join(' ')
    silk.style.background='radial-gradient(ellipse at 76% 0%, rgb('+color+' / .2), transparent 65%)'
    if(silk.hidden) { current?.release();current=null;return }
    current ??= host.mountGraphic(silk,host.fragment(source,()=>palettes[scene]),clock)
    current?.pause(paused)
    current?.invalidate()
  }
  place()
  const unsub=store.subscribe(['glass','clarity'],sync)
  narrow.addEventListener('change',place)
  return {
    show(slot?:HTMLElement){sheet=slot;draft=undefined;place();sync()},
    update(value:typeof draft){draft=value;sync()},
    light(value:boolean){enabled=value;sync()},
    select(value:Scene){scene=value;sync()},
    pause(value:boolean){paused=value;current?.pause(value)},
    release(){
      closed=true
      unsub()
      narrow.removeEventListener('change',place)
      current?.release();silk.remove()
    }
  }
}
