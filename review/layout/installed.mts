// Serialized into an isolated page. Compare the actual stored ZIP with the
// approved input, and every normal script with the live Loader cache.
type RecordOfMod={
  zip:{file:(name:string)=>{async:(format:string)=>Promise<Uint8Array<ArrayBuffer>>}}
  modInfo:{version:string;bootJson:{scriptFileList:string[]};cache:{scriptFileItems:{items:{content:string}[]}}}
}
type Game=Window & {
  StartConfig:{version:string}
  modUtils:{version:string;getModListName():string[];getMod(name:string):{version:string};getModZip:(id:string)=>RecordOfMod}
}

export async function readInstalled(names:string[]){
  const {StartConfig,modUtils}=window as unknown as Game
  const order=modUtils.getModListName().filter(id=>names.includes(id))
  const digest=async(bytes:Uint8Array<ArrayBuffer>)=>Array.from(new Uint8Array(await crypto.subtle.digest('SHA-256',bytes)),
    n=>n.toString(16).padStart(2,'0')).join('')
  const entries=[]
  if(order.length){
    const db=await new Promise<IDBDatabase>((ok,no)=>{
      const r=indexedDB.open('ModLoader_IndexDBLoader')
      r.onsuccess=()=>ok(r.result); r.onerror=()=>no(r.error)
    })
    const read=async(key:string)=>new Promise<unknown>((ok,no)=>{
      const req=db.transaction(db.name).objectStore(db.name).get(key)
      req.onsuccess=()=>ok(req.result)
      req.onerror=()=>no(req.error)
    })
    // Loader 2.102.0 stores larger ZIPs as [stride, count, bytes, generation].
    // Bind every part to the active generation. Never hash the descriptor.
    const installed=async(name:string)=>{
      const key='modDataIndexDBZip:'+name
      const stored=await read(key)
      if(stored instanceof Uint8Array)return stored
      if(!Array.isArray(stored)||stored.length!==4)throw Error('Unknown ZIP storage for '+name)
      const [size,count,length,generation]=stored
      if(size!==1048576 || !Number.isSafeInteger(length) || length<=0 || length>16*size ||
         count!==Math.ceil(length/size) || typeof generation!=='string' || !/^[a-z0-9-]+$/i.test(generation))
        throw Error('Bad ZIP descriptor for '+name)
      const joined=new Uint8Array(length)
      for(let i=0;i<count;i++){
        const part=await read(key+':part:'+generation+':'+i)
        if(!(part instanceof Uint8Array)||part.length!==Math.min(size,length-i*size))
          throw Error('Missing or truncated ZIP part '+name+' '+i)
        joined.set(part,i*size)
      }
      return joined
    }
    try {
      for(const name of order){
        const loaded=modUtils.getModZip(name)
        const bytes=await installed(name)
        const info=loaded.modInfo
        const list=info.bootJson.scriptFileList
        const runtime=info.cache.scriptFileItems.items
        if(runtime.length!==list.length)throw Error('Script count differs: '+name)
        const scripts=[]
        for(const [i,file] of list.entries()){
          const member=await loaded.zip.file(file).async('uint8array')
          const sha256=await digest(member)
          if(await digest(new TextEncoder().encode(runtime[i]!.content))!==sha256)
            throw Error('Script cache differs: '+name+' / '+file)
          scripts.push({file,sha256})
        }
        entries.push({name,version:info.version,zip:await digest(bytes),scripts})
      }
    }finally{db.close()}
  }
  const api=Reflect.get(window,Symbol.for('stone-free.next.host'))
  const native=modUtils.getModListName().filter(id=>!names.includes(id)).map(id=>id+'@'+modUtils.getMod(id).version)
  return {game:StartConfig.version,loader:modUtils.version,order,entries,host:api?.version,native}
}
