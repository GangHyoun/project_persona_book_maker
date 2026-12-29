import rules from './data/p5r/fusion-rules.json'
import traitData from './data/p5r/traits.json'
import { skillInfo, recipesFor, cost, personas, available, fuse, nameOf, externalSkillSources } from './engine'
import type { Persona, Recipe } from './engine'
import { normalizeInventory } from './inventory'
import type { InventoryEntry } from './inventory'
import { skillCardIds } from './skill_cards'

export type PlanOptions = { playerLevel: number | null; specialTreatment: boolean; lockedIds: string[]; materialLevels: Record<string,number>; cardSkills: Record<string,string[]>; inventoryMaterials: Record<string,InventoryEntry> }
export const cardTeachSkills = skillCardIds
export type GoalBuild = { skills: string[]; trait: string; plan?: PlanOptions }
export type SkillMatch = { id: string; status: 'native' | 'inherit' | 'missing' | 'capacity'; sources: Persona[]; learnLevel?: number | null; reason?: string }
export type TreasureLevel = { personaId: string; min: number; max: number; chosen: number }
export type Recommendation = { recipe: Recipe; skills: SkillMatch[]; trait: 'native' | 'inherit' | 'missing' | 'none'; traitSources: Persona[]; matched: number; slots: number; parentSkillCount: number; blocked: string[]; treasureLevel?: TreasureLevel; materialPlan?: PlanOptions; ownedCount?: number; registeredCount?: number }

