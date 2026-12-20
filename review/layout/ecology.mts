import assert from 'node:assert/strict'
import type {Page} from 'playwright'
import {enterStore} from './native-clothes.mts'
import {checkMapleBirch,checkModHub,checkModHubSwipe} from './overlay-path.mts'
import {mapleReading,moduleState} from './maple.mts'
import {checkAvatars} from './avatars.mts'
import {checkCheats} from './cheats.mts'
import {checkDeadwood} from './deadwood.mts'

type Restart=()=>Promise<Page>
type RecordCheck=(message:string)=>void

// Each caller verifies the actual ZIPs, script caches, order, versions and
// known patch log on every start. A restart returns a fresh title screen
// in the same isolated profile. Keep manager actions outside these paths.
export async function mixedProfile(page:Page,restart:Restart,check:RecordCheck){
  await checkModHub(page)
  await checkMapleBirch(page)
  await enterStore(page,'start2')
  const first=await checkModHubSwipe(page)
  assert.equal(first.count,15)
  await mapleReading(page)
  await checkAvatars(page,true,true,false)
  const after=await checkModHubSwipe(page)
  assert.equal(after.count,first.count)
  check('Mixed: ModHub 15 → 1 → 15, MapleBirch drawing and settings, both avatar sources, then 15 items again')
  await checkCheats(await restart(),true,check)
  await checkDeadwood(await restart(),true,check)
  const again=await restart()
  await moduleState(again,true)
  await checkModHub(again,'reloaded')
  await checkAvatars(again,true,true)
  check('Mixed restart: same active modules, ModHub, saved theme and one visible avatar')
}

export async function mixedWithdrawal(page:Page,restart:Restart,check:RecordCheck){
  await checkAvatars(page,false,true)
  await checkCheats(await restart(),false,check)
  await checkDeadwood(await restart(),false,check)
  check('Withdrew only Next: ModHub, CE inputs, both original avatars, journal, phone and equipment preserved')
}
