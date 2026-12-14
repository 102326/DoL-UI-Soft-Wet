import type * as Graphics from '../host/graphics'
import type { PreferenceStore, Preferences } from './preferences'
import { night } from './night'
import type * as Lab from './light-lab'

export type Scene = 'dusk'|'rain'|'moon'
type Layer = ReturnType<typeof Graphics.mountGraphic>
type Glass = Pick<Preferences,'glass'|'clarity'>
export type DressSheet = (slot:HTMLElement) => {update(value:Glass):void; release():void}

export function mountStudio(host:typeof Graphics, store: PreferenceStore,
                            art: HTMLElement, rail: HTMLElement, bar: HTMLElement, lab?:typeof Lab) {
  const doc = art.ownerDocument, view = doc.defaultView!
  const reduced = view.matchMedia('(prefers-reduced-motion:reduce)')
  let scene:Scene='rain', paused=false, closed=false
  let sheet:HTMLElement|undefined
  let panorama:Layer=null
  let frozen=reduced.matches
  let anchor = view.performance.now(), offset=0
  function clock() {
    return offset + (paused || frozen ? 0 : (view.performance.now()-anchor)/1000)
  }
  function syncClock() {
    offset=clock()
    frozen=reduced.matches
    anchor=view.performance.now()
    panorama?.invalidate()
  }
  const comparison=lab?.mount(host,store,rail,bar,clock)
  const dress: DressSheet = slot => {
    sheet=slot
    panorama?.suspend(true)
    comparison?.show(slot)
    return {
      update(value) { if(sheet===slot)comparison?.update(value) },
      release(){
        if(sheet!==slot)return
        sheet=undefined
        comparison?.show()
        panorama?.suspend(false)
      }
    }
  }
  function select(value: Scene) {
    if(closed || !['rain','moon','dusk'].includes(value))return
    scene=value
    if (scene==='dusk') {
      panorama?.release()
      panorama=null
    } else {
      panorama ??= host.mountGraphic(art,night(()=>scene==='moon'),clock)
      panorama?.invalidate()
    }
    panorama?.pause(paused);panorama?.suspend(!!sheet)
    comparison?.select(value)
  }
  select(scene)
  reduced.addEventListener('change',syncClock)
  return {
    dress,select,
    light:comparison?.light,
    pause(value:boolean){
      if(paused===value)return
      offset=clock();anchor=view.performance.now();paused=value
      panorama?.pause(value);comparison?.pause(value)
    },
    release(){
      if(closed)return
      closed=true
      reduced.removeEventListener('change',syncClock)
      comparison?.release();panorama?.release()
    }
  }
}
