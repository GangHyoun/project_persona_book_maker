import personaData from './data/p5r/personas.json'
import nameData from './data/p5r/names.ko.candidates.json'
import skillData from './data/p5r/skills.json'
import externalSkills from './data/p5r/external-skills.json'
import traitData from './data/p5r/traits.json'
import ruleData from './data/p5r/fusion-rules.json'
import koreanLabels from './data/p5r/labels.ko.json'

export type Persona = {
  id: string; nameEn: string; arcanaId: string; baseLevel: number
  stats: Record<string, number>; affinities: Record<string, string>
  traitId: string | null; inheritanceType: string | null; inheritanceTraitIds?: string[]
  skills: { skillId: string; learnLevel: number | null; initial: boolean }[]
  dlcGroupId: string | null; specialFusion: boolean; treasureDemon: boolean
}
export const personas = personaData as Persona[]
export const byId = new Map(personas.map(p => [p.id, p]))
export const korean = new Map(nameData.personas.map(p => [p.id, p.nameKo]))
export const skillInfo = new Map([...skillData, ...externalSkills].map(p => [p.id, p as { id: string; nameEn: string; element: string; uniqueToName?: string | null; cardSourceName?: string }]))
export const skills = new Map([...skillInfo.values()].map(p => [p.id, p.nameEn]))
export const externalSkillSources = new Map(externalSkills.map(p => [p.id, p.cardSourceName]))
const externalLabels = new Map(externalSkills.flatMap(p => 'labelKo' in p && p.labelKo ? [[p.id,p.labelKo] as const] : []))
export const traits = new Map(traitData.map(p => [p.id, p.nameEn]))
const skillLabels: Record<string,string> = koreanLabels.skills
const traitLabels: Record<string,string> = koreanLabels.traits
export const skillName = (id: string) => skillLabels[id] || externalLabels.get(id) || skills.get(id) || id
export const traitName = (id: string) => traitLabels[id] || traits.get(id) || id
export const nameOf = (p: Persona) => korean.get(p.id) || p.nameEn
export const arcanaNames: Record<string, string> = {
  fool:'광대', magician:'마법사', priestess:'여법황', empress:'여황제', emperor:'황제',
  hierophant:'법황', lovers:'연인', chariot:'전차', justice:'정의', hermit:'은둔자',
  fortune:'운명', strength:'힘', hanged:'사형수', death:'사신', temperance:'절제',
  devil:'악마', tower:'탑', star:'별', moon:'달', sun:'태양', judgement:'심판',
  faith:'신념', councillor:'고문관', world:'세계'
}
export const arcanaName = (id: string) => arcanaNames[id] || id
export const groups = ruleData.dlcGroups
const specials = ruleData.specialFusions
const pairs = new Map(ruleData.arcanaPairs.map(r => [r.sources.slice().sort().join('|'), r.result]))
const treasures = ruleData.treasureDemons
const pairKey = (a: string, b: string) => [a,b].sort().join('|')
const sortLevel = (a: Persona, b: Persona) => a.baseLevel - b.baseLevel || a.id.localeCompare(b.id)
export function available(p: Persona, enabled: Set<string>) {
  return !p.dlcGroupId || enabled.has(p.dlcGroupId)
}
export function fuse(a: Persona, b: Persona, enabled: Set<string>, currentLevels: Record<string,number> = {}): Persona | undefined {
  if (a.id === b.id || !available(a, enabled) || !available(b, enabled)) return
  const special = specials.find(s => s.ingredientIds.length === 2 && pairKey(s.ingredientIds[0], s.ingredientIds[1]) === pairKey(a.id,b.id))
  if (special) {
    const result = byId.get(special.resultId)
    return result && available(result, enabled) ? result : undefined
  }
  if (a.treasureDemon !== b.treasureDemon) {
    const rare = a.treasureDemon ? a : b
    const normal = a.treasureDemon ? b : a
    const column = treasures.personaIds.indexOf(rare.id)
    const modifiers = (treasures.rankModifiers as Record<string, number[]>)[normal.arcanaId]
    if (column < 0 || !modifiers) return
    const list = personas.filter(p => p.arcanaId === normal.arcanaId && available(p, enabled)).sort(sortLevel)
    let step = modifiers[column]
    if (!step) return
    const level = Math.max(normal.baseLevel, Math.min(99, currentLevels[normal.id] ?? normal.baseLevel))
    const anchor = list.findLastIndex(p => p.baseLevel <= level)
    let index = anchor + step
    while (index >= 0 && index < list.length) {
      const p = list[index]
      if (!p.specialFusion && !p.treasureDemon) return p
      index += Math.sign(step)
    }
    return
  }
  const arcana = pairs.get(pairKey(a.arcanaId,b.arcanaId))
  if (!arcana) return
  const level = 1 + Math.floor((a.baseLevel + b.baseLevel) / 2)
  const list = personas.filter(p => p.arcanaId === arcana && available(p, enabled) && !p.specialFusion && !p.treasureDemon).sort(sortLevel)
  if (a.arcanaId === b.arcanaId)
    return list.reverse().find(p => p.baseLevel <= level && p.id !== a.id && p.id !== b.id)
  return list.find(p => p.baseLevel >= level)
}
export type Recipe = { ingredients: Persona[]; result: Persona }
export function recipesFor(target: Persona, enabled: Set<string>): Recipe[] {
  if (!available(target, enabled) || target.treasureDemon) return []
  const special = specials.find(s => s.resultId === target.id)
  if (special) {
    const ingredients = special.ingredientIds.map(id => byId.get(id)).filter((p): p is Persona => !!p && available(p,enabled))
    return ingredients.length === special.ingredientIds.length ? [{ ingredients, result:target }] : []
  }
  const result: Recipe[] = []
  const list = personas.filter(p => available(p,enabled) && p.id !== target.id)
  for (let i = 0; i < list.length; i++) for (let j = i + 1; j < list.length; j++) {
    if (fuse(list[i],list[j],enabled)?.id === target.id) result.push({ingredients:[list[i],list[j]],result:target})
  }
  const rareCount = (r: Recipe) => r.ingredients.filter(p => p.treasureDemon).length
  return result.sort((a,b) => rareCount(a) - rareCount(b) || cost(a) - cost(b))
}
export const cost = (r: Recipe) => r.ingredients.reduce((n,p) => n + p.baseLevel, 0)
