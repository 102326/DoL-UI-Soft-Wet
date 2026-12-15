import { mkdir, readFile, writeFile } from 'node:fs/promises'
import { resolve } from 'node:path'
import { build } from 'vite'
import vue from '@vitejs/plugin-vue'

const root = resolve(import.meta.dirname, '../..')
const out = resolve(root, 'dist/theme-c')
const read = file => readFile(resolve(import.meta.dirname, file), 'utf8')
const result = await build({
  root, configFile: false, publicDir: false, envFile: false, plugins: [vue()],
  define: {
    'process.env.NODE_ENV': '"production"', __VUE_OPTIONS_API__: false,
    __LOCAL__: JSON.stringify(await read('style.css'))
  },
  build: {
    write: false, target: 'es2022',
    lib: { entry: resolve(import.meta.dirname, 'entry.ts'), name: 'ThemeStudy', formats: ['iife'] }
  }
})
const output = result[0].output
if (output.length !== 1 || output[0].type !== 'chunk' || output[0].imports.length || output[0].dynamicImports.length)
  throw Error('Expected a single offline theme preview')
const svg = await read('art.svg')
const license = await read('../../node_modules/vue/LICENSE')
const html = (await read('frame.html'))
  .replace('<!--coast-->', () => svg)
  .replace('<!--code-->', () => '<script>' + output[0].code.replaceAll('</script', '<\\/script') + '</script>')
await mkdir(out, {recursive: true})
await writeFile(resolve(out, 'index.html'), html + '<!--' + license + '-->')
