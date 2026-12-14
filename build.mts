import { execFileSync } from 'node:child_process'
import { build } from 'vite'
import vue from '@vitejs/plugin-vue'
import { mkdir, readFile, writeFile } from 'node:fs/promises'
import { relative, isAbsolute, resolve } from 'node:path'

const version = '0.0.1-next.1'
const root = import.meta.dirname
const out = resolve(root, 'dist')
async function compile(side: 'host'|'ui', entry: string, name: string) {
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
          if (isAbsolute(file) || (!file.startsWith(side+'/') && !vueModule))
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

const host = await compile('host','dialog.ts','StoneFreeNext')
const ui = await compile('ui','index.ts','SoftWetNext')
const coast = await readFile(resolve(root, 'review/coast.svg'), 'utf8')
const demo = (await readFile(resolve(root, 'review.html'), 'utf8')).replace('<!-- panorama -->', coast)
await mkdir(out, {recursive:true})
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

if (process.argv.includes('--mods')) {
  for(const [id,side,entry] of [['StoneFreeHost','host','loader.ts'],['DoLGameUI','ui','game.ts']] as const) {
    const {code,modules}=await compile(side,entry,id+'NextEntry')
    const dir=resolve(out,'mods',id)
    await mkdir(dir,{recursive:true})
    const dependenceInfo=[{modName:'ModLoader',version:'^2.101.1'}]
    if(side==='ui')dependenceInfo.push({modName:'StoneFreeHost',version})
    const additionFile=['README.md']
    if(side==='ui'){
      additionFile.push('Vue-LICENSE.txt')
      await writeFile(resolve(dir,'Vue-LICENSE.txt'),await readFile(resolve(root,'node_modules/vue/LICENSE')))
    }
    // SugarCube merges equal script paths across mods in its live script cache.
    const script=side==='host'?'stone-free-next.js':'soft-wet-next.js'
    const boot={name:id,version,dependenceInfo,styleFileList:[],tweeFileList:[],imgFileList:[],
      scriptFileList:[script],additionFile}
    await writeFile(resolve(dir,'README.md'),await readFile(resolve(root,'docs/TEST_PAIR.md')))
    await writeFile(resolve(dir,'boot.json'),JSON.stringify(boot,null,2)+'\n')
    await writeFile(resolve(dir,script),code)
    await writeFile(resolve(out,'mods',id+'.modules.json'),JSON.stringify(modules,null,2))
  }
  execFileSync(process.platform==='win32'?'python':'python3',['package_pair.py'],{cwd:root,stdio:'inherit'})
}
