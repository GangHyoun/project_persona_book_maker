import { byId, skillInfo, traits } from './engine'

export type InventoryEntry = {
  id: string
  personaId: string
  level: number
  skills: string[]
  trait: string
  status: 'owned'|'registered'
}
export const inventoryFormat='arcana-lab-inventory-v1'
export function normalizeInventory(value: unknown): InventoryEntry[] {
  if(!Array.isArray(value)) return []
  const entries:InventoryEntry[]=[]
  for(const raw of value) {
    if(!raw || typeof raw!=='object') continue
    const e=raw as Partial<InventoryEntry>, p=byId.get(e.personaId||'')
    if(!p || typeof e.id!=='string' || !e.id || entries.some(x=>x.id===e.id) ||
      !Array.isArray(e.skills) || (e.status!=='owned' && e.status!=='registered')) continue
    entries.push({id:e.id,personaId:p.id,level:typeof e.level==='number' && Number.isFinite(e.level)?Math.max(p.baseLevel,Math.min(99,Math.floor(e.level))):p.baseLevel,
      skills:[...new Set(e.skills.filter(s=>typeof s==='string' && skillInfo.has(s)))].slice(0,8),
      trait:typeof e.trait==='string' && traits.has(e.trait)?e.trait:'',status:e.status})
  }
  return entries
}
export function newInventoryId() {
  return globalThis.crypto?.randomUUID?.() || Date.now().toString(36)+'-'+Math.random().toString(36).slice(2)
}
export function readInventoryBackup(value: unknown): InventoryEntry[] | undefined {
  if(!value || typeof value!=='object') return
  const v=value as {format?:unknown; entries?:unknown}
  if(v.format!==inventoryFormat || !Array.isArray(v.entries)) return
  const entries=normalizeInventory(v.entries)
  if(entries.length!==v.entries.length) return
  return entries
}
