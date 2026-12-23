export const modes={off:'关闭',static:'静态',light:'轻动态'}
export type Mode=keyof typeof modes
export interface Preference {mode:Mode;strength:number}
const key='soft-wet.weather.v1'
export function read():Preference{
  try{
    const p=JSON.parse(localStorage.getItem(key)??'null')
    if(p && typeof p.mode==='string' && Object.hasOwn(modes,p.mode) &&
      Number.isInteger(p.strength) && p.strength>=10 && p.strength<=100 && p.strength%5===0)
      return {mode:p.mode,strength:p.strength}
  }catch{ /* An unreadable preference never enables the effect. */ }
  return {mode:'off',strength:60}
}
export function save(p:Preference){
  try{
    localStorage.setItem(key,JSON.stringify(p))
    return true
  }catch{return false}
}
