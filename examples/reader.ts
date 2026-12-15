import {connect} from '../sdk/connect'

declare const __NEXT_BUILD__:string
connect('SFPlainReader',__NEXT_BUILD__)?.registerInterface({
  id:'SFPlainReader',title:'纸页阅读',
  entry:{id:'sf-reader-mode',title:'宽松行距'},
  mount(button,{rail,passages},publish){
    const style=button.ownerDocument.createElement('style')
    style.textContent=`
      #ui-bar[data-sf-paper]{background:#25221f}
      #sf-reader-mode{min-height:44px;color:#f6ca91;border-radius:8px}
      #passages[data-sf-paper]>.passage{line-height:1.65;max-width:44em;margin-inline:auto}
      #passages[data-sf-paper="wide"]>.passage{line-height:2.1}`
    button.ownerDocument.head.append(style)
    rail.dataset.sfPaper=''
    passages.dataset.sfPaper=''
    button.setAttribute('aria-pressed','false')
    button.onclick=()=>{
      const wide=passages.dataset.sfPaper!=='wide'
      passages.dataset.sfPaper=wide?'wide':''
      button.setAttribute('aria-pressed',String(wide))
    }
    publish({accent:'#f6ca91',surface:'#292521',text:'#f8efe0'})
    return {dispose(){
      button.onclick=null
      style.remove()
      delete rail.dataset.sfPaper
      delete passages.dataset.sfPaper
    }}
  }
})
