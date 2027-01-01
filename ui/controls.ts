import {html,nothing} from 'lit'
import {defaults,limits,type Scale} from './preferences'

// Chromium can retain a retired group via the shared shadow root.
export function releaseRadios(node:HTMLElement,name?:string){
  for(const input of node.querySelectorAll<HTMLInputElement>('input[type=radio]')){
    if(!name || name===input.name)input.removeAttribute('name')
  }
}

export function toggle(id:string|undefined,label:string,value:boolean,change:(next:boolean)=>void,disabled=false){
  return html`<label class="toggle" data-setting=${id??nothing}>${label}
    <input type="checkbox" role="switch" .checked=${value} ?disabled=${disabled}
      @change=${(e:Event)=>change((e.target as HTMLInputElement).checked)}>
  </label>`
}
export function segments<T extends string>(name:string,label:string,options:ReadonlyArray<readonly [T,string]>,
    current:T,change:(next:T)=>void,disabled=false){
  return html`<div class="segments" role="radiogroup" aria-label=${label}>
    ${options.map(([value,text])=>html`<label><input type="radio" name=${name} .value=${value}
      ?disabled=${disabled} .checked=${current===value} @change=${()=>change(value)}>${text}</label>`)}
  </div>`
}
export function scale(field:Scale,label:string,unit:string,value:number,change:(next:number)=>void,disabled=false){
  const [min,max,step]=limits[field]
  const percent=(n:number)=>(n-min)*100/(max-min)+'%'
  const ticks=(max-min)/(field==='clarity'?5:step)
  return html`
    <div class="scale" data-field=${field}>
      <label for=${'scale-'+field}>${label}</label>
      <button type="button" class="sw-action step minus" aria-label=${'减小'+label} ?disabled=${disabled || value<=min} @click=${()=>{change(Math.max(min,value-step))}}>
        <svg aria-hidden="true" viewBox="0 0 20 20"><path d="M4 10h12"></path></svg>
      </button>
      ${field==='column' && value===max?html`<output for=${'scale-'+field}>铺满</output>`:html`<output for=${'scale-'+field}>${value}<small>${unit}</small></output>`}
      <button type="button" class="sw-action step plus" aria-label=${'增大'+label} ?disabled=${disabled || value>=max} @click=${()=>{change(Math.min(max,value+step))}}>
        <svg aria-hidden="true" viewBox="0 0 20 20"><path d="M4 10h12M10 4v12"></path></svg>
      </button>
      <div class="track">
        <span class="indices" aria-hidden="true">
          ${Array.from({length:ticks+1},(_,i)=>html`<i class="${i%5===0 || i===ticks?'major':''}"></i>`)}
          <b style="left:${percent(defaults[field])}"></b>
        </span>
        <input id=${'scale-'+field} type="range" aria-label=${label} aria-valuetext=${field==='column' && value===max ? '铺满': value + unit} min=${min} max=${max} step=${step} ?disabled=${disabled} .value=${String(value)} @input=${(e:Event)=>change((e.target as HTMLInputElement).valueAsNumber)} style="--progress:${percent(value)}">
      </div>
    </div>
  `
}
