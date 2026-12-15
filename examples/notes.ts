import {connect} from '../sdk/connect'

declare const __NEXT_BUILD__:string
connect('SFTravelNotes',__NEXT_BUILD__)?.registerPanel({
  id:'sf-travel-notes',
  title:'旅行笔记',
  widget:'sfTravelNotes'
})
