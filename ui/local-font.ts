import type {PreferenceStore, Preferences} from './preferences'

// Binary data stays in this origin. Open a short transaction only for a
// saved font, never for a preview or the default reading style.
function file(id:string, edit?:ArrayBuffer | null) {
  return new Promise<unknown>((resolve,reject)=>{
    const request=indexedDB.open('soft-wet.next.reading',1)
    request.onupgradeneeded=()=>request.result.createObjectStore('fonts')
    request.onerror=()=>reject(request.error)
    request.onsuccess=()=>{
      const db=request.result
      try{
        const tx=db.transaction('fonts',edit===undefined?'readonly':'readwrite')
        const fonts=tx.objectStore('fonts')
        const op=edit===undefined?fonts.get(id):edit===null?fonts.delete(id):fonts.put(edit,id)
        tx.oncomplete=()=>resolve(op.result)
        tx.onabort=()=>reject(tx.error)
      }catch(error){reject(error)}
      finally {db.close()}
    }
  })
}

const maxSize=32*1024*1024
async function decode(id:string,bytes:unknown){
  if(!(bytes instanceof ArrayBuffer) || bytes.byteLength<12 || bytes.byteLength>maxSize)
    throw Error('Invalid font size')
  const signature=new DataView(bytes).getUint32(0)
  if(signature!==0x00010000 && signature!==0x74727565)throw Error('Expected TrueType')
  return new FontFace('swn-'+id,bytes).load()
}
const remove=(key:string)=>file(key,null).catch(()=>console.warn('Unused reading font could not be removed'))

export function localFonts(doc:Document,store:PreferenceStore,apply:(family:string)=>void){
  const changes=new EventTarget()
  let status:'default'|'loading'|'ready'|'missing'='default'
  function setStatus(next:typeof status){
    if(status===next)return
    status=next
    changes.dispatchEvent(new Event('change'))
  }
  let current:FontFace|undefined
  let trial:{id:string; bytes:ArrayBuffer; face:FontFace}|undefined
  let loading=0, picking=0
  function discard(){
    picking++
    if(trial)doc.fonts.delete(trial.face)
    trial=undefined
  }
  function activate(face?:FontFace,name=''){
    if(current)doc.fonts.delete(current)
    current=face
    if(face)doc.fonts.add(face)
    setStatus(face?'ready':'default')
    apply(face?.family ?? name)
  }
  const stop=store.subscribe(['typeface','fontName'],({typeface,fontName})=>{
    const turn=++loading
    if(fontName)return activate(undefined,fontName)
    if(typeface && trial?.id===typeface){
      activate(trial.face)
      trial=undefined
      return
    }
    activate()
    if(!typeface)return
    setStatus('loading')
    file(typeface).then(bytes=>decode(typeface,bytes)).then(face=>{
      if(loading===turn)activate(face)
    }).catch(()=>{if(loading===turn)setStatus('missing')})
  })

  async function select(source:File){
    const turn=++picking
    if(source.size>maxSize || !/\.ttf$/i.test(source.name))throw Error('Expected a local TTF')
    const id=Array.from(crypto.getRandomValues(new Uint8Array(16)),n=>n.toString(16).padStart(2,'0')).join('')
    const bytes=await source.arrayBuffer()
    const face=await decode(id,bytes)
    if(turn!==picking)return
    discard()
    doc.fonts.add(face)
    trial={id,bytes,face}
    return id
  }

  // Publish the new key only after its bytes are durable. A dismissed or
  // superseded choice must never replace the reader's last saved face.
  async function save(patch:Partial<Preferences>){
    const previous=store.read().typeface
    const choice=trial
    if(patch.typeface){
      if(!choice || choice.id!==patch.typeface)throw Error('Font preview expired')
      await file(choice.id,choice.bytes)
      if(choice!==trial){void remove(choice.id);return false}
    }
    try{store.commit(patch)}
    catch(error){
      if(patch.typeface)void remove(patch.typeface)
      throw error
    }
    if(previous && patch.typeface!==undefined && previous!==patch.typeface)void remove(previous)
    return true
  }
  return {
    changes,get status(){return status},select,discard,save,
    family(id:string){
      if(!id)return ''
      if(id===trial?.id)return trial.face.family
      return status==='ready' && current && id===store.read().typeface?current.family:''
    },
    dispose(){
      stop()
      loading++
      discard()
      activate()
    }
  }
}
export type LocalFonts=ReturnType<typeof localFonts>
