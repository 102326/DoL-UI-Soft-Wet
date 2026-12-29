export const labels={rain:'雨',snow:'雪',fog:'雾'}
export type Effect=keyof typeof labels
export interface Signals {
  outside?:unknown
  combat?:unknown
  precipitation?:unknown
  fog?:unknown
}

export function condition(s:Signals):Effect|undefined {
  if(s.combat!==0 || (s.outside!==0 && s.outside!==1) ||
    (s.precipitation!=='rain' && s.precipitation!=='snow' && s.precipitation!=='none'))return
  const foggy=typeof s.fog==='number' && s.fog>=.3 && s.fog<=1
  return s.precipitation!=='none'?s.precipitation:foggy?'fog':undefined
}

// Ignore unrelated clock labels, including an unrecognised 12-hour clock.
export function daylight(value:string|undefined){
  if(!value || !/^(?:[01]?\d|2[0-3]):[0-5]\d$/.test(value))return
  const hour=parseInt(value,10)
  return hour<5 || hour>=19?'night':hour<9?'dawn':hour<16?'day':'dusk'
}

// Read the game's current precipitation. Its isSnow flag describes ground cover.
export function environment(passages:HTMLElement|undefined){
  if(!passages?.matches('#passages[data-sw-next]:not([data-swn-immersive])') || !passages.isConnected ||
    typeof Reflect.get(passages,Symbol.for('soft-wet.next.bindTheme'))!=='function')return
  const pages=passages.querySelectorAll<HTMLElement>(':scope > .passage:not(.passage-out)')
  const page=pages[0]
  if(!page || pages.length!==1 || !page.dataset.passage ||
    page.matches('[hidden],[data-sw-owner],[data-sf-owner],#passage-start,#passage-start2') ||
    /^(?:start\d*|title|intro|orphanage intro)$|\b(?:wardrobe|shops?|shopping|store|market|boutique|fight|combat)\b/i.test(page.dataset.passage) ||
    page.querySelector('.error,#wardrobeList,#clothingShop-div,#clothes-list,#next a[data-passage]'))return
  try{
    const state=Reflect.get(window,'SugarCube')?.State
    const game=state?.variables
    const w=Reflect.get(window,'Weather')
    if(state?.passage!==page.dataset.passage || !game?.weatherObj || !w ||
      game.combat!==0 || (game.outside!==0 && game.outside!==1))return
    const {precipitation,fog}=w
    const effect=condition({outside:game.outside,combat:game.combat,precipitation,fog})
    // Dry weather and an unavailable signal used to both produce no ribbon.
    // Only confirmed dry weather can light a clear window.
    if(!effect && (precipitation!=='none'||typeof fog!=='number'||!(fog>=0&&fog<.3)))return
    return {effect,outside:game.outside===1}
  }catch{ return }
}

export function scene(passages:HTMLElement|undefined){
  return environment(passages)?.effect
}
