import { personaPortrait } from './persona_art'
import { byId, arcanaName, skillInfo, traits, nameOf, skillName, traitName, available, fuse, recipesFor } from './engine'
import { abilityButton } from './ability_info'
import { normalizePlan, scoreRecipe } from './goal_recommend'
import type { GoalBuild, Recommendation, TreasureLevel } from './goal_recommend'
import type { Persona } from './engine'
import { intermediatePersona } from './multistep'
import type { FusionStep } from './multistep'
import { newInventoryId } from './inventory'
import type { InventoryEntry } from './inventory'
import { checklistHtml } from './fusion_checklist'

export type SavedRecipe = { id: string; targetId: string; ingredientIds: string[]; build: GoalBuild; treasureLevel?: TreasureLevel; savedAt: number; preparedIds?: string[]; checklistDone?: string[]; primary?: boolean; step?: FusionStep }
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
    let step:FusionStep|undefined
    const s=r.step
    if(s && r.ingredientIds.includes(s.targetId) && byId.has(s.targetId) && Array.isArray(s.ingredientIds) &&
      s.ingredientIds.length>=2 && s.ingredientIds.every(id=>byId.has(id)) && s.build && Array.isArray(s.build.skills) &&
      Number.isFinite(s.level) && s.level>=byId.get(s.targetId)!.baseLevel && s.level<=99) {
      step={targetId:s.targetId,ingredientIds:[...new Set(s.ingredientIds)],level:s.level,
        build:{skills:[...new Set(s.build.skills.filter(id=>skillInfo.has(id)))].slice(0,8),
          trait:traits.has(s.build.trait)?s.build.trait:'',plan:normalizePlan(s.build.plan)}}
    }
    if(s && !step) continue
    result.push({id:r.id,targetId:r.targetId,ingredientIds:[...new Set(r.ingredientIds)],build,treasureLevel,step,
      checklistDone:Array.isArray(r.checklistDone)?[...new Set(r.checklistDone.filter(key=>typeof key==='string'))]:undefined,
      preparedIds:Array.isArray(r.preparedIds)?[...new Set(r.preparedIds.filter(id=>r.ingredientIds!.includes(id)||step?.ingredientIds.includes(id)))]:[],primary:r.primary===true,
      savedAt:typeof r.savedAt==='number' && Number.isFinite(r.savedAt)?r.savedAt:0})
  }
  return result
}
function signature(r: SavedRecipe) {
  const plan=normalizePlan(r.build.plan)
  return JSON.stringify([r.targetId,[...r.ingredientIds].sort(),r.ingredientIds.slice().sort().map(id=>[id,plan.materialLevels[id]??byId.get(id)?.baseLevel]),
    r.ingredientIds.slice().sort().map(id=>[id,[...(plan.cardSkills[id]||[])].sort(),plan.inventoryMaterials[id]||null]),
    [...r.build.skills].sort(),r.build.trait,r.step?[r.step.targetId,[...r.step.ingredientIds].sort(),r.step.level,[...r.step.build.skills].sort(),r.step.build.trait]:null])
}
export function makeSavedRecipe(targetId: string, rec: Recommendation, build: GoalBuild, step?: FusionStep): SavedRecipe {
  const plan=normalizePlan(rec.materialPlan??build.plan)
  const levels:Record<string,number>={}
  for(const p of rec.recipe.ingredients) levels[p.id]=step?.targetId===p.id?step.level:rec.treasureLevel?.personaId===p.id?rec.treasureLevel.chosen:(plan.materialLevels[p.id]??p.baseLevel)
  plan.materialLevels=levels
  plan.cardSkills=Object.fromEntries(Object.entries(plan.cardSkills).filter(([id])=>rec.recipe.ingredients.some(p=>p.id===id)))
  plan.inventoryMaterials=Object.fromEntries(Object.entries(plan.inventoryMaterials).filter(([id])=>rec.recipe.ingredients.some(p=>p.id===id)))
  plan.lockedIds=plan.lockedIds.filter(id=>id===targetId || rec.recipe.ingredients.some(p=>p.id===id))
  return {id:globalThis.crypto?.randomUUID?.() || Date.now().toString(36)+'-'+Math.random().toString(36).slice(2),
    targetId,ingredientIds:rec.recipe.ingredients.map(p=>p.id),build:{skills:[...build.skills],trait:build.trait,plan},
    treasureLevel:rec.treasureLevel?{...rec.treasureLevel}:undefined,step,savedAt:Date.now()}
}
export function isDuplicateRecipe(list: SavedRecipe[], candidate: SavedRecipe) {
  const key=signature(candidate)
  return list.some(r=>signature(r)===key)
}
export function evaluateSaved(r: SavedRecipe, enabled: Set<string>) {
  const target=byId.get(r.targetId)!
  const ingredients=r.ingredientIds.map(id=>{
    const p=byId.get(id)!
    return r.step?.targetId===id?intermediatePersona(p,r.step):p
  }).filter(Boolean)
  const plan=normalizePlan(r.build.plan)
  const recommendation=scoreRecipe(target,r.build,{result:target,ingredients},r.treasureLevel)
  let valid=available(target,enabled) && ingredients.every(p=>available(p,enabled))
  if(valid && ingredients.length===2) valid=fuse(ingredients[0],ingredients[1],enabled,plan.materialLevels)?.id===target.id
  else if(valid) valid=recipesFor(target,enabled).some(x=>x.ingredients.map(p=>p.id).sort().join('|')===r.ingredientIds.slice().sort().join('|'))
  if(r.step) {
    const mid=byId.get(r.step.targetId)!
    const parts=r.step.ingredientIds.map(id=>byId.get(id)!)
    valid=valid && available(mid,enabled) && parts.every(p=>available(p,enabled)) &&
      (parts.length===2?fuse(parts[0],parts[1],enabled,r.step.build.plan?.materialLevels)?.id===mid.id:
        recipesFor(mid,enabled).some(x=>x.ingredients.map(p=>p.id).sort().join('|')===[...r.step!.ingredientIds].sort().join('|')))
    const up=scoreRecipe(mid,r.step.build,{result:mid,ingredients:parts})
    valid=valid && up.matched===r.step.build.skills.length+(r.step.build.trait?1:0) && !up.blocked.length
  }
  return {target,ingredients,recommendation,valid,plan}
}
export function inventoryFromRecipe(r: SavedRecipe, enabled: Set<string>): {entry:InventoryEntry; omitted:string[]} | undefined {
  const {target,recommendation:x,valid}=evaluateSaved(r,enabled)
  if(!valid || x.blocked.length) return
  const inherited=x.skills.filter(s=>s.status==='inherit').map(s=>s.id)
  const initial=target.skills.filter(s=>s.initial && r.build.skills.includes(s.skillId)).map(s=>s.skillId)
  const skills=[...new Set([...inherited,...initial])].slice(0,8)
  const omitted=x.skills.filter(s=>s.status==='missing' || s.status==='capacity' ||
    (s.status==='native' && !!s.learnLevel) || !skills.includes(s.id)).map(s=>skillName(s.id))
  if(r.build.trait && x.trait==='missing') omitted.push(traitName(r.build.trait)+' (특성)')
  const trait=x.trait==='native'||x.trait==='inherit'?r.build.trait:x.trait==='missing'?'':target.traitId||''
  return {entry:{id:newInventoryId(),personaId:target.id,level:target.baseLevel,skills,trait,status:'owned'},omitted}
}
function skillLabel(s: Recommendation['skills'][number]) {
  return s.status==='native'?(s.learnLevel?'직접 습득 Lv. '+s.learnLevel:'초기 습득'):
    s.status==='inherit'?'계승 · '+s.sources.map(nameOf).join(', '):s.status==='capacity'?'슬롯 부족':s.reason||'충족 불가'
}
export function primaryRecipe(list: SavedRecipe[], targetId: string) {
  return list.filter(r=>r.targetId===targetId).sort((a,b)=>Number(!!b.primary)-Number(!!a.primary) || b.savedAt-a.savedAt)[0]
}
export function goalProgressHtml(target: Persona, build: GoalBuild | undefined, list: SavedRecipe[], enabled: Set<string>) {
  if(!build) return '<div class="goal-progress"><p class="hint">목표 스킬·특성을 설정해 주세요.</p></div>'
  const total=build.skills.length+(build.trait?1:0)
  const saved=primaryRecipe(list,target.id)
  if(!saved) return '<div class="goal-progress"><p class="hint">목표 '+total+'개 · 저장 레시피 없음</p></div>'
  const {ingredients,valid,plan}=evaluateSaved(saved,enabled)
  const currentPlan=normalizePlan(build.plan)
  currentPlan.materialLevels=plan.materialLevels
  currentPlan.cardSkills=plan.cardSkills
  currentPlan.inventoryMaterials=plan.inventoryMaterials
  const result=scoreRecipe(target,{...build,plan:currentPlan},{result:target,ingredients},saved.treasureLevel)
  const missing=result.skills.filter(s=>s.status==='missing'||s.status==='capacity')
    .map(s=>({link:abilityButton('skill',s.id),reason:skillLabel(s)}))
  if(result.trait==='missing') missing.push({link:abilityButton('trait',build.trait),reason:'특성 계승 불가'})
  const ready=ingredients.filter(p=>saved.preparedIds?.includes(p.id)).length
  const meter=(label:string,value:number,max:number)=>`<div class="goal-meter">
    <span>${label} <b>${value} / ${max}</b></span>
    <progress aria-label="${label}" value="${value}" max="${max||1}"></progress>
  </div>`
  return `<div class="goal-progress">
    <div class="goal-progress-head">${meter('예상 목표 충족',result.matched,total)}${meter('재료 준비',ready,ingredients.length)}</div>
    ${!valid||result.blocked.length?`<p class="goal-blocked">합체 조건 확인 필요${result.blocked.length?' · '+esc(result.blocked.join(' · ')):''}</p>`:''}
    ${missing.length?`<details class="goal-missing"><summary>부족한 항목 ${missing.length}개</summary>
      <ul>${missing.map(item=>`<li>${item.link}<span>${esc(item.reason)}</span></li>`).join('')}</ul></details>`:
      `<p class="hint">${total?'설정한 목표 항목을 충족할 수 있습니다.':'설정한 목표 항목이 없습니다.'}</p>`}
  </div>`
}
function savedPersona(p: Persona, level: number, result=false) {
  return `<button type="button" class="saved-persona" data-detail="${esc(p.id)}">
    ${personaPortrait(p,result)}
    <span><strong>${esc(nameOf(p))}</strong><small>${esc(arcanaName(p.arcanaId))} · Lv. ${level}</small></span>
  </button>`
}