export const defaultPlan = (): PlanOptions => ({playerLevel:null,specialTreatment:false,lockedIds:[],materialLevels:{},cardSkills:{},inventoryMaterials:{}})
export function normalizePlan(value: unknown): PlanOptions {
  const p=defaultPlan()
  if(!value || typeof value!=='object') return p
  const v=value as Partial<PlanOptions>
  if(typeof v.playerLevel==='number' && Number.isFinite(v.playerLevel)) p.playerLevel=Math.max(1,Math.min(99,Math.floor(v.playerLevel)))
  p.specialTreatment=v.specialTreatment===true
  if(Array.isArray(v.lockedIds)) p.lockedIds=[...new Set(v.lockedIds.filter(id=>typeof id==='string' && personas.some(x=>x.id===id)))]
  if(v.materialLevels && typeof v.materialLevels==='object') {
    for(const [id,level] of Object.entries(v.materialLevels)) {
      const persona=personas.find(x=>x.id===id)
      if(persona && typeof level==='number' && Number.isFinite(level))
        p.materialLevels[id]=Math.max(persona.baseLevel,Math.min(99,Math.floor(level)))
    }
  }
  if(v.cardSkills && typeof v.cardSkills==='object') {
    for(const [id,skills] of Object.entries(v.cardSkills)) {
      if(personas.some(p=>p.id===id) && Array.isArray(skills))
        p.cardSkills[id]=[...new Set(skills.filter(s=>cardTeachSkills.has(s)))].slice(0,8)
    }
  }
  if(v.inventoryMaterials && typeof v.inventoryMaterials==='object') {
    for(const [id,raw] of Object.entries(v.inventoryMaterials)) {
      const entry=normalizeInventory([raw])[0]
      if(entry?.personaId===id) p.inventoryMaterials[id]=entry
    }
  }
  return p
}
const columns = ['physical','gun','fire','ice','electric','wind','psy','nuclear','bless','curse','healing','ailment']
const rows: Record<string,string> = {physical:'Physical',fire:'Fire',ice:'Ice',electric:'Electric',wind:'Wind',psy:'Psy',nuclear:'Nuclear',bless:'Bless',curse:'Curse',healing:'Healing',ailment:'Ailment',almighty:'Almighty'}
const matrix: Record<string,string[]> = rules.inheritanceMatrix
export const uniqueTraitIds = new Set(traitData.filter(t=>t.uniqueToName).map(t=>t.id))
export function canInheritSkill(target: Persona, id: string): boolean {
  const info=skillInfo.get(id) as {element?:string; uniqueToName?:string|null} | undefined
  if(!info || info.uniqueToName) return false
  const element=info.element || ''
  if(element==='passive' || element==='support' || element==='almighty') return true
  const col=columns.indexOf(element==='phys' ? 'physical' : element)
  const row=rows[target.inheritanceType || '']
  return col>=0 && !!row && matrix[row]?.[col]==='✓'
}
export function inheritanceSlots(total: number): number {
  return total>=42?8:total>=32?6:total>=24?5:total>=13?4:total>=9?3:total>=6?2:1
}
export function skillsAtLevel(p: Persona, level: number) {
  return p.skills.filter(s=>s.initial || (s.learnLevel!==null && s.learnLevel<=level))
}
function levelOf(p: Persona, plan: PlanOptions) {
  return Math.max(p.baseLevel, Math.min(99, Math.floor(plan.materialLevels[p.id] ?? p.baseLevel)))
}
export function scoreRecipe(target: Persona, build: GoalBuild, recipe: Recipe, treasureLevel?: TreasureLevel): Recommendation {
  const plan=build.plan || defaultPlan()
  const levels=new Map(recipe.ingredients.map(p=>[p.id,treasureLevel?.personaId===p.id?treasureLevel.chosen:levelOf(p,plan)]))
  const held=(p: Persona)=>{
    const entry=plan.inventoryMaterials?.[p.id]
    if(entry) return [...new Set([...(plan.cardSkills?.[p.id]||[]),...entry.skills])].slice(0,8)
      .map(skillId=>({skillId,initial:true,learnLevel:null}))
    const native=skillsAtLevel(p,levels.get(p.id) ?? p.baseLevel)
    const cards=(plan.cardSkills?.[p.id]||[]).filter(id=>!native.some(s=>s.skillId===id))
      .map(skillId=>({skillId,initial:true,learnLevel:null}))
    return cards.length?[...cards,...native].slice(0,8):native
  }
  const parentSkillCount=recipe.ingredients.reduce((n,p)=>n+held(p).length,0)
  const slots=inheritanceSlots(parentSkillCount)
  let used=0
  const matches: SkillMatch[]=build.skills.map(id=>{
    const native=target.skills.find(s=>s.skillId===id)
    if(native) return {id,status:'native',sources:[],learnLevel:native.initial?null:native.learnLevel}
    const sources=canInheritSkill(target,id) ? recipe.ingredients.filter(p=>held(p).some(s=>s.skillId===id)) : []
    if(!sources.length) {
      const info=skillInfo.get(id)
      const later=recipe.ingredients.some(p=>p.skills.some(s=>s.skillId===id))
      const reason=externalSkillSources.get(id)==='Network Fusion'?'네트워크 합체로 별도 획득':info?.uniqueToName?'고유 스킬':!canInheritSkill(target,id)?'계승 타입 제한':later?'재료 레벨 부족':cardTeachSkills.has(id)?'스킬 카드로 부여 가능':'재료에 없음'
      return {id,status:'missing',sources,reason}
    }
    used++
    return {id,status:used<=slots?'inherit':'capacity',sources}
  })
  const traitSources=build.trait && !uniqueTraitIds.has(build.trait)
    ? recipe.ingredients.filter(p=>plan.inventoryMaterials?.[p.id]?plan.inventoryMaterials[p.id].trait===build.trait:
      p.traitId===build.trait || p.inheritanceTraitIds?.includes(build.trait)) : []
  const trait: Recommendation['trait']=!build.trait?'none':target.traitId===build.trait?'native':traitSources.length?'inherit':'missing'
  const blocked:string[]=[]
  if(plan.lockedIds.includes(target.id)) blocked.push('결과 미해금')
  for(const p of recipe.ingredients) if(plan.lockedIds.includes(p.id)) blocked.push(nameOf(p)+' 미해금')
  if(plan.playerLevel!==null && !plan.specialTreatment && target.baseLevel>plan.playerLevel) blocked.push('주인공 레벨 부족')
  return {recipe,skills:matches,trait,traitSources,slots,parentSkillCount,blocked,treasureLevel,
    matched:matches.filter(s=>s.status==='native'||s.status==='inherit').length + (trait==='native'||trait==='inherit'?1:0)}
}
type PlannedRecipe = { recipe: Recipe; treasureLevel?: TreasureLevel }
const cache = new Map<string,Recipe[]>()
function plannedRecipes(target: Persona, enabled: Set<string>, plan: PlanOptions, includeTreasure: boolean): PlannedRecipe[] {
  const key=target.id+'|'+[...enabled].sort().join(',')
  let base=cache.get(key)
  if(!base) { base=recipesFor(target,enabled); cache.set(key,base) }
  const result:PlannedRecipe[]=base.filter(r=>!r.ingredients.some(p=>p.treasureDemon)).map(recipe=>({recipe}))
  if(!includeTreasure || target.treasureDemon || target.specialFusion || !available(target,enabled)) return result
  const treasures=personas.filter(p=>p.treasureDemon && available(p,enabled))
  const normals=personas.filter(p=>!p.treasureDemon && p.arcanaId===target.arcanaId && p.id!==target.id && available(p,enabled))
  for(const normal of normals) {
    const explicit=plan.materialLevels[normal.id]
    const min=levelOf(normal,plan)
    const thresholds=[...new Set([normal.baseLevel,...personas
      .filter(p=>p.arcanaId===normal.arcanaId && available(p,enabled) && p.baseLevel>normal.baseLevel)
      .map(p=>p.baseLevel)])].sort((a,b)=>a-b)
    for(const treasure of treasures) {
      for(let i=0;i<thresholds.length;i++) {
        const level=thresholds[i]
        const max=(thresholds[i+1]??100)-1
        if(explicit!==undefined && (min<level || min>max)) continue
        if(fuse(normal,treasure,enabled,{[normal.id]:level})?.id!==target.id) continue
        result.push({recipe:{ingredients:[normal,treasure],result:target},
          treasureLevel:{personaId:normal.id,min:level,max,chosen:explicit!==undefined?min:level}})
      }
    }
  }
  return result
}
export function recommend(target: Persona, build: GoalBuild, enabled: Set<string>, includeTreasure=true, inventory: InventoryEntry[]=[]): Recommendation[] {
  const plan=build.plan || defaultPlan()
  const copiesByPersona=new Map<string,InventoryEntry[]>()
  for(const entry of inventory) {
    const copies=copiesByPersona.get(entry.personaId)||[]
    copies.push(entry); copiesByPersona.set(entry.personaId,copies)
  }
  return plannedRecipes(target,enabled,plan,includeTreasure).map(({recipe,treasureLevel})=>{
    let best=scoreRecipe(target,build,recipe,treasureLevel)
    if(treasureLevel && plan.materialLevels[treasureLevel.personaId]===undefined) {
      const normal=recipe.ingredients.find(p=>p.id===treasureLevel.personaId)!
      const levels=[...new Set(normal.skills.flatMap(s=>s.learnLevel!==null && s.learnLevel>treasureLevel.min && s.learnLevel<=treasureLevel.max ? [s.learnLevel] : []))].sort((a,b)=>a-b)
      for(const level of levels) {
        const candidate=scoreRecipe(target,build,recipe,{...treasureLevel,chosen:level})
        if(candidate.matched>best.matched) best=candidate
      }
    }
    if(!inventory.length) return best
    // Evaluate each saved copy independently, keeping the best combination for this recipe.
    const choices=recipe.ingredients.map(p=>{
      const copies=[...(copiesByPersona.get(p.id)||[])].sort((a,b)=>{
        const relevance=(e:InventoryEntry)=>e.skills.filter(s=>build.skills.includes(s)).length+Number(!!build.trait && e.trait===build.trait)
        return relevance(b)-relevance(a) || Number(b.status==='owned')-Number(a.status==='owned')
      })
      return copies.length?copies:[undefined]
    })
    let bestValue=choices.some(c=>c[0]!==undefined)?-Infinity:best.matched*1000-Number(!!best.blocked.length)*10000
    let bestOwned=0, bestRegistered=0
    const visit=(index:number, selected:InventoryEntry[])=>{
      if(index<choices.length) {
        for(const choice of choices[index]) {
          if(choice && treasureLevel?.personaId===choice.personaId && (choice.level<treasureLevel.min || choice.level>treasureLevel.max)) continue
          visit(index+1,choice?[...selected,choice]:selected)
        }
        return
      }
      if(!selected.length) return
      const variant=normalizePlan(plan)
      for(const entry of selected) {
        variant.inventoryMaterials[entry.personaId]=entry
        variant.materialLevels[entry.personaId]=entry.level
      }
      const variantTreasure=treasureLevel?{...treasureLevel,chosen:selected.find(e=>e.personaId===treasureLevel.personaId)?.level??treasureLevel.chosen}:undefined
      const scored=scoreRecipe(target,{...build,plan:variant},recipe,variantTreasure)
      const owned=selected.filter(e=>e.status==='owned').length, registered=selected.length-owned
      const value=scored.matched*1000-Number(!!scored.blocked.length)*10000+owned*10+registered
      if(value>bestValue) { bestValue=value; bestOwned=owned; bestRegistered=registered; best={...scored,materialPlan:variant,ownedCount:owned,registeredCount:registered} }
    }
    visit(0,[])
    return {...best,ownedCount:bestOwned,registeredCount:bestRegistered}
  }).sort((a,b)=>
    Number(!!a.blocked.length)-Number(!!b.blocked.length) || b.matched-a.matched ||
    (b.ownedCount||0)-(a.ownedCount||0) || (b.registeredCount||0)-(a.registeredCount||0) ||
    cost(a.recipe)-cost(b.recipe) || a.recipe.ingredients.map(p=>p.id).join().localeCompare(b.recipe.ingredients.map(p=>p.id).join()))
}
