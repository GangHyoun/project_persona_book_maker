import { available, byId, nameOf, personas } from './engine'
import type { Persona, Recipe } from './engine'
import { canInheritSkill, normalizePlan, recommend, scoreRecipe, skillsAtLevel, uniqueTraitIds } from './goal_recommend'
import type { GoalBuild, Recommendation } from './goal_recommend'
import type { InventoryEntry } from './inventory'

export type FusionStep = { targetId: string; ingredientIds: string[]; build: GoalBuild; level: number; treasureLevel?: Recommendation['treasureLevel'] }
export type MultiRecommendation = { final: Recommendation; step: FusionStep; matched: number }

// Represent the skills carried by the intermediate when evaluating the final fusion.
export function intermediatePersona(p: Persona, step: FusionStep): Persona {
  const native=skillsAtLevel(p,step.level)
  const extra=step.build.skills.filter(id=>!native.some(s=>s.skillId===id))
    .map(skillId=>({skillId,initial:true,learnLevel:null}))
  const wanted=new Set(step.build.skills)
  const skills=[...native.filter(s=>wanted.has(s.skillId)),...extra,...native.filter(s=>!wanted.has(s.skillId))].slice(0,8)
  return {...p,skills,traitId:step.build.trait||p.traitId}
}

export function recommendMulti(target: Persona, build: GoalBuild, enabled: Set<string>, inventory: InventoryEntry[]=[]): MultiRecommendation[] {
  if(!build.skills.length && !build.trait) return []
  const plan=normalizePlan(build.plan)
  const direct=recommend(target,build,enabled,false,inventory)
  // Limit the search to promising intermediates. Each path has one additional fusion.
  const neededSkills=build.skills.filter(id=>!target.skills.some(s=>s.skillId===id) && canInheritSkill(target,id))
  const neededTrait=build.trait!==target.traitId?build.trait:''
  const finalMaterials=new Set(direct.filter(r=>!r.treasureLevel).flatMap(r=>r.recipe.ingredients.map(p=>p.id)))
  const candidates=personas.filter(p=>p.id!==target.id && finalMaterials.has(p.id) && !p.treasureDemon && available(p,enabled))
    .map(p=>({p, potential:neededSkills.filter(id=>canInheritSkill(p,id) || p.skills.some(s=>s.skillId===id)).length+
      neededSkills.filter(id=>p.skills.some(s=>s.skillId===id)).length+
      (neededTrait && (!uniqueTraitIds.has(neededTrait) || p.traitId===neededTrait)?1:0)}))
    .filter(x=>x.potential>0)
    .sort((a,b)=>b.potential-a.potential || a.p.baseLevel-b.p.baseLevel || a.p.id.localeCompare(b.p.id))
    .slice(0,32)
  const paths:MultiRecommendation[]=[]
  for(const {p} of candidates) {
    const finals=direct.filter(r=>!r.treasureLevel && r.recipe.ingredients.some(i=>i.id===p.id)).slice(0,20)
    if(!finals.length) continue
    const upstream=recommend(p,{skills:neededSkills,trait:neededTrait,plan},enabled,false,inventory)
      .filter(r=>!r.recipe.ingredients.some(i=>i.id===target.id) && !r.treasureLevel).slice(0,8)
    // Skills already supplied by the other final materials need not be carried.
    for(const final of finals) {
      const others=final.recipe.ingredients.filter(i=>i.id!==p.id)
      const finalMaterials=final.materialPlan||plan
      const wanted=neededSkills.filter(id=>!others.some(i=>finalMaterials.inventoryMaterials?.[i.id]?
        finalMaterials.inventoryMaterials[i.id].skills.includes(id):
        skillsAtLevel(i,finalMaterials.materialLevels[i.id]??i.baseLevel).some(s=>s.skillId===id)))
      const trait=neededTrait && !others.some(i=>finalMaterials.inventoryMaterials?.[i.id]?
        finalMaterials.inventoryMaterials[i.id].trait===neededTrait:i.traitId===neededTrait || i.inheritanceTraitIds?.includes(neededTrait))?neededTrait:''
      if(!wanted.length && !trait) continue
      for(const up of upstream) {
        const carried=up.skills.filter(s=>wanted.includes(s.id) && (s.status==='native'||s.status==='inherit')).map(s=>s.id)
        const carriedTrait=trait && (up.trait==='native'||up.trait==='inherit')?trait:''
        if(!carried.length && !carriedTrait) continue
        const level=Math.max(p.baseLevel,plan.materialLevels[p.id]??p.baseLevel,
          ...up.skills.filter(s=>s.status==='native').map(s=>s.learnLevel??p.baseLevel))
        const step: FusionStep={targetId:p.id,ingredientIds:up.recipe.ingredients.map(i=>i.id),
          build:{skills:carried,trait:carriedTrait,plan:up.materialPlan||plan},level,treasureLevel:up.treasureLevel}
        const virtual=intermediatePersona(p,step)
        const recipe:Recipe={result:target,ingredients:final.recipe.ingredients.map(i=>i.id===p.id?virtual:i)}
        const finalPlan=normalizePlan(finalMaterials); finalPlan.materialLevels[p.id]=level
        delete finalPlan.inventoryMaterials[p.id]; delete finalPlan.cardSkills[p.id]
        const scored=scoreRecipe(target,{...build,plan:finalPlan},recipe)
        scored.materialPlan=finalPlan
        scored.ownedCount=Object.values(finalPlan.inventoryMaterials).filter(e=>e.status==='owned').length
        scored.registeredCount=Object.values(finalPlan.inventoryMaterials).filter(e=>e.status==='registered').length
        scored.blocked.push(...up.blocked)
        if(scored.matched>final.matched) paths.push({final:scored,step,matched:scored.matched})
      }
    }
  }
  const seen=new Set<string>()
  return paths.sort((a,b)=>Number(!!a.final.blocked.length)-Number(!!b.final.blocked.length) ||
    b.matched-a.matched || (b.final.ownedCount||0)-(a.final.ownedCount||0) ||
    (b.final.registeredCount||0)-(a.final.registeredCount||0) || a.step.level-b.step.level || nameOf(byId.get(a.step.targetId)!).localeCompare(nameOf(byId.get(b.step.targetId)!), 'ko'))
    .filter(r=>{
      const key=JSON.stringify([r.final.recipe.ingredients.map(p=>p.id).sort(),r.step.ingredientIds.slice().sort(),r.step.build.skills.slice().sort(),r.step.build.trait])
      if(seen.has(key)) return false
      seen.add(key); return true
    }).slice(0,50)
}
