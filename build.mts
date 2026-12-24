import { execFileSync } from 'node:child_process'
import { build } from 'vite'
import vue from '@vitejs/plugin-vue'
import { mkdir, readFile, writeFile } from 'node:fs/promises'
import { relative, isAbsolute, resolve } from 'node:path'

const framework='StoneFreeNext'
const product='SoftWetNext'
const hostVersion='0.1.7'
const uiVersion='2.0.0-alpha.16'
const root = import.meta.dirname
const out = resolve(root, 'dist')
async function compile(side: 'host'|'ui'|'examples'|'weather'|'review/layout', entry: string, name: string, version=uiVersion) {
  const modules = new Set<string>()
  const bundle = await build({
    root, configFile: false, publicDir: false, envFile: false,
    plugins: [side === 'ui' && vue(), {
      name: 'independent-ui',
      generateBundle() {
        for (const id of this.getModuleIds()) {
          if (id.startsWith('\0')) continue
          const file = relative(root, id.split('?')[0]!).replaceAll('\\','/')
          const vueModule = side === 'ui' && /^node_modules\/(@vue\/|vue\/)/.test(file)
          const sdk = (side === 'ui' || side === 'examples' || side === 'weather') && file==='sdk/connect.ts'
          if (isAbsolute(file) || (!file.startsWith(side+'/') && !vueModule && !sdk))
            this.error('Unexpected dependency in '+side+': '+file)
          modules.add(file)
        }
      }
    }],
    define: { __NEXT_BUILD__:JSON.stringify(version), 'process.env.NODE_ENV': '"production"', __VUE_OPTIONS_API__: false },
    build: { write: false, target: 'es2022', lib: {entry: resolve(root, side, entry), name, formats: ['iife']} }
  })
  if (!Array.isArray(bundle) || bundle.length !== 1) throw Error('Expected a library build')
  const {output}=bundle[0]!
  const script=output[0]
  if (output.length!==1 || !script || script.type!=='chunk' || script.imports.length || script.dynamicImports.length)
    throw Error('The offline bundle must be self contained')
  console.log(side, [...modules].filter(f=>!f.startsWith('node_modules/')).join(', '))
  return {code:script.code, modules:[...modules].sort()}
}

const source = (file:string) => readFile(resolve(root,file),'utf8')
const desk = process.argv.includes('--desk')
await mkdir(out, {recursive:true})
if(process.argv.includes('--weather')){
  const id='SoftWetWeather',version='0.2.3',script='soft-wet-weather.js'
  const {code,modules}=await compile('weather','entry.ts',id+'Entry',version)
  const folder=resolve(out,'weather')
  const dir=resolve(folder,id)
  const files=['rain','snow','fog','condensation'].map(key=>'ribbons/'+key+'.webp')
  const boot={name:id,version,dependenceInfo:[{modName:'ModLoader',version:'^2.102.0'}],
    scriptFileList:[script],styleFileList:[],tweeFileList:[],imgFileList:[],additionFile:['README.md',...files]}
  await mkdir(resolve(dir,'ribbons'),{recursive:true})
  for(const file of boot.additionFile)await writeFile(resolve(dir,file),await readFile(resolve(root,'weather',file)))
  await writeFile(resolve(dir,'boot.json'),JSON.stringify(boot,null,2)+'\n')
  await writeFile(resolve(dir,script),code)
  await writeFile(resolve(folder,id+'.modules.json'),JSON.stringify(modules,null,2)+'\n')
  execFileSync(process.platform==='win32'?'python':'python3',['package_pair.py','--weather'],{cwd:root,stdio:'inherit'})
} else if (!desk && !process.argv.includes('--mods')) {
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
      additionFile.push('Vue-LICENSE.txt')
      await writeFile(resolve(dir,'Vue-LICENSE.txt'),await readFile(resolve(root,'node_modules/vue/LICENSE')))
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
    const version='0.0.1'
    const {code}=await compile('examples','postcard.ts','PostcardDemo',version)
    local.set('SFPostcard',{version,code})
  }
  if(examples || desk) {
    // Execute the two scripts in the UI ZIP, without inventing a standalone Mod.
    const versions=Object.fromEntries([...local].filter(([id])=>id!==framework).map(([id,m])=>[id,m.version]))
    const scripts=[...local].map(([id,m])=>'<script data-entry="'+id+'">'+m.code.replaceAll('</script','<\\/script')+'</script>')
    const license=await source('node_modules/vue/LICENSE')
    const signals=(await source('review/signals.html')).replace('/* versions */',()=>JSON.stringify(versions))
    let html=await source(desk?'review/layout/index.html':'review/authors.html')
    if(desk) {
      const {code}=await compile('review/layout','entry.ts','CoastalDesk')
      const art=await source('review/layout/portrait.svg')
      const css=await source('review/layout/desk.css')
      html=html.replace('<!-- portrait -->',()=>art)
        .replace('/* desk */',()=>css)
        .replace('<!-- scene -->',()=>'<script>'+code.replaceAll('</script','<\\/script')+'</script>')
    }
    const coast=await source('review/coast.svg')
    html=html.replace('<!-- offline anchors -->',()=>signals)
      .replace('<!-- panorama -->',()=>coast)
      .replace('<!-- bundles -->',()=>'<!-- '+license+' -->\n'+scripts.join('\n'))
    await writeFile(resolve(out,desk?'desk.html':'authors.html'),html)
  }
}
