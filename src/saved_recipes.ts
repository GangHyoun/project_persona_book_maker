import { byId, skillInfo, traits, nameOf, skillName, traitName, available, fuse, recipesFor } from './engine'
import { normalizePlan, scoreRecipe } from './goal_recommend'
import type { GoalBuild, Recommendation, TreasureLevel } from './goal_recommend'

export type SavedRecipe = { id: string; targetId: string; ingredientIds: string[]; build: GoalBuild; treasureLevel?: TreasureLevel; savedAt: number }
const esc=(s:unknown)=>String(s??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]!))
export function normalizeSavedRecipes(value: unknown): SavedRecipe[] {
  if(!Array.isArray(value)) return []
  const result:SavedRecipe[]=[]
  for(const item of value) {
    if(!item || typeof item!=='object') continue
    const r=item as Partial<SavedRecipe>
    if(typeof r.id!=='string' || !r.id || result.some(x=>x.id===r.id) || !r.targetId || !byId.has(r.targetId) ||
      !Array.isArray(r.ingredientIds) || r.ingredientIds.length<2 || r.ingredientIds.some(id=>typeof id!=='string'||!byId.has(id)) ||
      !r.build || !Array.isArray(r.build.skills)) continue
    const build:GoalBuild={skills:[...new Set(r.build.skills.filter(id=>typeof id==='string' && skillInfo.has(id)))].slice(0,8),
      trait:typeof r.build.trait==='string' && traits.has(r.build.trait)?r.build.trait:'',plan:normalizePlan(r.build.plan)}
    let treasureLevel:TreasureLevel|undefined
    const t=r.treasureLevel
    if(t && r.ingredientIds.includes(t.personaId) && [t.min,t.max,t.chosen].every(Number.isFinite) &&
      t.min>=1 && t.max<=99 && t.chosen>=t.min && t.chosen<=t.max) treasureLevel={...t}
    result.push({id:r.id,targetId:r.targetId,ingredientIds:[...new Set(r.ingredientIds)],build,treasureLevel,
      savedAt:typeof r.savedAt==='number' && Number.isFinite(r.savedAt)?r.savedAt:0})
  }
  return result
}
function signature(r: SavedRecipe) {
  const plan=normalizePlan(r.build.plan)
  return JSON.stringify([r.targetId,[...r.ingredientIds].sort(),r.ingredientIds.slice().sort().map(id=>[id,plan.materialLevels[id]??byId.get(id)?.baseLevel]),
    [...r.build.skills].sort(),r.build.trait])
}
export function makeSavedRecipe(targetId: string, rec: Recommendation, build: GoalBuild): SavedRecipe {
  const plan=normalizePlan(build.plan)
  const levels:Record<string,number>={}
  for(const p of rec.recipe.ingredients) levels[p.id]=rec.treasureLevel?.personaId===p.id?rec.treasureLevel.chosen:(plan.materialLevels[p.id]??p.baseLevel)
  plan.materialLevels=levels
  plan.lockedIds=plan.lockedIds.filter(id=>id===targetId || rec.recipe.ingredients.some(p=>p.id===id))
  return {id:globalThis.crypto?.randomUUID?.() || Date.now().toString(36)+'-'+Math.random().toString(36).slice(2),
    targetId,ingredientIds:rec.recipe.ingredients.map(p=>p.id),build:{skills:[...build.skills],trait:build.trait,plan},
    treasureLevel:rec.treasureLevel?{...rec.treasureLevel}:undefined,savedAt:Date.now()}
}
export function isDuplicateRecipe(list: SavedRecipe[], candidate: SavedRecipe) {
  const key=signature(candidate)
  return list.some(r=>signature(r)===key)
}
export function evaluateSaved(r: SavedRecipe, enabled: Set<string>) {
  const target=byId.get(r.targetId)!
  const ingredients=r.ingredientIds.map(id=>byId.get(id)!).filter(Boolean)
  const plan=normalizePlan(r.build.plan)
  const recommendation=scoreRecipe(target,r.build,{result:target,ingredients},r.treasureLevel)
  let valid=available(target,enabled) && ingredients.every(p=>available(p,enabled))
  if(valid && ingredients.length===2) valid=fuse(ingredients[0],ingredients[1],enabled,plan.materialLevels)?.id===target.id
  else if(valid) valid=recipesFor(target,enabled).some(x=>x.ingredients.map(p=>p.id).sort().join('|')===r.ingredientIds.slice().sort().join('|'))
  return {target,ingredients,recommendation,valid,plan}
}
function skillLabel(s: Recommendation['skills'][number]) {
  return s.status==='native'?(s.learnLevel?'직접 습득 Lv. '+s.learnLevel:'초기 습득'):
    s.status==='inherit'?'계승 · '+s.sources.map(nameOf).join(', '):s.status==='capacity'?'슬롯 부족':s.reason||'충족 불가'
}
export function savedRecipesPage(list: SavedRecipe[], enabled: Set<string>, selected: Set<string>, targetFilter: string) {
  const filtered=list.filter(r=>!targetFilter || r.targetId===targetFilter).sort((a,b)=>b.savedAt-a.savedAt)
  const comparison=list.filter(r=>selected.has(r.id)).slice(0,3)
  const targets=[...new Set(list.map(r=>r.targetId))].map(id=>byId.get(id)!).sort((a,b)=>nameOf(a).localeCompare(nameOf(b),'ko'))
  const cards=filtered.map(r=>{
    const {target,ingredients,recommendation:x,valid,plan}=evaluateSaved(r,enabled)
    return '<article class="recipe saved-recipe"><div class="recipe-top"><strong>'+esc(nameOf(target))+' · Lv. '+target.baseLevel+'</strong>'+
      '<label class="saved-compare"><input type="checkbox" data-compare="'+esc(r.id)+'" '+(selected.has(r.id)?'checked':'')+' '+(!selected.has(r.id)&&selected.size>=3?'disabled':'')+'> 비교</label></div>'+
      (!valid?'<p class="goal-blocked">현재 DLC 설정 또는 합체 조건에서 사용할 수 없습니다.</p>':'')+
      (x.blocked.length?'<p class="goal-blocked">'+esc(x.blocked.join(' · '))+'</p>':'')+
      '<div class="goal-recipe-materials">'+ingredients.map(p=>'<button data-detail="'+esc(p.id)+'">'+esc(nameOf(p))+' · Lv. '+(plan.materialLevels[p.id]??p.baseLevel)+'</button>').join(' + ')+'</div>'+
      '<p class="hint">목표 '+x.matched+' / '+(r.build.skills.length+(r.build.trait?1:0))+' 충족 · 계승 '+x.slots+'칸</p>'+
      '<details><summary>계승 정보</summary><div class="goal-match-list">'+x.skills.map(s=>'<span class="match-'+s.status+'">'+esc(skillName(s.id))+' · '+esc(skillLabel(s))+'</span>').join('')+
      (r.build.trait?'<span>'+esc(traitName(r.build.trait))+' · '+esc(x.trait==='native'?'기본 특성':x.trait==='inherit'?'계승 후보':'충족 불가')+'</span>':'')+'</div></details>'+
      '<div class="saved-actions"><button class="more" data-detail="'+esc(target.id)+'">결과 상세</button><button class="more" data-delete-recipe="'+esc(r.id)+'">저장 삭제</button></div></article>'
  }).join('')
  const compareHtml=comparison.length>=2?'<section class="saved-comparison"><h2>레시피 비교</h2><div class="compare-grid">'+comparison.map(r=>{
    const {target,ingredients,recommendation:x,valid,plan}=evaluateSaved(r,enabled)
    return '<article class="recipe"><h3>'+esc(nameOf(target))+'</h3><p class="hint">'+(valid&&!x.blocked.length?'조건 충족':'조건 확인 필요')+'</p>'+
      '<p>'+ingredients.map(p=>esc(nameOf(p))+' Lv. '+(plan.materialLevels[p.id]??p.baseLevel)).join(' + ')+'</p>'+
      '<p class="hint">'+x.matched+' / '+(r.build.skills.length+(r.build.trait?1:0))+' 충족 · 계승 '+x.slots+'칸</p>'+
      '<div class="goal-match-list">'+x.skills.map(s=>'<span class="match-'+s.status+'">'+esc(skillName(s.id))+' · '+esc(skillLabel(s))+'</span>').join('')+
      (r.build.trait?'<span>'+esc(traitName(r.build.trait))+' · '+esc(x.trait==='native'?'기본 특성':x.trait==='inherit'?'계승 후보':'충족 불가')+'</span>':'')+'</div></article>'
  }).join('')+'</div></section>':''
  return '<section class="library"><div class="library-title"><span class="kicker">SAVED RECIPES</span><h1>저장한 레시피</h1><p>최대 3개를 선택해 계승 조건을 비교할 수 있습니다.</p></div>'+
    '<div class="recipe-tabs"><button data-goals-view="personas">목표 페르소나</button><button data-goals-view="recipes" aria-selected="true">저장한 레시피 · '+list.length+'</button></div>'+
    '<div class="library-filters"><select id="saved-target-filter" aria-label="결과 페르소나 필터"><option value="">모든 결과</option>'+targets.map(p=>'<option value="'+esc(p.id)+'" '+(targetFilter===p.id?'selected':'')+'>'+esc(nameOf(p))+'</option>').join('')+'</select>'+
    '<button class="more" data-clear-compare>비교 선택 해제</button></div>'+compareHtml+
    '<div class="goal-recommend-list">'+(cards||'<div class="empty">저장한 레시피가 없습니다. 목표 설정의 1단계 추천에서 저장할 수 있습니다.</div>')+'</div></section>'
}
