export const modes={off:'关闭',static:'静态',light:'轻动态'}
export type Mode=keyof typeof modes
export interface Preference {mode:Mode;strength:number}
export const choices=Object.entries(modes) as [Mode,string][]
export const strengthRange=[10,100,5] as const
export const validMode=(mode:unknown):mode is Mode=>typeof mode==='string' && Object.hasOwn(modes,mode)

// Read the old optional package once as a fallback. Never rewrite its
// settings; an older test build must still be able to read them on rollback.
export function previous(store:Pick<Storage,'getItem'>):Preference|undefined{
  try{
    const p=JSON.parse(store.getItem('soft-wet.weather.v1')??'null')
    const [min,max,step]=strengthRange
    if(p && validMode(p.mode) && Number.isInteger(p.strength) &&
      p.strength>=min && p.strength<=max && p.strength%step===0)return {mode:p.mode,strength:p.strength}
  }catch{ /* A malformed or blocked record cannot enable weather. */ }
}
