// Read only the current native fields. Disabled choices, their values and
// any secondary selectors remain entirely under the game's control.
export type RoundField=HTMLInputElement|HTMLSelectElement
export const clean=(s:string)=>s.trim().replace(/\s+/g,' ')
const foreign='[data-sf-owner],[data-sw-owner],[onclick],[role],[contenteditable],[tabindex]:not(select,input)'

function listbox(el:HTMLSelectElement,id:string){
  return el.name===id && el.id===id && !el.multiple && el.classList.contains('macro-listbox') &&
    el.options.length>0 && !el.querySelector(':not(option)') &&
    !el.matches(foreign) && !el.querySelector(foreign)
}

// Tutorial rounds add a second target to a hand choice. The group is
// still native only if the selector belongs to this hand and label.
export function additionalChoice(node:HTMLElement,id:string,select:HTMLSelectElement){
  const label=select.closest('label')
  if(!label || label.parentElement!==node || label.querySelectorAll('input,textarea,select,button,a').length!==2 ||
    !label.control?.matches('input.macro-radiobutton[type=radio][name="radiobutton-'+id+'"]') ||
    label.matches(foreign) || label.querySelector(foreign))return false
  if(id==='mouthaction')return listbox(select,'listbox-askaction') && select.matches('label > div#askDifficulty > select')
  const side=id==='leftaction'?'left':id==='rightaction'?'right':undefined
  return !!side && listbox(select,'listbox-undress'+side+'target') && select.parentElement===label
}

// List controls do not contain radio labels. Reject mixed or injected
// actions so an unfamiliar group is never hidden by focus editing.
export function listField(node:HTMLElement){
  if(!node.matches('div.listsControl,div.limitedListsControl') ||
     node.matches(foreign) || node.querySelector(foreign))return
  const [head,...rest]=node.children
  // The opening tutorial may insert a plain warning between the status
  // and the selector. Never fold a replacement control or a nested link.
  if(node.id==='mouthaction' && rest.length===3){
    const notice=rest.shift()!
    if(!notice.matches('span.red') || notice.attributes.length!==1 ||
       notice.childElementCount || !notice.textContent.trim())return
  }
  if(rest.length!==2)return
  const [wrap,tail]=rest
  if(!head?.matches('span') || head.childElementCount || !head.textContent.trim() ||
     !wrap?.matches('span.flavorText') || wrap.id!==node.id+'Select' ||
     !tail?.matches('div') || tail.id!==node.id+'Difficulty' ||
     tail.querySelector(':not(span,br)'))return
  const field=wrap.firstElementChild
  if(field instanceof HTMLSelectElement && wrap.childElementCount===1 && listbox(field,'listbox-'+node.id))return field
}

export function choiceText(field:RoundField){
  if(field instanceof HTMLSelectElement)return clean(field.selectedOptions[0]?.textContent??'')
  const label=field.closest('label')
  const action=label?.querySelector(':scope > span')?.textContent
  const value=label?.querySelector('select')?.selectedOptions[0]?.textContent
  return clean((action??label?.textContent??'').replace(/\s*\|$/,'')+(value?' '+value:''))
}
