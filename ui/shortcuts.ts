// Ordered built-ins only. A minus hides an entry without losing its place.
export const shortcutNames={
  character:'角色信息',journal:'日志',wardrobe:'衣柜',mirror:'镜子',
  immersion:'沉浸阅读',history:'阅读回看',settings:'界面设置'
} as const
export type Shortcut=keyof typeof shortcutNames
const keys=Object.keys(shortcutNames)
export const defaultOrder=keys.join(',')

export function validOrder(raw:unknown):raw is string {
  if(typeof raw!=='string' || raw.length>defaultOrder.length+keys.length-1)return false
  const ids=raw.split(',').map(id=>id.replace(/^-/,''))
  return ids.length===keys.length && new Set(ids).size===keys.length &&
    ids.every(id=>Object.hasOwn(shortcutNames,id)) && !raw.includes('-settings')
}
export function shortcuts(order:string){
  return (validOrder(order)?order:defaultOrder).split(',').map(token=>{
    const id=token.replace(/^-/,'') as Shortcut
    return {id,name:shortcutNames[id],shown:!token.startsWith('-')}
  })
}