function savedMaterials(ingredients: Persona[], levels: Record<string,number>={}) {
  return `<div class="saved-materials">${ingredients.map(p=>savedPersona(p,levels[p.id]??p.baseLevel)).join('')}</div>`
}

function savedStage(title:string, parts:Persona[], levels:Record<string,number>|undefined, result:Persona, level:number) {
  return `<section class="saved-stage">
    <h4>${title}</h4>
    <div class="stage-flow">
      ${savedMaterials(parts,levels)}
      <span class="stage-arrow" aria-hidden="true">→</span>
      <div class="stage-result">${savedPersona(result,level,true)}</div>
    </div>
  </section>`
}

function savedSteps(r:SavedRecipe, target:Persona, ingredients:Persona[], levels:Record<string,number>) {
  const step=r.step
  if(!step) return '<h4>합체 재료</h4>'+savedMaterials(ingredients,levels)
  const mid=byId.get(step.targetId)!
  return savedStage('1단계 · 중간 합체',step.ingredientIds.map(id=>byId.get(id)!),step.build.plan?.materialLevels,mid,step.level)+
    `<p class="hint stage-transfer">${esc(nameOf(mid))} Lv. ${step.level}까지 육성 · 전달 스킬 ${esc(step.build.skills.map(skillName).join(', ')||'없음')}
      ${step.build.trait?' · 특성 '+esc(traitName(step.build.trait)):''}</p>`+
    savedStage('2단계 · 최종 합체',ingredients,levels,target,target.baseLevel)
}

