<script setup lang="ts">
import type { DressSheet } from './studio'
import { computed, reactive, ref, watch, onMounted, onBeforeUnmount, nextTick } from 'vue'
import SettingsSearch from './SettingsSearch.vue'
import {canCue} from './reading-cue'
import Feedback from './Feedback.vue'
import type {Report} from './feedback'
import {sections,settingIndex,type Setting} from './settings-search'
import { material } from './material'
import {tabMotion} from './tab-motion'
import {vRadioGroup} from './radio'
import { accents, shopTypes, validColor, validFontName, defaults, palettes, preferenceChanges, type Preferences } from './preferences'
import type { ReadingPreview } from './reading'
import type { LocalFonts } from './local-font'
import type { WeatherPreview } from './weather'
import {choices as weatherChoices} from '../weather/preferences'
import Scale from './Scale.vue'
import Switch from './Switch.vue'
import ShortcutOrder from './ShortcutOrder.vue'
import Segments from './Segments.vue'
import Coast from './Coast.vue'

const props = defineProps<{ dress?: DressSheet; preview?:ReadingPreview; weather?:WeatherPreview; report?:()=>Report; fonts?:LocalFonts; initial: Preferences; save: (patch: Partial<Preferences>) => void }>()
const emit = defineEmits<{close: []; saved: []}>()
const layouts=[['edge','侧边工具柄'],['bottom','底栏']] as const
const sides = [['left','左侧'],['right','右侧']] as const
const page = ref<keyof typeof sections>('reading')
const draft = reactive({...props.initial})
const chosenAccent=computed({
  get:()=>draft.customColor?'':draft.accent,
  set:(id:Preferences['accent']|'')=>{if(id){draft.accent=id;draft.customColor=''}}
})
function color(e:Event){
  const value=(e.target as HTMLInputElement).value
  if(validColor(value))draft.customColor=value
}
const editingFont = ref(false)
const picking = ref(false)
const saving = ref(false)
const fontError = ref(false)
const chooser = ref<HTMLInputElement>()
const chooseButton = ref<HTMLButtonElement>()
const nameInput=ref(draft.fontName)
const names=['Microsoft YaHei','微软雅黑','SimSun','宋体','KaiTi','楷体','PingFang SC','Noto Sans CJK SC','Noto Serif CJK SC','Arial','Georgia','Times New Roman','Segoe UI']
const alignment=[['left','左对齐'],['center','居中']] as const
const invalidName=computed(()=>!!nameInput.value.trim() && !validFontName(nameInput.value.trim()))
const family = computed(()=>draft.fontName || props.fonts?.family(draft.typeface) || '')
watch(nameInput,value=>{
  const name=value.trim()
  if(invalidName.value)return
  if(name && name!==draft.fontName){
    props.fonts?.discard()
    draft.typeface=props.initial.typeface
    fontError.value=false
  }
  draft.fontName=name
})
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
    if(id && turn===session){nameInput.value='';draft.fontName='';draft.typeface=id}
  }catch{if(turn===session)fontError.value=true}
  finally{if(turn===session)picking.value=false}
}
function systemFont(){
  props.fonts?.discard()
  fontError.value=false
  // The reset button is about to disable itself. Keep keyboard navigation
  // on the other font action inside the dialog.
  chooseButton.value?.focus({preventScroll:true})
  nameInput.value=draft.fontName=draft.typeface=''
}
function endEdit(){
  session++
  props.fonts?.discard()
  picking.value=saving.value=fontError.value=false
}
const tabs=ref<HTMLElement>()
let stopTabs:(()=>void)|undefined
const sheet = ref<HTMLElement>()
const body = ref<HTMLElement>()
const offsets=new Map<string,number>()
const part=computed(()=>page.value==='reading' && editingFont.value?'fonts':page.value)
watch(part,(_,old)=>{if(body.value)offsets.set(old,body.value.scrollTop)})
watch(part,key=>body.value?.scrollTo(0,offsets.get(key)??0),{flush:'post'})
const findButton=ref<HTMLButtonElement>()
const searching=ref(false)
const info=ref<Report>()
const about=ref<HTMLButtonElement>()
const inside=computed(()=>searching.value || !!info.value)
async function showReport(){
  if(inside.value || !props.report || saving.value || picking.value)return
  previous=body.value?.scrollTop??0
  info.value=props.report()
  await nextTick()
  sheet.value?.querySelector<HTMLButtonElement>('.report-head button')?.focus({preventScroll:true})
}
const index=computed(()=>settingIndex(!!props.fonts,!props.weather?'absent':props.weather.legacy?'legacy':'available',draft,canCue))
let unmark:(()=>void)|undefined
let previous=0
function find(){
  if(inside.value || saving.value || picking.value)return
  previous=body.value?.scrollTop??0
  searching.value=true
}
function shortcut(e:KeyboardEvent){
  if(e.key!=='/' || e.isComposing || e.altKey || e.metaKey || e.ctrlKey || e.repeat ||
    !(e.target instanceof HTMLElement) || e.target.closest('input,select,textarea,[contenteditable]'))return
  e.preventDefault()
  find()
}
function back(){
  if(!inside.value)return false
  const origin=searching.value?findButton:about
  searching.value=false
  info.value=undefined
  void nextTick(()=>{
    body.value?.scrollTo(0,previous)
    origin.value?.focus({preventScroll:true})
  })
  return true
}
defineExpose({back})
async function locate(item:Setting){
  if(!searching.value || !index.value.includes(item))return
  searching.value=false
  if(item.section==='reading')editingFont.value=!!item.fonts
  page.value=item.section
  await nextTick()
  const box=body.value
  const field=box?.querySelector<HTMLElement>('.fields '+item.selector)
  if(!box || !field){findButton.value?.focus({preventScroll:true});return}
  const row=field.closest<HTMLElement>('.scale,.position,.toggle,.font-name,.font-actions,.shop-type,.colors,li')??field
  const focus=field.matches(':disabled')?row:field
  unmark?.()
  if(focus===row)row.setAttribute('tabindex','-1')
  row.classList.add('found-setting')
  const remove=()=>{
    row.classList.remove('found-setting')
    if(focus===row)row.removeAttribute('tabindex')
    focus.removeEventListener('blur',remove)
    unmark=undefined
  }
  unmark=remove
  focus.addEventListener('blur',remove,{once:true})
  focus.focus({preventScroll:true})
  const rect=row.getBoundingClientRect()
  box.scrollTop+=rect.top-box.getBoundingClientRect().top-Math.max(0,(box.clientHeight-rect.height)/2)
}
const phone = matchMedia('(max-width:760px)')
const live = ref(false)
function trial() {
  const reading=phone.matches && page.value==='reading'
  live.value=props.preview?.(reading ? draft : undefined,family.value) ?? false
}
watch([()=>props.preview,page,family,()=>draft.font,()=>draft.line,()=>draft.gap,()=>draft.controls,()=>draft.column,()=>draft.choiceAlign],trial)
let light: ReturnType<DressSheet> | undefined
onMounted(()=>{
  if(tabs.value)stopTabs=tabMotion(tabs.value,'button[aria-pressed=true]')
  phone.addEventListener('change',trial)
  trial()
  if (sheet.value && props.dress) {
    light=props.dress(sheet.value)
    light.update(draft)
  }
})
watch(()=>[draft.glass,draft.clarity],()=>light?.update(draft))
watch(()=>[draft.glass,draft.weatherMode,draft.weatherStrength,draft.rainFlow],()=>{
  const {glass,weatherMode,weatherStrength,rainFlow}=draft
  props.weather?.change({glass,weatherMode,weatherStrength,rainFlow})
},{flush:'post'}) // Recheck the glass after Vue applies the material to the sheet.
onBeforeUnmount(()=>{
  unmark?.()
  props.weather?.change()
  stopTabs?.()
  endEdit()
  phone.removeEventListener('change',trial)
  props.preview?.()
  light?.release()
})
const error = ref(false)
const scene = ref(0)
// A reversal keeps the view and category, but a discarded draft stays discarded.
watch(()=>props.initial, value=>{
  searching.value=false
  info.value=undefined
  unmark?.()
  endEdit()
  Object.assign(draft,value)
  nameInput.value=value.fontName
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
  '--sample-width':Math.min(100,draft.column/54*100)+'%',
  '--sample-align':draft.choiceAlign==='center'?'center':'space-between',
  '--sample-gap': draft.gap + 'px',
  '--control-font': 15 * draft.controls / 100 + 'px'
}))
async function confirm() {
  if(picking.value || saving.value || invalidName.value)return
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
    const {font, line, gap, controls, column, choiceAlign} = defaults
    Object.assign(draft, {font, line, gap, controls, column, choiceAlign})
  } else if (page.value==='tools') {
    resetEdge()
    draft.edgeEnabled = defaults.edgeEnabled
    draft.edgeSwipe = defaults.edgeSwipe
    draft.shortcutOrder = defaults.shortcutOrder
    draft.shortcutLayout = defaults.shortcutLayout
    const {shopEnabled,shopType,wardrobeEnabled,roundEnabled,overlaysEnabled,compactStats,choicesEnabled}=defaults
    Object.assign(draft,{shopEnabled,shopType,wardrobeEnabled,roundEnabled,overlaysEnabled,compactStats,choicesEnabled})
  } else {
    const {palette, accent, customColor, glass, clarity, weatherMode, weatherStrength, rainFlow, readingCue, prismMotion} = defaults
    Object.assign(draft, {palette, accent, customColor, glass, clarity, weatherMode, weatherStrength, rainFlow, readingCue, prismMotion})
  }
}
function disableEffects(){
  draft.glass=false
  draft.prismMotion=false
  if(props.weather && !props.weather.legacy){
    draft.weatherMode='off'
    draft.rainFlow=false
  }
  if(props.fonts && canCue)draft.readingCue=false
}
</script>

