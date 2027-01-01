import {html,nothing,render} from 'lit'
import {reportText,type Report} from './feedback'

export function mountFeedback(node:HTMLElement,data:Report,back:()=>void){
  const plain=reportText(data)
  let result:'ready'|'copying'|'copied'|'manual'='ready'
  let notice=''
  async function copy(){
    if(result==='copying')return
    result='copying'
    draw()
    try{
      await navigator.clipboard.writeText(plain)
      result='copied'
    }catch{result='manual'}
    if(!node.isConnected)return
    draw()
    const manual=node.querySelector('textarea')
    manual?.focus({preventScroll:true})
    manual?.select()
  }
  function reveal(){
    notice=data.revealPicker?.()?'已在侧栏显示「选择主界面」。退出设置后即可切换。':'请展开侧栏查看「选择主界面」。'
    draw()
  }
  const list=(entries:Report['versions'])=>entries.map(([key,value])=>html`
    <div><dt>${key}</dt><dd class=${value==='正在使用'?'current':nothing}>${value}</dd></div>`)
  function draw(){
    render(html`
      <div class="report-head">
        <button type="button" class="sw-action" @click=${back}>
          <svg aria-hidden="true" viewBox="0 0 24 24"><path d="m15 5-7 7 7 7"/></svg>返回
        </button>
        <h2>版本与兼容</h2>
        <button class="sw-action" type="button" ?disabled=${result==='copying'} @click=${copy}>
          ${result==='copied'?'已复制':'复制摘要'}
        </button>
      </div>
      <div class="report-body">
        ${data.revealPicker?html`
          <button type="button" class="sw-action" @click=${reveal}>在侧栏显示「选择主界面」</button>
          <p role="status">${notice}</p>`:nothing}
        <p>只在本机查看。复制内容不含剧情、存档、字体名或文件路径。</p>
        ${result==='manual'?html`
          <p role="status">系统未允许自动复制。请选中下方文字手动复制。</p>
          <textarea aria-label="可手动复制的摘要" .value=${plain} readonly spellcheck="false"></textarea>
        `:html`
          <dl>${list(data.versions)}</dl>
          <h3>页面布局</h3><p>按已保存的设置和当前页面判断。</p>
          <dl class="layout">${list(data.layout)}</dl>
          <h3>可选适配</h3><p>这里只能确认加载情况，实际效果请到对应界面查看。</p>
          ${data.adapters.length?html`<ul>${data.adapters.map(item=>html`<li>${item}</li>`)}</ul>`:nothing}
          ${data.note?html`<p class="report-note">${data.note}</p>`:nothing}`}
      </div>`,node)
  }
  draw()
}
