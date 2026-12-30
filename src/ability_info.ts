import skillDescriptions from './data/p5r/skill-descriptions.json'
import traitDescriptions from './data/p5r/trait-descriptions.json'
import { skillName, traitName, skills, traits } from './engine'

const descriptions = {
  skill: new Map(skillDescriptions.map(row=>[row.skillId,row.descriptionKo])),
  trait: new Map(traitDescriptions.map(row=>[row.traitId,row.descriptionKo]))
}
type Kind = 'skill' | 'trait'
const esc=(s:string)=>s.replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]!))
export function abilityButton(kind: Kind, id: string, label?: string) {
  if(!id) return ''
  const name=kind==='skill'?skillName(id):traitName(id)
  return `<button type="button" class="ability-link" data-ability-kind="${kind}" data-ability-id="${esc(id)}" aria-label="${esc(name)} 설명 보기">${esc(label||name)}</button>`
}

export function showAbilityInfo(kind: Kind, id: string) {
  const name=kind==='skill'?skillName(id):traitName(id)
  const english=(kind==='skill'?skills:traits).get(id)
  const description=descriptions[kind].get(id)
  const previous=document.activeElement as HTMLElement | null
  const dialog=document.createElement('dialog')
  dialog.className='ability-dialog'
  dialog.setAttribute('aria-label',name+' 설명')
  dialog.innerHTML=`<div class="dialog-content">
    <button type="button" class="dialog-close icon-button" aria-label="닫기">×</button>
    <span class="kicker">${kind==='skill'?'SKILL':'TRAIT'}</span>
    <h2>${esc(name)}</h2>
    ${english?`<p>${esc(english)}</p>`:''}
    <p class="ability-description">${esc(description||'등록된 설명이 없습니다.')}</p>
  </div>`
  document.body.append(dialog)
  dialog.querySelector('button')!.addEventListener('click',()=>dialog.close())
  dialog.addEventListener('click',e=>{ if(e.target===dialog) dialog.close() })
  dialog.addEventListener('close',()=>{ dialog.remove(); previous?.focus() },{once:true})
  dialog.showModal()
}
