// Test inputs only. The product has no knowledge of compatibility ZIPs.
import assert from 'node:assert/strict'
import {createHash} from 'node:crypto'
import {readFileSync} from 'node:fs'
import {resolve} from 'node:path'

export const compatDir=process.env.DOL_NEXT_COMPAT_DIR
export const adapters=['ModHub','MapleBirch','NPCAvatars','CheatExtended','DeadwoodReblooms'] as const
export type Adapter=typeof adapters[number]

export function adapterInput(id:Adapter){
  assert.ok(compatDir,'Set DOL_NEXT_COMPAT_DIR to the separate Compat build directory')
  const name='SoftWetCompat-'+id
  const boot=JSON.parse(readFileSync(resolve(compatDir,name,'boot.json'),'utf8'))
  assert.equal(boot.name,name)
  assert.match(boot.version,/^\d+\.\d+\.\d+$/)
  assert.deepEqual(boot.dependenceInfo,[{modName:'ModLoader',version:'^2.102.0'}])
  const script='soft-wet-compat-'+id.toLowerCase()+'.js'
  assert.deepEqual(boot.scriptFileList,[script])
  const file=name+'-'+boot.version+'.mod.zip'
  const archive=resolve(compatDir,file)
  const hash=(path:string)=>createHash('sha256').update(readFileSync(path)).digest('hex')
  const zip=hash(archive)
  assert.equal(readFileSync(resolve(compatDir,name+'.sha256'),'utf8').trim(),zip+'  '+file)
  const source=resolve(compatDir,name,script)
  const scripts=[{file:script,sha256:hash(source)}]
  return {archive,source,entry:{name,version:boot.version as string,zip,scripts}}
}
