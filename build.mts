import { execFileSync } from 'node:child_process'
import { build } from 'vite'
import { mkdir, readFile, writeFile } from 'node:fs/promises'
import { relative, isAbsolute, resolve } from 'node:path'

const framework='StoneFreeNext'
const product='SoftWetNext'
const hostVersion='0.1.14'
const uiVersion='3.2.0'
const root = import.meta.dirname
const out = resolve(root, 'dist')
async function compile(side: 'host'|'ui'|'examples'|'review/layout', entry: string, name: string, version=uiVersion) {
  const modules = new Set<string>()
  const bundle = await build({
    root, configFile: false, publicDir: false, envDir: false,
    plugins: [{
      name: 'independent-ui',
      generateBundle() {
        for (const id of this.getModuleIds()) {
          if (id.startsWith('\0')) continue
          const file = relative(root, id.split('?')[0]!).replaceAll('\\','/')
          const uiModule = side === 'ui' && /^node_modules\/(lit|lit-html|lit-element|@lit\/reactive-element)\//.test(file)
          const sdk = (side === 'ui' || side === 'examples') && (file==='sdk/connect.ts'||file==='sdk/results.ts')
          const weather = side==='ui' && /^weather\/(?:conditions\.ts|preferences\.ts|effect\.ts|ribbons\.css|flow\.frag)$/.test(file)
          if (isAbsolute(file) || (!file.startsWith(side+'/') && !uiModule && !sdk && !weather))
            this.error('Unexpected dependency in '+side+': '+file)
          modules.add(file)
        }
      }
    }],
    define: { __NEXT_BUILD__:JSON.stringify(version), 'process.env.NODE_ENV': '"production"' },
    // Keep the previous CSS minifier. Lowering the inline styles with Vite 8's
    // default settings more than doubles the uncompressed game script.
    build: { write: false, cssMinify: 'esbuild', target: 'es2022', lib: {entry: resolve(root, side, entry), name, formats: ['iife']} }
  })
  if (!Array.isArray(bundle) || bundle.length !== 1) throw Error('Expected a library build')
  const {output}=bundle[0]!
  const script=output[0]
  if (output.length!==1 || !script || script.type!=='chunk' || script.imports.length || script.dynamicImports.length)
    throw Error('The offline bundle must be self contained')
  console.log(side, [...modules].filter(f=>!f.startsWith('node_modules/')).join(', '))
  const licenses=await Promise.all(['lit','lit-html','lit-element','@lit/reactive-element']
    .filter(pkg=>[...modules].some(file=>file.startsWith('node_modules/'+pkg+'/')))
    .map(async pkg=>'/*! '+pkg+'\n'+await source('node_modules/'+pkg+'/LICENSE')+'*/\n'))
  return {code:licenses.join('')+script.code, modules:[...modules].sort()}
}

