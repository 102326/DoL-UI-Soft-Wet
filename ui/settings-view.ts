import {html,nothing,render} from 'lit'
import {createRef,ref} from 'lit/directives/ref.js'
import {styleMap} from 'lit/directives/style-map.js'
import {classMap} from 'lit/directives/class-map.js'
import {mountFind} from './settings-find'
import {mountFeedback} from './feedback-view'
import {scale,toggle,segments,releaseRadios} from './controls'
import {coast} from './coast'
import {tools,revealSetting} from './settings-tools'
import type { DressSheet } from './studio'
import {canCue} from './reading-cue'
import type {Report} from './feedback'
import {sections,settingIndex,type Setting} from './settings-search'
import { material } from './material'
import {tabMotion} from './tab-motion'
import { accents, validColor, validFontName, defaults, palettes, preferenceChanges, type Preferences } from './preferences'
import type { ReadingPreview } from './reading'
import type { LocalFonts } from './local-font'
import type { WeatherPreview } from './weather'
import {choices as weatherChoices} from '../weather/preferences'


type Options={ dress?: DressSheet; preview?:ReadingPreview; weather?:WeatherPreview; report?:()=>Report; fonts?:LocalFonts; initial: Preferences; save: (patch: Partial<Preferences>) => void } & {onClose:()=>void}

