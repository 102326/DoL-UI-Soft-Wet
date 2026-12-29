import css from './glass-edges.css?inline'
import {daylight,type environment} from '../weather/conditions'

const sun={
  dawn:['清晨','255 200 153',20],
  day:['白天','210 237 255',39],
  dusk:['黄昏','255 164 105',77],
  night:['夜间','131 165 244',65]
} as const

// A single static highlight for eligible glass frames. No computed data
// from the game enters CSS. The four swatches and geometry are local.
export function windowLight(){
  let style:HTMLStyleElement|undefined
  function clear(){
    style?.remove()
    style=undefined
  }
  function update(sky:ReturnType<typeof environment>,clock:string|undefined,strength:number){
    const time=sky && daylight(clock)
    if(!time || !sky){clear();return}
    const [label,hue,x]=sun[time]
    const amount=strength/100*(sky.outside?1:.65)*(sky.effect ? .8 : 1)
    const key=time+'-'+amount
    if(!style){
      style=document.createElement('style')
      style.textContent='body > [data-sw-next-tools],body > #story > #passages[data-sw-next][data-swn-window] #customOverlayContainer {}'
      document.head.append(style)
    }
    if(style.dataset.swnLight!==key){
      const rule=style.sheet?.cssRules[0]
      if(!(rule instanceof CSSStyleRule)){clear();return}
      style.dataset.swnLight=key
      rule.style.setProperty('--swn-window-light',
        'radial-gradient(ellipse 59% 25px at '+x+'% 0%,rgb('+hue+' / '+amount*.23+'),transparent) no-repeat,'+
        'radial-gradient(ellipse 44% 2px at '+x+'% 0%,rgb('+hue+' / '+amount*.68+'),transparent) no-repeat')
    }
    return label
  }
  return {update,clear}
}

// The only background-image in our private stylesheet belongs to the two
// rim pseudos. Never search or edit sheets supplied by the game or a mod.
function paintRule(rules:CSSRuleList):CSSStyleDeclaration|undefined{
  for(const rule of rules){
    if(rule instanceof CSSStyleRule && rule.style.backgroundImage==='none')return rule.style
    if('cssRules' in rule){
      const inner=paintRule((rule as CSSGroupingRule).cssRules)
      if(inner)return inner
    }
  }
}

// Re-resolving a large data URL in var() on both animated pseudos can
// stall unrelated inputs. Parse the three planes once for both roots.
export function attachTexture(root:ShadowRoot,url:string){
  const sheet=new CSSStyleSheet()
  sheet.replaceSync(css)
  const rule=paintRule(sheet.cssRules)
  if(!rule)throw Error('Missing glass texture rule')
  const image='url("'+url+'")'
  rule.backgroundImage=[image,image,image].join(',')
  if(rule.backgroundImage==='none')throw Error('Cannot bind glass texture')
  const remove=adoptGlassStyle(root,sheet)
  return ()=>{
    rule.removeProperty('background-image')
    remove()
  }
}

export function adoptGlassStyle(root:ShadowRoot,sheet:CSSStyleSheet){
  const owners=[document,root]
  function release(){
    for(const owner of owners){
      const sheets=owner.adoptedStyleSheets
      const index=sheets.indexOf(sheet)
      if(index>=0)sheets.splice(index,1)
    }
  }
  try{
    for(const owner of owners)owner.adoptedStyleSheets.push(sheet)
    return release
  }catch(error){
    release()
    throw error
  }
}
