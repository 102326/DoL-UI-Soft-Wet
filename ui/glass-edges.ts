import css from './glass-edges.css?inline'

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