export function mountSheet(panel:HTMLDialogElement,props:Options){
  const {fonts,weather,report,onClose}=props
  const sheet=createRef<HTMLElement>(),tabs=createRef<HTMLElement>(),body=createRef<HTMLElement>()
  const chooser=createRef<HTMLInputElement>(),chooseButton=createRef<HTMLButtonElement>()
  const findButton=createRef<HTMLButtonElement>(),about=createRef<HTMLButtonElement>()
  const feedback=createRef<HTMLElement>(),findRoot=createRef<HTMLElement>()
  const draft={...props.initial}
  const offsets=new Map<string,number>()
  let page:keyof typeof sections='reading',part:string=''
  let nameInput=draft.fontName
  let editingFont=false,picking=false,saving=false,fontError=false,error=false,scene=0
  let searching=false,info:Report|undefined,stopOverlay:(()=>void)|undefined
  let previous=0,unmark:(()=>void)|undefined
  let light:ReturnType<DressSheet>|undefined
  const phone=matchMedia('(max-width:760px)')
  const events=new AbortController()
  const {signal}=events
  const names=['Microsoft YaHei','微软雅黑','SimSun','宋体','KaiTi','楷体','PingFang SC','Noto Sans CJK SC','Noto Serif CJK SC','Arial','Georgia','Times New Roman','Segoe UI']
  const alignment=[['left','左对齐'],['center','居中']] as const
  const invalidName=()=>!!nameInput.trim() && !validFontName(nameInput.trim())
  function color(e:Event){
    const value=(e.target as HTMLInputElement).value
    if(validColor(value) && value!==draft.customColor)patch({customColor:value})
  }
  function textInput(e:InputEvent){
    if(e.isComposing)return
    nameInput=(e.target as HTMLInputElement).value
    const name=nameInput.trim()
    if(!invalidName()){
      if(name && name!==draft.fontName){
        fonts?.discard()
        draft.typeface=props.initial.typeface
        fontError=false
      }
      draft.fontName=name
    }
    draw()
  }
  let session=0
  async function pick(){
    const input=chooser.value
    const file=input?.files?.[0]
    if(!input || !file || !props.fonts)return
    input.value=''
    const turn=session
    picking=true
    fontError=false
    draw()
    try{
      const id=await props.fonts.select(file)
      if(id && turn===session){nameInput='';draft.fontName='';draft.typeface=id}
    }catch{if(turn===session)fontError=true}
    finally{if(turn===session){picking=false;draw()}}
  }
  function systemFont(){
    props.fonts?.discard()
    fontError=false
    // The reset button is about to disable itself. Keep keyboard navigation
    // on the other font action inside the dialog.
    chooseButton.value?.focus({preventScroll:true})
    nameInput=draft.fontName=draft.typeface=''
    draw()
  }
  function endEdit(){
    session++
    props.fonts?.discard()
    picking=saving=fontError=false
  }
  function showReport(){
    if(searching || info || !report || saving || picking)return
    previous=body.value?.scrollTop??0
    info=report()
    draw()
    stopOverlay=mountFeedback(feedback.value!,info,report,back)
    sheet.value?.querySelector<HTMLButtonElement>('.report-head button')?.focus({preventScroll:true})
  }
  function find(){
    if(searching || info || saving || picking)return
    previous=body.value?.scrollTop??0
    searching=true
    draw()
    const index=settingIndex(!!fonts,!weather?'absent':weather.legacy?'legacy':'available',draft,canCue)
    stopOverlay=mountFind(findRoot.value!,index,locate,back)
  }
  function shortcut(e:KeyboardEvent){
    if(e.key!=='/' || e.isComposing || e.altKey || e.metaKey || e.ctrlKey || e.repeat ||
      !(e.target instanceof HTMLElement) || e.target.closest('input,select,textarea,[contenteditable]'))return
    e.preventDefault()
    find()
  }
  function clearOverlay(){
    stopOverlay?.()
    stopOverlay=undefined
    if(feedback.value)render(nothing,feedback.value)
    searching=false
    info=undefined
  }
  function back(){
    if(!searching && !info)return false
    const origin=searching?findButton:about
    clearOverlay()
    draw()
    body.value?.scrollTo(0,previous)
    origin.value?.focus({preventScroll:true})
    return true
  }
  function locate(item:Setting){
    if(!searching)return
    clearOverlay()
    if(item.section==='reading')editingFont=!!item.fonts
    page=item.section
    draw()
  const box=body.value
    const field=box?.querySelector<HTMLElement>('.fields '+item.selector)
    if(!box || !field){findButton.value?.focus({preventScroll:true});return}
    revealSetting(field)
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
  const excerpts = [
    ['海边的傍晚','最后一班渡轮刚刚离岸。远处的灯塔亮了起来，海面上铺开一道细长的金光。','你沿着堤岸往前走，听见潮水漫过石阶。','走到灯塔下'],
    ['灯塔下','塔门旁靠着一辆旧自行车。守塔人从窗里探出头，朝你挥了挥手。','回头看时，渡轮已经只剩下一点微光。','沿原路返回']
  ] as const
  async function confirm() {
    if(picking || saving || invalidName())return
    const turn=session
    const edits=preferenceChanges(props.initial,draft)
    try {
      if(props.fonts && edits.typeface!==undefined){
        saving=true
        draw()
        if(!await props.fonts.save(edits) || turn!==session)return
      }else props.save(edits)
      onClose()
    }catch{if(turn===session)error=true}
    finally{if(turn===session){saving=false;draw()}}
  }
  function resetEdge() {
    draft.edgeSide = defaults.edgeSide
    draft.edgeY = defaults.edgeY
  }
  function resetSection() {
    if (page === 'reading') {
      const {font, line, gap, controls, column, choiceAlign} = defaults
      Object.assign(draft, {font, line, gap, controls, column, choiceAlign})
    } else if (page==='tools') {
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
  function patch(change:Partial<Preferences>){
    Object.assign(draft,change)
    draw()
  }
  let prior:Preferences|undefined,priorFamily='',priorPhone=false,live=false
  function draw(){
    if(signal.aborted)return
    const initial=props.initial
    const family=draft.fontName || fonts?.family(draft.typeface) || ''
    const next=page==='reading' && editingFont?'fonts':page
    const changed=part!==next
    if(changed && body.value){
      offsets.set(part,body.value.scrollTop)
      releaseRadios(body.value)
    }else if(body.value && page==='tools' && draft.shortcutLayout!=='edge')releaseRadios(body.value,'edge-side')
    const last=prior
    const changes=last?preferenceChanges(last,draft):{}
    if(!last || changed || priorFamily!==family || priorPhone!==phone.matches ||
        ['font','line','gap','controls','column','choiceAlign'].some(k=>k in changes)){
      live=props.preview?.(phone.matches && page==='reading'?draft:undefined,family)??false
    }
    prior={...draft}
    priorFamily=family
    priorPhone=phone.matches
    part=next
    const sample=excerpts[scene?1:0]
    const dirty=Object.keys(preferenceChanges(initial,draft)).length>0
    const inside=searching || !!info
    const chosenAccent=draft.customColor?'':draft.accent
    const invalid=invalidName()
    const style={
      ...material(draft),
      '--sample-face':family ? `"${family}",system-ui,sans-serif` : undefined,
      '--sample-font': 16 * draft.font / 100 + 'px',
      '--sample-line': draft.line / 100,
      '--sample-width':Math.min(100,draft.column/54*100)+'%',
      '--sample-align':draft.choiceAlign==='center'?'center':'space-between',
      '--sample-gap': draft.gap + 'px',
      '--control-font': 15 * draft.controls / 100 + 'px'
    }
    render(html`
    <section ${ref(sheet)} class="sheet sw-surface sw-glass ${classMap({'reading-sheet':live})}" style=${styleMap(style)} @keydown=${shortcut}>
      <header ?inert=${inside}>
        ${draft.glass && draft.prismMotion?html`<span class="prism-light" aria-hidden="true"></span>`:nothing}
        <svg class="crest" aria-hidden="true" viewBox="0 0 32 32">
          <path d="M3 15C8 4 22 4 24 12c-3-3-8-2-8 2 0 5 8 6 13 0M3 21q6-5 13 0t13-1M6 26q5-3 10 0t9 0"></path>
          <path d="m26 2 1.4 3.6L31 7l-3.6 1.4L26 12l-1.4-3.6L21 7l3.6-1.4Z" fill="currentColor" stroke="none"></path>
        </svg>
        <h1 id="heading">界面设置</h1>
        <button ${ref(findButton)} class="sw-action find-setting" type="button" aria-label="查找设置" title="查找设置" ?disabled=${saving || picking} @click=${find}>
          <svg aria-hidden="true" viewBox="0 0 24 24"><circle cx="10" cy="10" r="6.5"></circle><path d="m15 15 5.5 5.5"></path></svg>
        </button>
        <button class="sw-action close" autofocus aria-label="关闭" @click=${onClose}>
          <svg aria-hidden="true" viewBox="0 0 24 24"><path d="m6 6 12 12M6 18 18 6"></path></svg>
        </button>
      </header>
      <nav ${ref(tabs)} aria-label="设置分类" ?inert=${saving || inside}>
        ${(Object.keys(sections) as (keyof typeof sections)[]).map(key=>{
          const label=sections[key]
          return html`<button class="sw-action" aria-pressed=${page===key} @click=${()=>{page=key;draw()}}>
          <svg aria-hidden="true" viewBox="0 0 24 24">
            ${key==='reading'?html`<path d="M12 6q-4-3-10-1v14q6-2 10 1 4-3 10-1V5q-6-2-10 1Zm0 0v14"></path>`:key==='tools'?html`<path d="M5 3h14a2 2 0 0 1 2 2v14a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2V5a2 2 0 0 1 2-2Zm16 4h-3a5 5 0 0 0 0 10h3M10 9l-3 3 3 3"></path>`:html`<path d="M12 2C9 6 4.8 10 4.8 14a7.2 7.2 0 0 0 14.4 0C19.2 10 15 6 12 2Zm-3.5 12q0 3 3.5 3.5"></path>`}
          </svg>${label}
        </button>`})}
      </nav>
      <div class="body" ${ref(body)} ?inert=${saving || inside}>
        <section class="fields" aria-label=${sections[page]}>
          <div class="heading">
            ${editingFont && page==='reading'?html`<h2>字体与列宽</h2>`:live?html`<button class="sw-action normal" aria-label="字号回到 100%" ?disabled=${draft.font===defaults.font} @click=${()=>{patch({font:defaults.font})}}>字号 100%</button>`:html`<h2>${page==='reading'?'字号与间距':page==='tools'?'快捷入口':'颜色与玻璃'}</h2>`}
            ${fonts && page==='reading'?html`<button class="sw-action font-edit" aria-expanded=${editingFont} @click=${()=>{editingFont=!editingFont;draw()}}>${editingFont?'返回排版':'字体与列宽'}</button>`:nothing}
            ${page!=='reading' || !editingFont?html`<button class="sw-action reset" @click=${()=>{resetSection();draw()}}>
              <svg aria-hidden="true" viewBox="0 0 24 24"><path d="M4 5v6h6M4 11a8 8 0 1 1 2 7"></path></svg>恢复本页默认

            </button>`:nothing}
          </div>
          ${page==='reading' && fonts && editingFont?html`<div class="typeface">
            <div class="font-example">潮水退去，渡轮靠了岸。<br>Harbour　07:26</div>
            <label class="font-name">
            本机字体名称

              <input type="text" maxlength="80" spellcheck="false" autocomplete="off" placeholder="例如 Microsoft YaHei" ?disabled=${picking} aria-invalid=${invalid} list="swn-faces" .value=${nameInput} @input=${textInput} @compositionend=${textInput}>
            </label>
            <datalist id="swn-faces">${names.map((name)=>html`<option value=${name}></option>`)}</datalist>
            ${invalid?html`<p role="alert">请只填一种字体的名称，不含引号或样式代码。</p>`:nothing}
            <div class="font-actions">
              <input ${ref(chooser)} type="file" accept=".ttf,font/ttf" hidden @cancel=${(e:Event)=>e.stopPropagation()} @change=${pick}>
              <button ${ref(chooseButton)} class="sw-action" aria-disabled=${picking} aria-busy=${picking} @click=${()=>{if(!picking)chooser.value?.click()}}>${picking?'读取中…':draft.typeface?'更换字体':'选择本地字体'}</button>
              <button class="sw-action" ?disabled=${picking || (!draft.typeface && !nameInput)} @click=${systemFont}>使用系统字体</button>
            </div>
            ${fontError?html`<p role="alert">无法读取这份字体。请选择 32 MB 以内的有效 TTF，原选择已保留。</p>`:!draft.fontName && draft.typeface && draft.typeface===initial.typeface && fonts.status==='missing'?html`<p role="alert">本机找不到可用的字体，已临时使用系统字体。</p>`:html`<p class="hint">填写名称只保存文字，也可导入本地 TTF（最多 32 MB）。找不到字体或缺字时用系统字体。</p>`}
            ${scale('column','正文宽度',' rem',draft.column,value=>patch({column:value}))}
            <div class="position">
              <span>独立选项</span>
              ${segments('align','正文选项对齐',alignment,draft.choiceAlign,value=>patch({choiceAlign:value}))}
            </div>
          </div>`:page==='reading'?html`
            ${scale('font','正文字号','%',draft.font,value=>patch({font:value}))}
            ${scale('controls','按钮大小','%',draft.controls,value=>patch({controls:value}))}
            ${scale('line','行距','%',draft.line,value=>patch({line:value}))}
            ${scale('gap','段落间距',' px',draft.gap,value=>patch({gap:value}))}
          `:page==='tools'?html`<div class="tools-view">${tools(draft,patch)}</div>`:html`
            <fieldset class="presets">
              <legend>暗色外观</legend>
              <div class="colors">
                ${(Object.keys(palettes) as (keyof typeof palettes)[]).map(id=>{
                  const tone=palettes[id]
                  return html`<label>
                  <input type="radio" name="palette" .value=${id} .checked=${draft.palette===id} @change=${()=>patch({palette:id})} style=${styleMap({'--shade':tone.well,'--face':tone.raised,'--glint':tone.muted})}>${tone.name}
                </label>`})}
              </div>
            </fieldset>
            <fieldset>
              <legend>强调色</legend>
              <div class="colors accents">
                ${(Object.keys(accents) as (keyof typeof accents)[]).map(id=>{
                  const [name,color]=accents[id]
                  return html`<label>
                  <input type="radio" name="accent" .value=${id} .checked=${chosenAccent===id} @change=${()=>patch({accent:id,customColor:''})} style=${styleMap({'--swatch':color})}>${name}
                </label>`})}
                <label class="custom ${classMap({using:draft.customColor})}">
                  <input type="color" aria-label="自定义强调色" .value=${draft.customColor || accents[draft.accent][1]} @input=${color} @change=${color}>自选

                </label>
              </div>
              ${draft.customColor && draft.customColor!==style['--swn-accent']?html`<p class="hint">
              为保持文字清晰，界面使用提亮后的 ${style['--swn-accent']}。
            </p>`:nothing}
            </fieldset>
            ${toggle('glass','Acrylic 玻璃',draft.glass,value=>patch({glass:value}))}
            ${scale('clarity','玻璃通透度','%',draft.clarity,value=>patch({clarity:value}),!!(!draft.glass))}
            ${weather?html`
              <div class="position weather">
                <span>天气氛围</span>
                ${segments('weather','天气氛围',weatherChoices,draft.weatherMode,value=>patch({weatherMode:value}),!!(!draft.glass || weather.legacy))}
              </div>
              ${scale('weatherStrength','边缘强度','%',draft.weatherStrength,value=>patch({weatherStrength:value}),!!(!draft.glass || draft.weatherMode==='off' || weather.legacy))}
              ${toggle('flow','雨滴汇流',draft.rainFlow,value=>patch({rainFlow:value}),!!(!draft.glass || draft.weatherMode!=='light' || weather.legacy))}
              <p class="hint weather-hint" aria-live="polite">
                ${weather.legacy?html`请停用旧版独立天气包并重载。天气已随主包提供。`:!draft.glass?html`开启 Acrylic 玻璃后可见天气效果。已保留档位和强度。`:draft.weatherMode==='off'?html`玻璃窗缘随时段和天气变化。选择轻动态可开启雨滴汇流。`:draft.weatherMode==='light' && !draft.rainFlow?html`${weather.message || '当前场景没有可见天气'}。汇流会用更多图形资源绘制雨滴。`:html`${weather.message || '当前场景没有可见天气'}。开启减少动态时保持静态。`}
              </p>
            `:nothing}
            <fieldset>
              <legend>交互动效</legend>
              ${toggle('prism','表冠动效',draft.prismMotion,value=>patch({prismMotion:value}),!!(!draft.glass))}
              <p class="hint">${draft.glass?'从侧边工具柄进入设置时，窗缘会从同侧亮起。':'开启 Acrylic 玻璃后可用。'}</p>
            </fieldset>
            ${fonts && canCue?html`<fieldset>
              <legend>阅读反馈</legend>
              ${toggle('reading-cue','返回正文时提示原处',draft.readingCue,value=>patch({readingCue:value}))}
              <p class="hint">沉浸阅读时，选中文字再查看状态或回看。返回时会短暂标出原文。</p>
            </fieldset>`:nothing}
            <div class="effects-off">
              <button class="sw-action" type="button" @click=${()=>{disableEffects();draw()}}>一键关闭特效</button>
              <p class="hint">关闭玻璃、窗缘天气、表冠动效和阅读提示，保留配色与强度。</p>
            </div>
          `}
        </section>
        ${!live?html`<aside aria-label="阅读预览">
          ${coast}
          <div class="sample">
            <h2>${sample[0]}</h2>
            <p>${sample[1]}</p>
            <p>${sample[2]}</p>
            <div class="compact">
              <span>${scene?'塔门旁停着一辆自行车。':'渡轮刚离岸。'}</span>
              <span>${scene?'有人向你挥手。':'灯塔亮了起来。'}</span>
            </div>
            <button class="sw-action" @click=${()=>{scene=1-scene;draw()}}>${sample[3]}<svg aria-hidden="true" viewBox="0 0 24 24"><path d="M4 12h16m-6-6 6 6-6 6"></path></svg></button>
          </div>
        </aside>`:nothing}
      </div>
      <footer ?inert=${inside} class="${classMap({'has-edits':dirty || error})}">
        ${report?html`<button ${ref(about)} type="button" class="sw-action about" ?disabled=${saving || picking} aria-label="版本与兼容" title="版本与兼容" @click=${showReport}>
          <svg aria-hidden="true" viewBox="0 0 24 24"><circle cx="12" cy="12" r="9"></circle><path d="M12 11v5m0-9v.4"></path></svg>
          <b>版本与兼容</b>
        </button>`:nothing}
        <span role="status" class="${classMap({failure:error})}">
          ${error?html`保存失败<em>，请重试</em>`:dirty?html`<em>正在预览，</em>尚未保存`:html`保存后应用到阅读界面`}
        </span>
        <button class="sw-action" @click=${onClose}>${dirty?'放弃更改':'取消'}</button>
        <button class="sw-action save" ?disabled=${!dirty || picking || saving || invalid} @click=${confirm}>${saving?'保存中…':'保存'}</button>
      </footer>
      ${searching?html`<div class="settings-find" ${ref(findRoot)}></div>`:nothing}
      ${info?html`<div ${ref(feedback)} class="feedback" role="region" aria-label="版本与兼容"></div>`:nothing}
    </section>
    `,panel)
    if(changed)body.value?.scrollTo(0,offsets.get(next)??0)
    if(!last || 'glass' in changes || 'clarity' in changes)light?.update(draft)
    if(last && ['glass','weatherMode','weatherStrength','rainFlow'].some(k=>k in changes)){
      const {glass,weatherMode,weatherStrength,rainFlow}=draft
      weather?.change({glass,weatherMode,weatherStrength,rainFlow})
    }
  }
  function refresh(){queueMicrotask(draw)}
  draw()
  const stopTabs=tabMotion(tabs.value!,'button[aria-pressed=true]')
  phone.addEventListener('change',draw,{signal})
  fonts?.changes.addEventListener('change',refresh,{signal})
  weather?.changes.addEventListener('change',refresh,{signal})
  light=props.dress?.(sheet.value!)
  light?.update(draft)
  return {
    back,
    reset(initial:Preferences,preview?:ReadingPreview){
      clearOverlay()
      unmark?.()
      endEdit()
      props.initial=initial
      props.preview=preview
      Object.assign(draft,initial)
      nameInput=initial.fontName
      error=false
      prior=undefined
      weather?.change()
      draw()
    },
    unmount(){
      events.abort()
      clearOverlay()
      unmark?.()
      weather?.change()
      stopTabs()
      endEdit()
      props.preview?.()
      light?.release()
      releaseRadios(panel)
      render(nothing,panel)
    }
  }
}
