import type {LoaderWindow} from '../sdk/connect'

// In this Loader a missing getMod() lookup emits a console error and can
// open ModHub's log over the player's current window.
export function optionalMod(win:LoaderWindow|null,id:string){
  const loader=win?.modUtils
  if(loader?.getModListName?.().includes(id))return loader.getMod?.(id)
}
