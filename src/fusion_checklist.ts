import { personaImage } from './persona_art'
import { byId, nameOf, skillName, traitName } from './engine'
import type { SavedRecipe } from './saved_recipes'
import { normalizePlan } from './goal_recommend'

type Item = { key: string; label: string; personaId: string; materialId?: string; notes?: string[] }
type Stage = { title: string; items: Item[] }
const esc=(s:string)=>s.replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]!))

export function checklistStages(recipe: SavedRecipe): Stage[] {
  const stages: Stage[]=[]
  function add(targetId:string, ids:string[], build:SavedRecipe['build'], prefix:string, level?:number) {
    const plan=normalizePlan(build.plan)
    const items:Item[]=[]
    const target=byId.get(targetId)!
    for(const id of ids) {
      const p=byId.get(id)!
      const required=plan.materialLevels[id]??p.baseLevel
      items.push({personaId:id,key:prefix+':material:'+id,label:nameOf(p)+' 준비 · Lv. '+required,materialId:id})
      if(required>p.baseLevel && !plan.inventoryMaterials[id]) {
        items.push({personaId:id,key:prefix+':level:'+id,label:nameOf(p)+' Lv. '+required+'까지 육성'})
      }
      for(const skill of plan.cardSkills[id]||[]) {
        items.push({personaId:id,key:prefix+':card:'+id+':'+skill,label:nameOf(p)+'에 '+skillName(skill)+' 카드 부여'})
      }
    }
    items.push({personaId:targetId,key:prefix+':fusion',label:nameOf(target)+' 합체 및 계승 확인',
      notes:[...build.skills.map(skillName),...(build.trait?['특성 · '+traitName(build.trait)]:[])]})
    if(level && level>target.baseLevel) items.push({personaId:targetId,key:prefix+':result-level',label:nameOf(target)+' Lv. '+level+'까지 육성'})
    stages.push({title:(stages.length+1)+'단계 · '+nameOf(target),items})
  }
  if(recipe.step) add(recipe.step.targetId,recipe.step.ingredientIds,recipe.step.build,'step',recipe.step.level)
  add(recipe.targetId,recipe.ingredientIds,recipe.build,'final')
  return stages
}

export function checklistDone(recipe: SavedRecipe): Set<string> {
  const items=checklistStages(recipe).flatMap(s=>s.items)
  if(Array.isArray(recipe.checklistDone)) {
    const allowed=new Set(items.map(i=>i.key))
    return new Set(recipe.checklistDone.filter(key=>allowed.has(key)))
  }
  return new Set(items.filter(i=>i.materialId && recipe.preparedIds?.includes(i.materialId)).map(i=>i.key))
}

export function checklistHtml(recipe: SavedRecipe) {
  const stages=checklistStages(recipe)
  const done=checklistDone(recipe)
  const total=stages.reduce((n,s)=>n+s.items.length,0)
  return `<details class="fusion-checklist" open><summary>합체 과정 체크리스트 <span data-check-count aria-live="polite">${done.size} / ${total}</span></summary>
    <progress aria-label="합체 진행률" value="${done.size}" max="${total}"></progress>
    ${stages.map(stage=>`<section><h4>${esc(stage.title)}</h4><div class="material-checklist">
      ${stage.items.map(item=>`<label><input type="checkbox" data-check-recipe="${esc(recipe.id)}" data-check-key="${esc(item.key)}" ${done.has(item.key)?'checked':''}>
        <img class="check-portrait" src="${personaImage(byId.get(item.personaId)!)}" alt="" loading="lazy">
        <span class="check-task">${esc(item.label)}${item.notes?.length?
          `<span class="check-notes">${item.notes.map(note=>`<span>${esc(note)}</span>`).join('')}</span>`:''}</span></label>`).join('')}
    </div></section>`).join('')}</details>`
}

export function updateChecklist(recipe: SavedRecipe, key: string, checked: boolean) {
  const stages=checklistStages(recipe)
  if(!stages.some(stage=>stage.items.some(item=>item.key===key))) return
  const done=checklistDone(recipe)
  if(checked) done.add(key); else done.delete(key)
  recipe.checklistDone=[...done]
  recipe.preparedIds=stages.at(-1)!.items.filter(item=>item.materialId && done.has(item.key)).map(item=>item.materialId!)
}
