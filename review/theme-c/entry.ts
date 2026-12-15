import {createApp} from 'vue'
import Atlas from './Atlas.vue'
declare const __LOCAL__:string
const sheet=document.createElement('style')
sheet.textContent=__LOCAL__
document.head.append(sheet)
createApp(Atlas).mount('#app')
