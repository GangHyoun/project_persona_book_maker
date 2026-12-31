import cardData from './data/p5r/skill-cards.json'
import { byId, nameOf, skillName } from './engine'
import { accidentKo, otherKo } from './skill_card_sources'

export const skillCardIds = new Set(cardData.map(card => card.skillId))
export const hasSkillCard = (id: string) => skillCardIds.has(id)
export const skillCardLabel = (id: string) => hasSkillCard(id) ? ' · 스킬 카드' : ''
const cards = new Map(cardData.map(card => [card.skillId, card]))
export const skillCardSources = (id: string) => cards.get(id)
const esc = (s: string) => s.replace(/[&<>"']/g, c => ({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]!))

export function skillCardBadge(id: string): string {
  return hasSkillCard(id)
    ? `<button type="button" class="skill-card-tag" data-skill-card="${esc(id)}" aria-label="${esc(skillName(id))} 스킬 카드 획득처">스킬 카드</button>`
    : ''
}

export function showSkillCard(id: string) {
  const card=cards.get(id)
  if(!card) return
  const previous=document.activeElement as HTMLElement | null
  const dialog=document.createElement('dialog')
  dialog.className='skill-card-dialog'
  const section=(title: string, entries: string[]) => entries.length
    ? `<section><h3>${title}</h3><ul>${entries.map(s=>`<li>${esc(s)}</li>`).join('')}</ul></section>`
    : ''
  const personaNames=(ids: string[]) => ids.map(id=>byId.has(id)?nameOf(byId.get(id)!):id)
  dialog.setAttribute('aria-label',skillName(id)+' 스킬 카드 획득처')
  dialog.innerHTML=`<div class="dialog-content">
    <button type="button" class="dialog-close icon-button" aria-label="닫기">×</button>
    <span class="kicker">SKILL CARD</span><h2>${esc(skillName(id))}</h2>
    <p>${esc(card.nameEn)} · 스킬 카드 획득처</p>
    ${section('교섭',personaNames(card.negotiation))}
    ${section('일반 아이템화',personaNames(card.itemization))}
    ${section('경보 아이템화',personaNames(card.alarmItemization))}
    ${section('경보 사고 조건',card.accident.map(accidentKo))}
    ${section('기타 획득처',card.other.map(otherKo))}
    <p class="hint">경보 사고 조건은 무작위 획득 조건입니다.</p>
  </div>`
  document.body.append(dialog)
  dialog.querySelector('button')!.addEventListener('click',()=>dialog.close())
  dialog.addEventListener('click',e=>{ if(e.target===dialog) dialog.close() })
  dialog.addEventListener('close',()=>{ dialog.remove(); previous?.focus() },{once:true})
  dialog.showModal()
}
