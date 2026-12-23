// Work only with the native details store. Never read a save payload, index a
// cloud tab, or infer a vacancy from a disabled button on the current page.
export interface RecordSummary {
  slot:number
  date:number
  title:string
  name:string
  id?:number
}
const object=(n:unknown):n is Record<string,unknown>=>!!n && typeof n==='object' && !Array.isArray(n)
const string=(v:unknown)=>typeof v==='string' && v.length<=4096?v.trim():undefined
export function summaries(rows:unknown){
  if(!Array.isArray(rows))return
  const records=new Map<number,RecordSummary>()
  for(const row of rows){
    if(!object(row) || !object(row.data))return
    const {slot,data}=row
    const {date,metadata}=data
    if(typeof slot!=='number' || !Number.isSafeInteger(slot) || slot<0 || records.has(slot) ||
      typeof date!=='number' || !Number.isSafeInteger(date) || date<=0 || !Number.isFinite(new Date(date).getTime()) ||
      data.id!=='degrees-of-lewdity' || !object(metadata))return
    const title=string(data.title),name=string(metadata.saveName??''),id=metadata.saveId
    if(name===undefined || title===undefined || (id!==undefined && (typeof id!=='number'||!Number.isSafeInteger(id))))return
    records.set(slot,{slot,date,title,name,id})
  }
  return records
}

export function sameRecord(a?:RecordSummary,b?:RecordSummary){
  return a?.slot===b?.slot && a?.date===b?.date && a?.id===b?.id && a?.name===b?.name && a?.title===b?.title
}
export function vacancy(records:ReadonlyMap<number,RecordSummary>,limit:number){
  if(!Number.isSafeInteger(limit) || limit<1 || limit>10000)return
  for(let i=1;i<=limit;i++)if(!records.has(i))return i
}
export function byDate(records:ReadonlyMap<number,RecordSummary>){
  return [...records.values()].sort((a,b)=>b.date-a.date || a.slot-b.slot)
}

export function matching(list:RecordSummary[],query:string,days:number,now=Date.now()){
  const terms=query.trim().toLowerCase().split(/\s+/).filter(Boolean)
  return list.filter(r=>(!days || (now>=r.date && now-r.date<=days*86400000)) &&
    terms.every(t=>(r.name+' '+r.title).toLowerCase().includes(t)))
}
