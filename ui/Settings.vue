<script setup lang="ts">
import type { DressSheet } from './studio'
import { computed, reactive, ref, watch, onMounted, onBeforeUnmount } from 'vue'
import { material } from './material'
import {vRadioGroup} from './radio'
import { accents, defaults, palettes, preferenceChanges, type Preferences } from './preferences'
import type { ReadingPreview } from './reading'
import type { LocalFonts } from './local-font'
import Scale from './Scale.vue'
import Switch from './Switch.vue'
import Segments from './Segments.vue'
import Coast from './Coast.vue'

const props = defineProps<{ dress?: DressSheet; preview?:ReadingPreview; fonts?:LocalFonts; initial: Preferences; save: (patch: Partial<Preferences>) => void }>()
const emit = defineEmits<{close: []; saved: []}>()
const sections = { reading: '阅读排版', appearance: '界面外观', tools: '快捷工具' } as const
const sides = [['left','左侧'],['right','右侧']] as const
const page = ref<keyof typeof sections>('reading')
const draft = reactive({...props.initial})
const editingFont = ref(false)
const picking = ref(false)
const saving = ref(false)
const fontError = ref(false)
const chooser = ref<HTMLInputElement>()
const chooseButton = ref<HTMLButtonElement>()
const family = computed(()=>props.fonts?.family(draft.typeface) ?? '')
let session=0
async function pick(){
  const input=chooser.value
  const file=input?.files?.[0]
  if(!input || !file || !props.fonts)return
  input.value=''
  const turn=session
  picking.value=true
  fontError.value=false
  try{
    const id=await props.fonts.select(file)
    if(id && turn===session)draft.typeface=id
  }catch{if(turn===session)fontError.value=true}
  finally{if(turn===session)picking.value=false}
}
function systemFont(){
  props.fonts?.discard()
  fontError.value=false
  // The reset button is about to disable itself. Keep keyboard navigation
  // on the other font action inside the dialog.
  chooseButton.value?.focus({preventScroll:true})
  draft.typeface=''
}
function endEdit(){
  session++
  props.fonts?.discard()
  picking.value=saving.value=fontError.value=false
}
const sheet = ref<HTMLElement>()
const body = ref<HTMLElement>()
watch([page,editingFont],()=>body.value?.scrollTo(0,0),{flush:'post'})
const phone = matchMedia('(max-width:760px)')
const live = ref(false)
function trial() {
  const reading=phone.matches && page.value==='reading'
  live.value=props.preview?.(reading ? draft : undefined,family.value) ?? false
}
watch([()=>props.preview,page,family,()=>draft.font,()=>draft.line,()=>draft.gap,()=>draft.controls],trial)
let light: ReturnType<DressSheet> | undefined
onMounted(()=>{
  phone.addEventListener('change',trial)
  trial()
  if (sheet.value && props.dress) {
    light=props.dress(sheet.value)
    light.update(draft)
  }
})
watch(()=>[draft.glass,draft.clarity],()=>light?.update(draft))
onBeforeUnmount(()=>{
  endEdit()
  phone.removeEventListener('change',trial)
  props.preview?.()
  light?.release()
})
const error = ref(false)
const scene = ref(0)
// A reversal keeps the view and category, but a discarded draft stays discarded.
watch(()=>props.initial, value=>{
  endEdit()
  Object.assign(draft,value)
  error.value=false
})
const excerpts = [
  ['海边的傍晚','最后一班渡轮刚刚离岸。远处的灯塔亮了起来，海面上铺开一道细长的金光。','你沿着堤岸往前走，听见潮水漫过石阶。','走到灯塔下'],
  ['灯塔下','塔门旁靠着一辆旧自行车。守塔人从窗里探出头，朝你挥了挥手。','回头看时，渡轮已经只剩下一点微光。','沿原路返回']
] as const
const sample = computed(() => scene.value ? excerpts[1] : excerpts[0])
const edits = computed(() => preferenceChanges(props.initial, draft))
const dirty = computed(() => Object.keys(edits.value).length > 0)
const style = computed(() => ({
  ...material(draft),
  '--sample-face':family.value ? `"${family.value}",system-ui,sans-serif` : undefined,
  '--sample-font': 16 * draft.font / 100 + 'px',
  '--sample-line': draft.line / 100,
  '--sample-gap': draft.gap + 'px',
  '--control-font': 15 * draft.controls / 100 + 'px'
}))
async function confirm() {
  if(picking.value || saving.value)return
  const turn=session
  try {
    if(props.fonts && edits.value.typeface!==undefined){
      saving.value=true
      if(!await props.fonts.save(edits.value) || turn!==session)return
    }else props.save(edits.value)
    emit('saved')
  }catch{if(turn===session)error.value=true}
  finally{if(turn===session)saving.value=false}
}
function resetEdge() {
  draft.edgeSide = defaults.edgeSide
  draft.edgeY = defaults.edgeY
}
function resetSection() {
  if (page.value === 'reading') {
    const {font, line, gap, controls} = defaults
    Object.assign(draft, {font, line, gap, controls})
  } else if (page.value==='tools') {
    resetEdge()
    draft.edgeEnabled = defaults.edgeEnabled
    draft.edgeSwipe = defaults.edgeSwipe
  } else {
    const {palette, accent, glass, clarity} = defaults
    Object.assign(draft, {palette, accent, glass, clarity})
  }
}
</script>

