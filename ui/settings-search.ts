import {accents,palettes} from './preferences'

export const sections={reading:'阅读排版',appearance:'界面外观',tools:'快捷工具'} as const
export type Section=keyof typeof sections
export type Setting={section:Section;label:string;selector:string;words:string;fonts?:boolean;reason?:string}

// Search only known labels. No document text, entered values, file names or
// live shortcut names are indexed. A disabled option leads to its prerequisite.
type Row=[label:string,selector:string,aliases:string,reason?:string]
function group(section:Section,rows:Row[],fonts=false):Setting[]{
  return rows.map(([label,selector,words,reason])=>({section,label,words,selector,reason,fonts}))
}
const range=(id:string)=>'[data-field="'+id+'"] input[type=range]'
const reading=group('reading',[
  ['正文字号',range('font'),'字体大小 缩放'],
  ['按钮大小',range('controls'),'控件字号 操作尺寸'],
  ['行距',range('line'),'行间距 行高'],
  ['段落间距',range('gap'),'段距 空白']
])
const fonts=group('reading',[
  ['本机字体名称','.font-name input','系统字体 字体名 输入'],
  ['选择本地字体','.font-actions button','导入字体 更换字体 TTF 使用系统字体'],
  ['正文宽度',range('column'),'列宽 阅读宽度 沉浸阅读 铺满'],
  ['正文选项对齐','[name=align]:checked','独立选项 左对齐 居中']
],true)

export function settingIndex(hasFonts:boolean,weather:'absent'|'legacy'|'available',draft:{
  glass:boolean;weatherMode:string;shortcutLayout:string;edgeEnabled:boolean;shopEnabled:boolean;customColor:string
},canCue:boolean){
  const edge=draft.shortcutLayout==='edge'
  const enable=draft.edgeEnabled?undefined:'先显示工具柄'
  const glass=draft.glass?undefined:'先开启玻璃'
  const sky=weather==='legacy'?'请停用旧天气包':glass
  const appearance:Row[]=[
    ['暗色外观','.presets input:checked','主题 颜色 '+Object.values(palettes).map(p=>p.name).join(' ')],
    ['强调色','.accents input'+(draft.customColor?'[type=color]':':checked'),'配色 颜色 '+Object.values(accents).map(([n])=>n).join(' ')],
    ['自定义强调色','.accents input[type=color]','自选颜色 取色器'],
    ['Acrylic 玻璃','[data-setting=glass] input','毛玻璃 透明 模糊'],
    ['玻璃通透度',range('clarity'),'毛玻璃 透明度',glass],
    ['表冠动效','[data-setting=prism] input','菱镜 侧边工具柄 窗缘高光 交互',glass],
    ['一键关闭特效','.effects-off button','关闭全部特效 低负担']
  ]
  if(weather!=='absent')appearance.push(
    ['天气氛围','[name=weather]:checked','雨 雪 雾 流水 动效',sky],
    ['边缘强度',range('weatherStrength'),'天气强度 雨量',sky??(draft.weatherMode==='off'?'先开启天气':undefined)],
    ['雨滴汇流','[data-setting=flow] input','雨天 流水 雨丝 天气 动态',sky??(draft.weatherMode!=='light'?'先选择轻动态':undefined)]
  )
  const tools:Row[]=[
    ['入口布局','[name=shortcut-layout]:checked','快捷面板 悬浮球 侧边工具柄 底栏'],
    [edge?'显示贴边工具柄':'显示底栏','[data-setting=enabled] input','隐藏 找回 快捷入口 悬浮球']
  ]
  if(edge)tools.push(
    ['向内轻扫开合','[data-setting=swipe] input','工具柄 滑动 手势',enable],
    ['停靠位置','[name=edge-side]:checked','工具柄 位置 左侧 右侧 恢复位置',enable]
  )
  tools.push(
    ['快捷项与排序','.shortcut-order button.inclusion','自定义 底栏 顺序 沉浸阅读 回看'],
    ['侧栏紧凑状态条','[data-setting=compact] input','侧边栏 数值条 状态栏'],
    ['正文指令区','[data-setting=choices] input','阅读 行动 独行选项 页面布局'],
    ['商店','[data-setting=shop] input','购物 服装店 超市 摊位 家具 墙饰 农产品 页面布局'],
    ['进店默认服装类型','.shop-type select','商店 服装店 性别 筛选',draft.shopEnabled?undefined:'先开启商店布局'],
    ['衣柜','[data-setting=wardrobe] input','衣橱 页面布局'],
    ['战斗','[data-setting=round] input','回合 页面布局'],
    ['原生弹窗','[data-setting=overlays] input','窗口 日志 社交 存档 页面布局']
  )
  if(hasFonts && canCue)appearance.push(['返回正文时提示原处','[data-setting=reading-cue] input','阅读反馈 阅读续线 选中文字 焦点 高亮 返回原处'])
  return [...reading,...(hasFonts?fonts:[]),
    ...group('appearance',appearance),...group('tools',tools)]
}

export function findSettings(index:Setting[],text:string){
  const terms=text.trim().toLowerCase().split(/\s+/u)
  if(!terms[0])return index
  return index.filter(s=>{
    const haystack=[s.label,s.words,sections[s.section]].join(' ').toLowerCase()
    return terms.every(q=>haystack.includes(q))
  }).sort((a,b)=>Number(b.label.toLowerCase().includes(terms[0]!))-Number(a.label.toLowerCase().includes(terms[0]!)))
}
