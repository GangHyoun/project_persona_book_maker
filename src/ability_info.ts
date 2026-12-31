import skillDescriptions from './data/p5r/skill-descriptions.json'
import traitDescriptions from './data/p5r/trait-descriptions.json'
import { skillName, traitName, skills, traits, personas, byId, nameOf, externalSkillSources } from './engine'
import { skillCardSources } from './skill_cards'
import { accidentKo, otherKo } from './skill_card_sources'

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
  const card=kind==='skill'?skillCardSources(id):undefined
  const learners=kind==='skill'?personas.flatMap(p=>p.skills.filter(s=>s.skillId===id).map(s=>({p,level:s.initial?0:s.learnLevel??0}))):[]
  const personaLinks=(ids:string[])=>ids.map(pid=>byId.get(pid)).filter(p=>!!p).map(p=>
    `<button type="button" class="ability-link" data-source-persona="${esc(p.id)}">${esc(nameOf(p))}</button>`).join(' · ')
  const cardSection=(title:string, content:string)=>content?`<div class="source-row"><strong>${title}</strong><div>${content}</div></div>`:''
  const sources=kind==='skill'?`<section class="ability-sources"><h3>스킬 획득 경로</h3>
    ${cardSection('페르소나 습득',learners.map(({p,level})=>personaLinks([p.id])+(level?' · Lv. '+level:' · 초기')).join('<br>'))}
    ${cardSection('별도 획득',externalSkillSources.get(id)==='Network Fusion'?'네트워크 합체':'')}
    ${card?'<h3>스킬 카드</h3>':''}
    ${card?cardSection('교섭',personaLinks(card.negotiation))+cardSection('일반 아이템화',personaLinks(card.itemization))+
      cardSection('경보 아이템화',personaLinks(card.alarmItemization))+
      cardSection('경보 사고 조건',card.accident.map(accidentKo).map(esc).join('<br>'))+
      cardSection('기타 획득처',card.other.map(otherKo).map(esc).join('<br>')):''}
    ${!learners.length&&!card&&!externalSkillSources.has(id)?'<p>등록된 획득 경로가 없습니다.</p>':''}
  </section>`:''
  const previous=document.activeElement as HTMLElement | null
  const dialog=document.createElement('dialog')
  let navigating=false
  dialog.className='ability-dialog'
  dialog.setAttribute('aria-label',name+' 설명')
  dialog.innerHTML=`<div class="dialog-content">
    <button type="button" class="dialog-close icon-button" aria-label="닫기">×</button>
    <span class="kicker">${kind==='skill'?'SKILL':'TRAIT'}</span>
    <h2>${esc(name)}</h2>
    ${english?`<p>${esc(english)}</p>`:''}
    <p class="ability-description">${esc(description||'등록된 설명이 없습니다.')}</p>
    ${sources}
  </div>`
  document.body.append(dialog)
  dialog.querySelector('button')!.addEventListener('click',()=>dialog.close())
  dialog.addEventListener('click',e=>{
    const source=(e.target as HTMLElement).closest<HTMLElement>('[data-source-persona]')
    if(source?.dataset.sourcePersona) {
      const id=source.dataset.sourcePersona
      navigating=true
      dialog.close()
      // Open through the same event handler even when the persona is not on the current page.
      const action=document.createElement('button')
      action.dataset.detail=id
      action.dispatchEvent(new MouseEvent('click',{bubbles:true}))
    }
  })
  dialog.addEventListener('click',e=>{ if(e.target===dialog) dialog.close() })
  dialog.addEventListener('close',()=>{ dialog.remove(); if(!navigating) previous?.focus() },{once:true})
  dialog.showModal()
}
