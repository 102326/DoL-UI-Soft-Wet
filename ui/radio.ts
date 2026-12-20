import type {ObjectDirective} from 'vue'

// Chromium can retain a whole detached settings subtree via its named
// RadioButtonGroup on the shared shadow root. Unregister only the retiring
// inputs while still in that root, including when switching settings tabs.
export const vRadioGroup:ObjectDirective<HTMLInputElement>={
  beforeUnmount(input){
    input.removeAttribute('name')
  }
}
