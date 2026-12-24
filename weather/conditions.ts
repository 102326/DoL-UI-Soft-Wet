export const labels={rain:'雨',snow:'雪',fog:'雾',condensation:'窗上凝水'}
export type Effect=keyof typeof labels
export interface Signals {
  outside?:unknown
  combat?:unknown
  precipitation?:unknown
  fog?:unknown
  temperature?:unknown
  insideTemperature?:unknown
}

export function condition(s:Signals):Effect|undefined {
  if(s.combat!==0 || (s.outside!==0 && s.outside!==1) ||
    (s.precipitation!=='rain' && s.precipitation!=='snow' && s.precipitation!=='none'))return
  const foggy=typeof s.fog==='number' && s.fog>=.3 && s.fog<=1
  if(s.outside===1){
    if(s.precipitation!=='none')return s.precipitation
    if(foggy)return 'fog'
  }else if((s.precipitation!=='none'||foggy) &&
    typeof s.temperature==='number' && Number.isFinite(s.temperature) &&
    typeof s.insideTemperature==='number' && Number.isFinite(s.insideTemperature) &&
    s.insideTemperature-s.temperature>=8)return 'condensation'
}

// Read the game's current precipitation. Its isSnow flag describes ground cover.
export function scene(passages:HTMLElement|undefined){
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
    return condition({
      outside:game.outside,combat:game.combat,precipitation:w.precipitation,fog:w.fog,
      temperature:game.outside===0?w.temperature:undefined,
      insideTemperature:game.outside===0?w.insideTemperature:undefined
    })
  }catch{ return }
}