<template>
  <section ref="sheet" class="sheet sw-surface sw-glass" :class="{'reading-sheet':live}" :style="style">
    <header>
      <svg class="crest" aria-hidden="true" viewBox="0 0 32 32">
        <path d="M3 15C8 4 22 4 24 12c-3-3-8-2-8 2 0 5 8 6 13 0M3 21q6-5 13 0t13-1M6 26q5-3 10 0t9 0"/>
        <path d="m26 2 1.4 3.6L31 7l-3.6 1.4L26 12l-1.4-3.6L21 7l3.6-1.4Z" fill="currentColor" stroke="none"/>
      </svg>
      <h1 id="heading">界面设置</h1>
      <button class="sw-action close" autofocus aria-label="关闭" @click="emit('close')">
        <svg aria-hidden="true" viewBox="0 0 24 24"><path d="m6 6 12 12M6 18 18 6"/></svg>
      </button>
    </header>
    <nav aria-label="设置分类" :inert="saving">
      <button class="sw-action" v-for="(label,key) in sections" :key="key" :aria-pressed="page===key" @click="page=key">
        <svg aria-hidden="true" viewBox="0 0 24 24">
          <path v-if="key==='reading'" d="M12 6q-4-3-10-1v14q6-2 10 1 4-3 10-1V5q-6-2-10 1Zm0 0v14"/>
          <path v-else-if="key==='tools'" d="M5 3h14a2 2 0 0 1 2 2v14a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2V5a2 2 0 0 1 2-2Zm16 4h-3a5 5 0 0 0 0 10h3M10 9l-3 3 3 3"/>
          <path v-else d="M12 2C9 6 4.8 10 4.8 14a7.2 7.2 0 0 0 14.4 0C19.2 10 15 6 12 2Zm-3.5 12q0 3 3.5 3.5"/>
        </svg>{{label}}
      </button>
    </nav>
    <div class="body" ref="body" :inert="saving">
      <section class="fields" :aria-label="sections[page]">
        <div class="heading">
          <h2 v-if="editingFont && page==='reading'">正文字体</h2>
          <button v-else-if="live" class="sw-action normal" aria-label="字号回到 100%" :disabled="draft.font===defaults.font" @click="draft.font=defaults.font">字号 100%</button>
          <h2 v-else>{{page==='reading'?'字号与间距':page==='tools'?'贴边工具柄':'颜色与玻璃'}}</h2>
          <button v-if="fonts && page==='reading'" class="sw-action font-edit" :aria-expanded="editingFont" @click="editingFont=!editingFont">
            {{editingFont?'返回排版':'正文字体'}}
          </button>
          <button v-if="page!=='reading' || !editingFont" class="sw-action reset" @click="resetSection">
            <svg aria-hidden="true" viewBox="0 0 24 24"><path d="M4 5v6h6M4 11a8 8 0 1 1 2 7"/></svg>恢复本页默认
          </button>
        </div>
        <div class="typeface" v-if="page==='reading' && fonts && editingFont">
          <div class="font-example">潮水退去，渡轮靠了岸。<br>Harbour　07:26</div>
          <div class="font-actions">
            <input ref="chooser" type="file" accept=".ttf,font/ttf" hidden @cancel.stop @change="pick">
            <button ref="chooseButton" class="sw-action" :aria-disabled="picking" :aria-busy="picking"
              @click="!picking && chooser?.click()">{{picking?'读取中…':draft.typeface?'更换字体':'选择本地字体'}}</button>
            <button class="sw-action" :disabled="picking || !draft.typeface" @click="systemFont">使用系统字体</button>
          </div>
          <p v-if="fontError" role="alert">无法读取这份字体。请选择 32 MB 以内的有效 TTF，原选择已保留。</p>
          <p v-else-if="draft.typeface && draft.typeface===initial.typeface && fonts.status.value==='missing'" role="alert">本机找不到可用的字体，已临时使用系统字体。</p>
          <p v-else class="hint">TTF 文件，最多 32 MB。仅存本机，缺字用系统字体。</p>
        </div>
        <template v-else-if="page==='reading'">
          <Scale field="font" label="正文字号" unit="%" v-model="draft.font"/>
          <Scale field="controls" label="按钮大小" unit="%" v-model="draft.controls"/>
          <Scale field="line" label="行距" unit="%" v-model="draft.line"/>
          <Scale field="gap" label="段落间距" unit=" px" v-model="draft.gap"/>
        </template>
        <template v-else-if="page==='tools'">
          <Switch v-model="draft.edgeEnabled">显示贴边工具柄</Switch>
          <Switch v-model="draft.edgeSwipe" :disabled="!draft.edgeEnabled">向内轻扫开合</Switch>
          <div class="position">
            <span>停靠在{{draft.edgeSide==='left'?'左':'右'}}侧</span>
            <Segments name="edge-side" label="停靠位置" :options="sides" v-model="draft.edgeSide" :disabled="!draft.edgeEnabled"/>
            <button class="sw-action" @click="resetEdge" :disabled="draft.edgeSide===defaults.edgeSide && draft.edgeY===defaults.edgeY">恢复位置</button>
          </div>
          <p class="hint">点按开合，上下拖动调位置。拖过屏幕中线可以换边。隐藏后，可在这里重新开启。</p>
          <p class="hint">键盘聚焦工具柄后，用方向键移动，按 Esc 收起。</p>
        </template>
        <template v-else>
          <fieldset class="presets">
            <legend>暗色外观</legend>
            <div class="colors">
              <label v-for="(tone,id) in palettes" :key="id">
                <input v-radio-group type="radio" name="palette" :value="id" v-model="draft.palette"
                  :style="{'--shade':tone.well,'--face':tone.raised,'--glint':tone.muted}">{{tone.name}}
              </label>
            </div>
          </fieldset>
          <fieldset>
            <legend>强调色</legend>
            <div class="colors">
              <label v-for="([name,color],id) in accents" :key="id">
                <input v-radio-group type="radio" name="accent" :value="id" v-model="draft.accent" :style="{'--swatch':color}">{{name}}
              </label>
            </div>
          </fieldset>
          <Switch v-model="draft.glass">Acrylic 玻璃</Switch>
          <Scale field="clarity" label="玻璃通透度" unit="%" v-model="draft.clarity" :disabled="!draft.glass"/>
        </template>
      </section>
      <aside v-if="!live" aria-label="阅读预览">
        <Coast/>
        <div class="sample">
          <h2>{{sample[0]}}</h2>
          <p>{{sample[1]}}</p><p>{{sample[2]}}</p>
          <div class="compact">
            <span>{{scene?'塔门旁停着一辆自行车。':'渡轮刚离岸。'}}</span>
            <span>{{scene?'有人向你挥手。':'灯塔亮了起来。'}}</span>
          </div>
          <button class="sw-action" @click="scene=1-scene">{{sample[3]}}<svg aria-hidden="true" viewBox="0 0 24 24"><path d="M4 12h16m-6-6 6 6-6 6"/></svg></button>
        </div>
      </aside>
    </div>
    <footer>
      <span role="status" :class="{failure:error}">{{error?'保存失败，请重试':dirty?'正在预览，尚未保存':'保存后应用到阅读界面'}}</span>
      <button class="sw-action" @click="emit('close')">{{dirty?'放弃更改':'取消'}}</button>
      <button class="sw-action save" :disabled="!dirty || picking || saving" @click="confirm">{{saving?'保存中…':'保存'}}</button>
    </footer>
  </section>
</template>