<template>
  <section ref="sheet" class="sheet sw-surface sw-glass" :class="{'reading-sheet':live}" :style="style" @keydown="shortcut">
    <header :inert="inside">
      <span v-if="draft.glass && draft.prismMotion" class="prism-light" aria-hidden="true"></span>
      <svg class="crest" aria-hidden="true" viewBox="0 0 32 32">
        <path d="M3 15C8 4 22 4 24 12c-3-3-8-2-8 2 0 5 8 6 13 0M3 21q6-5 13 0t13-1M6 26q5-3 10 0t9 0"/>
        <path d="m26 2 1.4 3.6L31 7l-3.6 1.4L26 12l-1.4-3.6L21 7l3.6-1.4Z" fill="currentColor" stroke="none"/>
      </svg>
      <h1 id="heading">界面设置</h1>
      <button ref="findButton" class="sw-action find-setting" type="button" aria-label="查找设置" title="查找设置" :disabled="saving || picking" @click="find">
        <svg aria-hidden="true" viewBox="0 0 24 24"><circle cx="10" cy="10" r="6.5"/><path d="m15 15 5.5 5.5"/></svg>
      </button>
      <button class="sw-action close" autofocus aria-label="关闭" @click="emit('close')">
        <svg aria-hidden="true" viewBox="0 0 24 24"><path d="m6 6 12 12M6 18 18 6"/></svg>
      </button>
    </header>
    <nav ref="tabs" aria-label="设置分类" :inert="saving || inside">
      <button class="sw-action" v-for="(label,key) in sections" :key="key" :aria-pressed="page===key" @click="page=key">
        <svg aria-hidden="true" viewBox="0 0 24 24">
          <path v-if="key==='reading'" d="M12 6q-4-3-10-1v14q6-2 10 1 4-3 10-1V5q-6-2-10 1Zm0 0v14"/>
          <path v-else-if="key==='tools'" d="M5 3h14a2 2 0 0 1 2 2v14a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2V5a2 2 0 0 1 2-2Zm16 4h-3a5 5 0 0 0 0 10h3M10 9l-3 3 3 3"/>
          <path v-else d="M12 2C9 6 4.8 10 4.8 14a7.2 7.2 0 0 0 14.4 0C19.2 10 15 6 12 2Zm-3.5 12q0 3 3.5 3.5"/>
        </svg>{{label}}
      </button>
    </nav>
    <div class="body" ref="body" :inert="saving || inside">
      <section class="fields" :aria-label="sections[page]">
        <div class="heading">
          <h2 v-if="editingFont && page==='reading'">字体与列宽</h2>
          <button v-else-if="live" class="sw-action normal" aria-label="字号回到 100%" :disabled="draft.font===defaults.font" @click="draft.font=defaults.font">字号 100%</button>
          <h2 v-else>{{page==='reading'?'字号与间距':page==='tools'?'快捷入口':'颜色与玻璃'}}</h2>
          <button v-if="fonts && page==='reading'" class="sw-action font-edit" :aria-expanded="editingFont" @click="editingFont=!editingFont">
            {{editingFont?'返回排版':'字体与列宽'}}
          </button>
          <button v-if="page!=='reading' || !editingFont" class="sw-action reset" @click="resetSection">
            <svg aria-hidden="true" viewBox="0 0 24 24"><path d="M4 5v6h6M4 11a8 8 0 1 1 2 7"/></svg>恢复本页默认
          </button>
        </div>
        <div class="typeface" v-if="page==='reading' && fonts && editingFont">
          <div class="font-example">潮水退去，渡轮靠了岸。<br>Harbour　07:26</div>
          <label class="font-name">
            本机字体名称
            <input type="text" maxlength="80" spellcheck="false" autocomplete="off" placeholder="例如 Microsoft YaHei"
              :disabled="picking" :aria-invalid="invalidName" list="swn-faces" v-model="nameInput"/>
          </label>
          <datalist id="swn-faces"><option v-for="name of names" :key="name" :value="name"/></datalist>
          <p v-if="invalidName" role="alert">请只填一种字体的名称，不含引号或样式代码。</p>
          <div class="font-actions">
            <input ref="chooser" type="file" accept=".ttf,font/ttf" hidden @cancel.stop @change="pick">
            <button ref="chooseButton" class="sw-action" :aria-disabled="picking" :aria-busy="picking"
              @click="!picking && chooser?.click()">{{picking?'读取中…':draft.typeface?'更换字体':'选择本地字体'}}</button>
            <button class="sw-action" :disabled="picking || (!draft.typeface && !nameInput)" @click="systemFont">使用系统字体</button>
          </div>
          <p v-if="fontError" role="alert">无法读取这份字体。请选择 32 MB 以内的有效 TTF，原选择已保留。</p>
          <p v-else-if="!draft.fontName && draft.typeface && draft.typeface===initial.typeface && fonts.status.value==='missing'" role="alert">本机找不到可用的字体，已临时使用系统字体。</p>
          <p v-else class="hint">填写名称只保存文字，也可导入本地 TTF（最多 32 MB）。找不到字体或缺字时用系统字体。</p>
          <Scale field="column" label="正文宽度" unit=" rem" v-model="draft.column"/>
          <div class="position">
            <span>独立选项</span>
            <Segments name="align" label="正文选项对齐" :options="alignment" v-model="draft.choiceAlign"/>
          </div>
        </div>
        <template v-else-if="page==='reading'">
          <Scale field="font" label="正文字号" unit="%" v-model="draft.font"/>
          <Scale field="controls" label="按钮大小" unit="%" v-model="draft.controls"/>
          <Scale field="line" label="行距" unit="%" v-model="draft.line"/>
          <Scale field="gap" label="段落间距" unit=" px" v-model="draft.gap"/>
        </template>
        <template v-else-if="page==='tools'">
          <div class="position">
            <span>入口布局</span>
            <Segments name="shortcut-layout" label="入口布局" :options="layouts" v-model="draft.shortcutLayout"/>
          </div>
          <Switch data-setting="enabled" v-model="draft.edgeEnabled">{{draft.shortcutLayout==='edge'?'显示贴边工具柄':'显示底栏'}}</Switch>
          <template v-if="draft.shortcutLayout==='edge'">
            <Switch data-setting="swipe" v-model="draft.edgeSwipe" :disabled="!draft.edgeEnabled">向内轻扫开合</Switch>
            <div class="position">
              <span>停靠在{{draft.edgeSide==='left'?'左':'右'}}侧</span>
              <Segments name="edge-side" label="停靠位置" :options="sides" v-model="draft.edgeSide" :disabled="!draft.edgeEnabled"/>
              <button class="sw-action" @click="resetEdge" :disabled="draft.edgeSide===defaults.edgeSide && draft.edgeY===defaults.edgeY">恢复位置</button>
            </div>
            <p class="hint">点按开合，上下拖动调位置。拖过屏幕中线可以换边。隐藏后，可在这里重新开启。</p>
            <p class="hint">键盘聚焦工具柄后，用方向键移动，按 Esc 收起。</p>
          </template>
          <p v-else class="hint">点「更多」打开完整面板。输入文字或底部空间不足时，暂用工具柄。隐藏后，可在这里重新开启。</p>
          <ShortcutOrder v-model="draft.shortcutOrder"/>
          <fieldset class="module-options">
            <legend>页面布局</legend>
            <Switch data-setting="compact" v-model="draft.compactStats">侧栏紧凑状态条</Switch>
            <Switch data-setting="choices" v-model="draft.choicesEnabled">正文指令区</Switch>
            <Switch data-setting="shop" v-model="draft.shopEnabled">商店</Switch>
            <label class="shop-type">进店默认服装类型
              <select v-model="draft.shopType" :disabled="!draft.shopEnabled">
                <option v-for="(title,id) in shopTypes" :key="id" :value="id">{{title}}</option>
              </select>
            </label>
            <Switch data-setting="wardrobe" v-model="draft.wardrobeEnabled">衣柜</Switch>
            <Switch data-setting="round" v-model="draft.roundEnabled">战斗</Switch>
            <Switch data-setting="overlays" v-model="draft.overlaysEnabled">原生弹窗</Switch>
            <p class="hint">关闭后该页恢复游戏原有布局。关闭原生弹窗适配也会收起相关快捷入口。</p>
          </fieldset>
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
            <div class="colors accents">
              <label v-for="([name,color],id) in accents" :key="id">
                <input v-radio-group type="radio" name="accent" :value="id" v-model="chosenAccent" :style="{'--swatch':color}">{{name}}
              </label>
              <label class="custom" :class="{using:draft.customColor}">
                <input type="color" aria-label="自定义强调色" :value="draft.customColor || accents[draft.accent][1]"
                  @input="color" @change="color">自选
              </label>
            </div>
            <p v-if="draft.customColor && draft.customColor!==style['--swn-accent']" class="hint">
              为保持文字清晰，界面使用提亮后的 {{style['--swn-accent']}}。
            </p>
          </fieldset>
          <Switch data-setting="glass" v-model="draft.glass">Acrylic 玻璃</Switch>
          <Scale field="clarity" label="玻璃通透度" unit="%" v-model="draft.clarity" :disabled="!draft.glass"/>
          <template v-if="weather">
            <div class="position weather">
              <span>天气氛围</span>
              <Segments name="weather" label="天气氛围" :options="weatherChoices" v-model="draft.weatherMode"
                :disabled="!draft.glass || weather.legacy"/>
            </div>
            <Scale field="weatherStrength" label="边缘强度" unit="%" v-model="draft.weatherStrength"
              :disabled="!draft.glass || draft.weatherMode==='off' || weather.legacy"/>
            <Switch data-setting="flow" v-model="draft.rainFlow"
              :disabled="!draft.glass || draft.weatherMode!=='light' || weather.legacy">雨滴汇流</Switch>
            <p class="hint weather-hint" aria-live="polite">
              <template v-if="weather.legacy">请停用旧版独立天气包并重载。天气已随主包提供。</template>
              <template v-else-if="!draft.glass">开启 Acrylic 玻璃后可见天气效果。已保留档位和强度。</template>
              <template v-else-if="draft.weatherMode==='off'">雨、雪和雾只出现在玻璃弹窗与快捷面板边缘。选择轻动态可开启汇流。</template>
              <template v-else-if="draft.weatherMode==='light' && !draft.rainFlow">{{weather.message.value || '当前场景没有可见天气'}}。汇流会用更多图形资源绘制雨滴。</template>
              <template v-else>{{weather.message.value || '当前场景没有可见天气'}}。开启减少动态时保持静态。</template>
            </p>
          </template>
          <fieldset>
            <legend>交互动效</legend>
            <Switch data-setting="prism" v-model="draft.prismMotion" :disabled="!draft.glass">表冠动效</Switch>
            <p class="hint">{{draft.glass?'从侧边工具柄进入设置时，窗缘会从同侧亮起。':'开启 Acrylic 玻璃后可用。'}}</p>
          </fieldset>
          <fieldset v-if="fonts && canCue">
            <legend>阅读反馈</legend>
            <Switch data-setting="reading-cue" v-model="draft.readingCue">返回正文时提示原处</Switch>
            <p class="hint">沉浸阅读时，选中文字再查看状态或回看。返回时会短暂标出原文。</p>
          </fieldset>
          <div class="effects-off">
            <button class="sw-action" type="button" @click="disableEffects">一键关闭特效</button>
            <p class="hint">关闭玻璃、窗缘天气、表冠动效和阅读提示，保留配色与强度。</p>
          </div>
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
    <footer :inert="inside" :class="{'has-edits':dirty || error}">
      <button v-if="report" ref="about" type="button" class="sw-action about" :disabled="saving || picking" aria-label="版本与兼容" title="版本与兼容" @click="showReport">
        <svg aria-hidden="true" viewBox="0 0 24 24"><circle cx="12" cy="12" r="9"/><path d="M12 11v5m0-9v.4"/></svg>
        <b>版本与兼容</b>
      </button>
      <span role="status" :class="{failure:error}">
        <template v-if="error">保存失败<em>，请重试</em></template>
        <template v-else-if="dirty"><em>正在预览，</em>尚未保存</template>
        <template v-else>保存后应用到阅读界面</template>
      </span>
      <button class="sw-action" @click="emit('close')">{{dirty?'放弃更改':'取消'}}</button>
      <button class="sw-action save" :disabled="!dirty || picking || saving || invalidName" @click="confirm">{{saving?'保存中…':'保存'}}</button>
    </footer>
    <SettingsSearch v-if="searching" :index="index" @choose="locate" @back="back"/>
    <Feedback v-if="info" :data="info" @back="back"/>
  </section>
</template>