const source = (file:string) => readFile(resolve(root,file),'utf8')
const desk = process.argv.includes('--desk')
await mkdir(out, {recursive:true})
if (!desk && !process.argv.includes('--mods')) {
  const host = await compile('host','dialog.ts','StoneFreeNext',hostVersion)
  const ui = await compile('ui','index.ts','SoftWetNext')
  const coast = await source('review/coast.svg')
  const demo = (await readFile(resolve(root, 'review.html'), 'utf8')).replace('<!-- panorama -->', coast)
  await writeFile(resolve(out, 'host.js'), host.code)
  await writeFile(resolve(out, 'ui.js'), ui.code)
  await writeFile(resolve(out, 'modules.json'), JSON.stringify({host:host.modules, ui:ui.modules}, null, 2))
  const page = demo.replace('<!-- library -->', () =>
    [host,ui].map(s=>'<script>'+s.code.replaceAll('</script', '<\\/script')+'</script>').join('\n'))
  await writeFile(resolve(out, 'index.html'),page)
  const studio = await readFile(resolve(root,'review/studio.html'),'utf8')
  await writeFile(resolve(out,'studio.html'),page.replace('<!-- studio -->',()=>studio))
  const lab = await compile('ui','light-lab.ts','MaterialLab')
  const compare = studio.replace('<!-- material-control -->',
    '<button class="sw-action light" aria-pressed="true">流光</button>')
  await writeFile(resolve(out,'material-lab.html'),page.replace('<!-- studio -->',()=>
    '<script>'+lab.code.replaceAll('</script','<\\/script')+'</script>'+compare))
} else {
  const examples=!desk && process.argv.includes('--examples')
  const local=new Map<string,{version:string;code:string}>()
  const targets=[
    [framework,'host','loader.ts',hostVersion,'stone-free-next.js'],
    [product,'ui','game.ts',uiVersion,'soft-wet-next.js'],
    ['SFTravelNotes','examples','notes.ts','0.0.3','sf-travel-notes.js'],
    ['SFPlainReader','examples','reader.ts','0.0.3','sf-plain-reader.js']
  ] as const
  for(const [id,side,entry,version,script] of targets) {
    if(side==='examples'&&!examples)continue
    const {code,modules}=await compile(side,entry,id+'Entry',version)
    if(id!=='SFTravelNotes')local.set(id,{version,code})
    if(desk)continue
    const folder=side==='examples'?'examples':'mods'
    const dir=resolve(out,folder,id)
    await mkdir(dir,{recursive:true})
    const dependenceInfo=[{modName:'ModLoader',version:'^2.102.0'}]
    const scriptFileList:string[]=[script]
    const additionFile=['README.md']
    if(side==='ui'){
      // Reuse the independent build. Loader merges same-named members across ZIPs.
      const embedded='soft-wet-next.host.js'
      scriptFileList.unshift(embedded)
      await writeFile(resolve(dir,embedded),local.get(framework)!.code)
      // Never list these under imgFileList. Only the active effect reads a tile.
      await mkdir(resolve(dir,'ribbons'),{recursive:true})
      for(const kind of ['rain','snow','fog']){
        const file='ribbons/'+kind+'.webp'
        additionFile.push(file)
        await writeFile(resolve(dir,file),await readFile(resolve(root,'weather',file)))
      }
    }
    const tweeFileList=id==='SFTravelNotes'?['notes.twee']:[]
    for(const file of tweeFileList)await writeFile(resolve(dir,file),await readFile(resolve(root,'examples',file)))
    const boot={name:id,version,dependenceInfo,styleFileList:[],tweeFileList,imgFileList:[],
      scriptFileList,additionFile}
    const guide=side==='ui'?'docs/TEST_UI.md':'docs/TEST_PAIR.md'
    await writeFile(resolve(dir,'README.md'),await readFile(resolve(root,guide)))
    await writeFile(resolve(dir,'boot.json'),JSON.stringify(boot,null,2)+'\n')
    await writeFile(resolve(dir,script),code)
    await writeFile(resolve(out,folder,id+'.modules.json'),JSON.stringify(modules,null,2))
  }
  if(!desk)execFileSync(process.platform==='win32'?'python':'python3',
    examples?['package_pair.py','--examples']:['package_pair.py'],{cwd:root,stdio:'inherit'})
  if(examples){
    // The offline page shares the compiled framework and interfaces. Its
    // TypeScript panel needs no game or simulation of SugarCube macros.
    const version='0.0.2'
    const {code}=await compile('examples','postcard.ts','PostcardDemo',version)
    local.set('SFPostcard',{version,code})
  }
  if(examples || desk) {
    // Execute the two scripts in the UI ZIP, without inventing a standalone Mod.
    const coast=await source('review/coast.svg')
    const entries=await source('review/signals.html')
    const scriptTag=(id:string,code:string)=>'<script data-entry="'+id+'">'+code.replaceAll('</script','<\\/script')+'</script>'
    if(examples){
      const only=[framework,'SFPostcard']
      const versions=Object.fromEntries(only.map(id=>[id,local.get(id)!.version]))
      const page=(await source('review/authors.html'))
        .replace('<!-- interface hint -->','打开明信片，展开「找一句问候」。试试定位、关窗与重新打开。<button id="withdraw-postcard">撤回明信片</button>')
        .replace('<!-- offline anchors -->',()=>entries.replace('/* versions */',()=>JSON.stringify(versions)))
        .replace('<!-- panorama -->',()=>coast)
        .replace('<!-- bundles -->',()=>only.map(id=>scriptTag(id,local.get(id)!.code)).join('\n'))
      await writeFile(resolve(out,'authors-standalone.html'),page)
    }
    const versions=Object.fromEntries([...local].filter(([id])=>id!==framework).map(([id,m])=>[id,m.version]))
    const scripts=[...local].map(([id,m])=>scriptTag(id,m.code))
    const signals=entries.replace('/* versions */',()=>JSON.stringify(versions))
    let html=await source(desk?'review/layout/index.html':'review/authors.html')
    if(desk) {
      const {code}=await compile('review/layout','entry.ts','CoastalDesk')
      const art=await source('review/layout/portrait.svg')
      const css=await source('review/layout/desk.css')
      html=html.replace('<!-- portrait -->',()=>art)
        .replace('/* desk */',()=>css)
        .replace('<!-- scene -->',()=>'<script>'+code.replaceAll('</script','<\\/script')+'</script>')
    }
    html=html.replace('<!-- interface hint -->','试试「选择主界面」。重载后再写一张明信片，看看窗口颜色和阅读排版的变化。')
      .replace('<!-- offline anchors -->',()=>signals)
      .replace('<!-- panorama -->',()=>coast)
      .replace('<!-- bundles -->',()=>scripts.join('\n'))
    await writeFile(resolve(out,desk?'desk.html':'authors.html'),html)
  }
}