export function savedRecipesPage(list: SavedRecipe[], enabled: Set<string>, selected: Set<string>, targetFilter: string) {
  const filtered=list.filter(r=>!targetFilter || r.targetId===targetFilter).sort((a,b)=>b.savedAt-a.savedAt)
  const comparison=list.filter(r=>selected.has(r.id)).slice(0,3)
  const targets=[...new Set(list.map(r=>r.targetId))].map(id=>byId.get(id)!).sort((a,b)=>nameOf(a).localeCompare(nameOf(b),'ko'))
  const cards=filtered.map(r=>{
    const {target,ingredients,recommendation:x,valid,plan}=evaluateSaved(r,enabled)
    return '<article class="recipe saved-recipe"><div class="recipe-top">'+
      (r.step?'<strong>'+esc(nameOf(target))+' 합체 레시피</strong>':savedPersona(target,target.baseLevel,true))+
      '<label class="saved-compare"><input type="checkbox" data-compare="'+esc(r.id)+'" '+(selected.has(r.id)?'checked':'')+' '+(!selected.has(r.id)&&selected.size>=3?'disabled':'')+'> 비교</label></div>'+
      (!valid?'<p class="goal-blocked">현재 DLC 설정 또는 합체 조건에서 사용할 수 없습니다.</p>':'')+
      (x.blocked.length?'<p class="goal-blocked">'+esc(x.blocked.join(' · '))+'</p>':'')+
      savedSteps(r,target,ingredients,plan.materialLevels)+
      Object.values(plan.inventoryMaterials).map(entry=>'<p class="hint">저장 당시 '+(entry.status==='owned'?'보유':'전서 등록')+' · '+
        esc(nameOf(byId.get(entry.personaId)!))+' · '+esc(entry.trait?traitName(entry.trait):'특성 없음')+' · '+esc(entry.skills.map(skillName).join(', '))+'</p>').join('')+
      Object.entries(plan.cardSkills).flatMap(([id,skills])=>skills.map(skill=>'<p class="hint">카드 부여 · '+esc(nameOf(byId.get(id)!))+' → '+esc(skillName(skill))+'</p>')).join('')+
      checklistHtml(r)+
      '<p class="hint">목표 '+x.matched+' / '+(r.build.skills.length+(r.build.trait?1:0))+' 충족 · 계승 '+x.slots+'칸</p>'+
      '<details><summary>계승 정보</summary><div class="goal-match-list">'+x.skills.map(s=>'<span class="match-'+s.status+'">'+abilityButton('skill',s.id)+' · '+esc(skillLabel(s))+'</span>').join('')+
      (r.build.trait?'<span>'+abilityButton('trait',r.build.trait)+' · '+esc(x.trait==='native'?'기본 특성':x.trait==='inherit'?'계승 후보':'충족 불가')+'</span>':'')+'</div></details>'+
      '<div class="saved-actions"><button class="more" data-recipe-inventory="'+esc(r.id)+'" '+(!valid||x.blocked.length?'disabled':'')+'>완성 페르소나 보유 등록</button><button class="more" data-primary-recipe="'+esc(r.id)+'" '+(primaryRecipe(list,r.targetId)?.id===r.id?'disabled':'')+'>'+(primaryRecipe(list,r.targetId)?.id===r.id?'대표 레시피':'대표로 지정')+'</button><button class="more" data-detail="'+esc(target.id)+'">결과 상세</button><button class="more" data-delete-recipe="'+esc(r.id)+'">저장 삭제</button></div></article>'
  }).join('')
  const compareHtml=comparison.length?'<section class="saved-comparison"><div class="compare-heading"><h2>레시피 비교 <span class="count">'+comparison.length+' / 3</span></h2><button type="button" data-clear-compare>비교 전체 해제</button></div><div class="compare-grid">'+comparison.map(r=>{
    const {target,ingredients,recommendation:x,valid,plan}=evaluateSaved(r,enabled)
    const header=`<div class="compare-head">${savedPersona(target,target.baseLevel,true)}
      <button type="button" data-remove-compare="${esc(r.id)}" aria-label="${esc(nameOf(target))} 레시피 비교 해제">비교 해제</button></div>`
    if(comparison.length===1) return '<article class="recipe">'+header+'</article>'
    return '<article class="recipe">'+header+'<p class="hint">'+(valid&&!x.blocked.length?'조건 충족':'조건 확인 필요')+'</p>'+
      savedMaterials(ingredients,plan.materialLevels)+
      '<p class="hint">'+x.matched+' / '+(r.build.skills.length+(r.build.trait?1:0))+' 충족 · 계승 '+x.slots+'칸</p>'+
      '<div class="goal-match-list">'+x.skills.map(s=>'<span class="match-'+s.status+'">'+abilityButton('skill',s.id)+' · '+esc(skillLabel(s))+'</span>').join('')+
      (r.build.trait?'<span>'+abilityButton('trait',r.build.trait)+' · '+esc(x.trait==='native'?'기본 특성':x.trait==='inherit'?'계승 후보':'충족 불가')+'</span>':'')+'</div></article>'
  }).join('')+'</div></section>':''
  return '<section class="library"><div class="library-title"><span class="kicker">SAVED RECIPES</span><h1>저장한 레시피</h1><p>최대 3개를 선택해 계승 조건을 비교할 수 있습니다.</p></div>'+
    '<div class="recipe-tabs"><button data-goals-view="personas">목표 페르소나</button><button data-goals-view="recipes" aria-selected="true">저장한 레시피 · '+list.length+'</button></div>'+
    '<div class="library-filters"><select id="saved-target-filter" aria-label="결과 페르소나 필터"><option value="">모든 결과</option>'+targets.map(p=>'<option value="'+esc(p.id)+'" '+(targetFilter===p.id?'selected':'')+'>'+esc(nameOf(p))+'</option>').join('')+'</select>'+
    '</div>'+compareHtml+
    '<div class="goal-recommend-list">'+(cards||'<div class="empty">저장한 레시피가 없습니다. 목표 설정의 1단계 추천에서 저장할 수 있습니다.</div>')+'</div></section>'
}
