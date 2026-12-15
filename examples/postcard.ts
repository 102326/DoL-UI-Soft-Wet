// Offline example. The extension owns its draft, the host owns its surface.
import {connect} from '../sdk/connect'

declare const __NEXT_BUILD__:string
const host=connect('SFPostcard',__NEXT_BUILD__)
let draft='愿潮水替我捎来一封回信。'

host?.registerPanel({
  id:'sf-postcard',title:'写一张明信片',
  render({element,close,signal}){
    const template=document.querySelector<HTMLTemplateElement>('#postcard')
    const mailbox=document.getElementById('message')
    if(!template||!mailbox)throw Error('Missing postcard template')
    element.append(template.content.cloneNode(true))
    const input=element.querySelector('textarea')!
    const save=element.querySelector<HTMLButtonElement>('[data-keep]')!
    input.value=draft
    input.addEventListener('input',()=>{
      draft=input.value
      save.disabled=!draft.trim()
    },{signal})
    save.disabled=!draft.trim()
    save.addEventListener('click',()=>{
      mailbox.textContent=draft
      close()
    },{signal})
  }
})
