import { byId, personas, skillInfo, traits, nameOf, skillName, traitName, arcanaName } from './engine'
import { newInventoryId, inventoryFormat, readInventoryBackup } from './inventory'
import type { InventoryEntry } from './inventory'
import { skillsAtLevel, uniqueTraitIds } from './goal_recommend'
import { skillCardLabel } from './skill_cards'
import { abilityButton } from './ability_info'
import { personaPortrait } from './persona_art'

const esc=(s:unknown)=>String(s??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]!))
const norm=(s:string)=>s.toLowerCase().replace(/[\s'’·-]/g,'')
export function inventoryCards(entries: InventoryEntry[], query='') {
  const q=norm(query)
  const list=entries.filter(e=>{
    const p=byId.get(e.personaId)!
    return [nameOf(p),p.nameEn,traitName(e.trait),traits.get(e.trait)||'',...e.skills.flatMap(id=>[skillName(id),skillInfo.get(id)?.nameEn||''])].some(s=>norm(s).includes(q))
  }).sort((a,b)=>Number(b.status==='owned')-Number(a.status==='owned') || nameOf(byId.get(a.personaId)!).localeCompare(nameOf(byId.get(b.personaId)!),'ko'))
  return list.map(e=>{
    const p=byId.get(e.personaId)!
    return `<article class="recipe"><div class="recipe-top">
      <button type="button" class="library-main" data-detail="${p.id}">
        ${personaPortrait(p,true)}
        <span><strong>${esc(nameOf(p))}</strong><small>${esc(arcanaName(p.arcanaId))} · Lv. ${e.level}</small></span>
      </button>
      <small>${e.status==='owned'?'보유 중':'전서 등록'}</small></div>`+
      '<p class="hint">특성 · '+esc(e.trait?traitName(e.trait):'미설정')+'</p><div class="goal-match-list">'+e.skills.map(id=>'<span>'+esc(skillName(id))+'</span>').join('')+'</div>'+
      '<div class="saved-actions"><button class="more" data-edit-inventory="'+esc(e.id)+'">수정</button><button class="more" data-delete-inventory="'+esc(e.id)+'">삭제</button></div></article>'
  }).join('') || '<div class="empty">표시할 보유 기록이 없습니다.</div>'
}
export function inventoryPage(entries: InventoryEntry[]) {
  return '<section class="library"><div class="library-title"><span class="kicker">PERSONAL INVENTORY</span><h1>보유 페르소나</h1>'+
    '<p>실제 스킬과 특성을 기록해 합체 추천에 활용합니다. 같은 페르소나도 여러 개 등록할 수 있습니다.</p></div>'+
    '<div class="saved-actions"><button class="primary" data-add-inventory>보유 등록</button><button class="more" data-export-inventory>백업 내보내기</button>'+
    '<label class="more inventory-import">백업 가져오기<input type="file" id="inventory-import" accept=".json,application/json" hidden></label></div>'+
    '<div class="library-filters"><div class="input-wrap"><input id="inventory-search" placeholder="이름·스킬·특성 검색" aria-label="보유 목록 검색"></div></div>'+
    '<div class="goal-recommend-list" id="inventory-cards">'+inventoryCards(entries)+'</div></section>'
}
export function openInventoryEditor(initial: InventoryEntry | undefined, personaId: string | undefined, save:(entry:InventoryEntry)=>void, recipeInfo?: {omitted:string[]}) {
  const first=byId.get(initial?.personaId||personaId||'arse_ne') || personas[0]
  const draft:InventoryEntry=initial?{...initial,skills:[...initial.skills]}:{
    id:newInventoryId(),personaId:first.id,level:first.baseLevel,skills:skillsAtLevel(first,first.baseLevel).map(s=>s.skillId).slice(0,8),
    trait:first.traitId||'',status:'owned'}
  const dialog=document.createElement('dialog'); dialog.className='goal-editor'; document.body.append(dialog)
  let query='', traitQuery='', personaQuery=''
  type Picker = 'persona'|'trait'
  let active=-1
  const options=(ids: Iterable<string>, label:(id:string)=>string, selected:string)=>[...ids].sort((a,b)=>label(a).localeCompare(label(b),'ko'))
    .map(id=>'<option value="'+esc(id)+'" '+(id===selected?'selected':'')+'>'+esc(label(id))+'</option>').join('')
  function skillOptions() {
    const q=norm(query)
    return options([...skillInfo.keys()].filter(id=>!draft.skills.includes(id) && (!q || [skillName(id),skillInfo.get(id)!.nameEn].some(s=>norm(s).includes(q)))),id=>skillName(id)+skillCardLabel(id),'')
  }
  function matches(kind: Picker) {
    const q=norm(kind==='persona'?personaQuery:traitQuery)
    if(kind==='trait') return [...traits.keys()].filter(id=>(id===byId.get(draft.personaId)!.traitId || !uniqueTraitIds.has(id)) &&
      (!q || [traitName(id),traits.get(id)||''].some(s=>norm(s).includes(q))))
      .sort((a,b)=>traitName(a).localeCompare(traitName(b),'ko'))
    return personas.map(p=>{
      const fields=[[nameOf(p),p.nameEn,arcanaName(p.arcanaId)],[...p.skills.flatMap(s=>[skillName(s.skillId),skillInfo.get(s.skillId)?.nameEn||''])],
        [p.traitId||'',...(p.inheritanceTraitIds||[])].flatMap(id=>[traitName(id),traits.get(id)||''])]
      const rank=q?fields.findIndex(terms=>terms.some(s=>norm(s).includes(q))):0
      return {p,rank}
    }).filter(x=>x.rank>=0).sort((a,b)=>a.rank-b.rank || nameOf(a.p).localeCompare(nameOf(b.p),'ko')).slice(0,60).map(x=>x.p.id)
  }
  function showOptions(kind: Picker) {
    const list=dialog.querySelector<HTMLElement>('#inv-'+kind+'-options')
    const input=dialog.querySelector<HTMLInputElement>('#inv-'+kind+'-query')
    if(!list || !input) return
    const ids=matches(kind)
    if(active>=ids.length) active=ids.length-1
    list.innerHTML=ids.map((id,i)=>{
      const p=kind==='persona'?byId.get(id):undefined
      return '<button type="button" role="option" id="inv-'+kind+'-option-'+i+'" data-inv-option="'+esc(id)+'" data-inv-kind="'+kind+
        '" aria-selected="'+(i===active)+'" class="'+(i===active?'highlight':'')+'">'+esc(p?nameOf(p):traitName(id))+
        ' <small>'+esc(p?p.nameEn+' · Lv. '+p.baseLevel:traits.get(id)||id)+'</small></button>'
    }).join('') || '<div class="no-options">검색 결과가 없습니다.</div>'
    list.hidden=false; input.setAttribute('aria-expanded','true')
    if(active>=0) {
      input.setAttribute('aria-activedescendant','inv-'+kind+'-option-'+active)
      const row=list.querySelector<HTMLElement>('.highlight')
      if(row) {
        if(row.offsetTop<list.scrollTop) list.scrollTop=row.offsetTop
        else if(row.offsetTop+row.offsetHeight>list.scrollTop+list.clientHeight) list.scrollTop=row.offsetTop+row.offsetHeight-list.clientHeight
      }
    } else input.removeAttribute('aria-activedescendant')
  }
  function hideOptions(kind: Picker) {
    const list=dialog.querySelector<HTMLElement>('#inv-'+kind+'-options')
    const input=dialog.querySelector<HTMLInputElement>('#inv-'+kind+'-query')
    if(list) list.hidden=true
    if(input) {
      input.value=kind==='persona'?nameOf(byId.get(draft.personaId)!):draft.trait?traitName(draft.trait):''
      input.setAttribute('aria-expanded','false'); input.removeAttribute('aria-activedescendant')
    }
    active=-1
  }
  function selectOption(kind: Picker, id: string) {
    if(kind==='persona') {
      const p=byId.get(id); if(!p) return
      if(p.id!==draft.personaId) {
        draft.personaId=p.id; draft.level=p.baseLevel
        draft.skills=skillsAtLevel(p,p.baseLevel).map(s=>s.skillId).slice(0,8); draft.trait=p.traitId||''
        query=''; traitQuery=''; personaQuery=''; active=-1; render(); return
      }
    } else if(traits.has(id)) {
      draft.trait=id
      const label=dialog.querySelector<HTMLElement>('#inv-current-trait')
      if(label) label.textContent='선택한 특성 · '+traitName(id)
      const info=dialog.querySelector<HTMLElement>('#inv-trait-info')
      if(info) info.innerHTML=abilityButton('trait',id,'설명')
    }
    hideOptions(kind)
  }
  function render() {
    dialog.innerHTML='<div class="goal-editor-head"><h2>보유 페르소나 '+(initial && !recipeInfo?'수정':'등록')+'</h2><button class="icon-button" data-inv-close aria-label="닫기">×</button></div>'+
      (recipeInfo?'<p class="hint">저장한 레시피의 초기 스킬과 계승 가능한 스킬·특성을 불러왔습니다. 실제 합체 결과를 확인해 주세요.</p>'+
        (recipeInfo.omitted.length?'<p class="goal-blocked">제외한 목표 항목 · '+esc(recipeInfo.omitted.join(', '))+'</p>':''):'')+
      '<label for="inv-persona-query">페르소나</label><div class="goal-trait-picker"><input id="inv-persona-query" role="combobox" autocomplete="off" aria-expanded="false" aria-controls="inv-persona-options" placeholder="페르소나 검색" value="'+esc(nameOf(byId.get(draft.personaId)!))+'">'+
      '<div class="options" id="inv-persona-options" role="listbox" hidden></div></div>'+
      '<label class="inventory-field">현재 레벨 <input id="inv-level" type="number" min="'+byId.get(draft.personaId)!.baseLevel+'" max="99" value="'+draft.level+'"></label>'+
      '<label class="inventory-field">상태 <select id="inv-status"><option value="owned" '+(draft.status==='owned'?'selected':'')+'>보유 중</option><option value="registered" '+(draft.status==='registered'?'selected':'')+'>전서 등록만 완료</option></select></label>'+
      '<h3>실제 특성</h3><div class="goal-trait-picker"><input id="inv-trait-query" role="combobox" autocomplete="off" aria-expanded="false" aria-controls="inv-trait-options" placeholder="특성 이름 검색" value="'+esc(draft.trait?traitName(draft.trait):'')+'">'+
      '<div class="options" id="inv-trait-options" role="listbox" hidden></div></div>'+
      '<p class="hint" id="inv-current-trait">선택한 특성 · '+esc(draft.trait?traitName(draft.trait):'없음')+'</p><button class="text-link" data-inv-clear-trait>특성 선택 해제</button>'+
      '<span id="inv-trait-info">'+abilityButton('trait',draft.trait,'설명')+'</span>'+
      '<h3>실제 스킬 · '+draft.skills.length+' / 8</h3><div class="goal-chips">'+draft.skills.map(id=>'<span class="ability-chip">'+abilityButton('skill',id)+'<button data-inv-remove="'+esc(id)+'" aria-label="'+esc(skillName(id))+' 제거">×</button></span>').join('')+'</div>'+
      '<div class="goal-add"><input id="inv-query" placeholder="스킬 이름 검색" value="'+esc(query)+'"><select id="inv-skill">'+skillOptions()+'</select><button class="more" data-inv-add '+(draft.skills.length>=8?'disabled':'')+'>추가</button></div>'+
      '<button class="more" data-inv-reset>현재 레벨의 기본 스킬·특성 불러오기</button><button class="primary" data-inv-save>기록 저장</button>'
  }
  dialog.addEventListener('input',e=>{
    const el=e.target as HTMLInputElement
    if(el.id==='inv-query') { query=el.value; dialog.querySelector<HTMLSelectElement>('#inv-skill')!.innerHTML=skillOptions() }
    if(el.id==='inv-persona-query') { personaQuery=el.value; active=-1; showOptions('persona') }
    if(el.id==='inv-trait-query') { traitQuery=el.value; active=-1; showOptions('trait') }
  })
  dialog.addEventListener('focusin',e=>{
    const el=e.target as HTMLInputElement
    if(el.id==='inv-persona-query' || el.id==='inv-trait-query') {
      el.select(); active=-1
      const kind=el.id==='inv-persona-query'?'persona':'trait'
      if(kind==='persona') personaQuery=''; else traitQuery=''
      showOptions(kind)
    }
  })
  dialog.addEventListener('focusout',e=>{
    const el=e.target as HTMLElement
    if(el.id==='inv-persona-query' || el.id==='inv-trait-query') hideOptions(el.id==='inv-persona-query'?'persona':'trait')
  })
  dialog.addEventListener('mousedown',e=>{
    if((e.target as HTMLElement).closest('[data-inv-option]')) e.preventDefault()
  })
  dialog.addEventListener('keydown',e=>{
    const el=e.target as HTMLElement
    if(el.id!=='inv-persona-query' && el.id!=='inv-trait-query') return
    const kind=el.id==='inv-persona-query'?'persona':'trait'
    if(e.key==='Escape' && !dialog.querySelector<HTMLElement>('#inv-'+kind+'-options')?.hidden) {
      e.preventDefault(); e.stopPropagation(); hideOptions(kind); return
    }
    const ids=matches(kind)
    if(e.key==='ArrowDown' || e.key==='ArrowUp') {
      e.preventDefault()
      if(ids.length) active=active<0?(e.key==='ArrowDown'?0:ids.length-1):(active+(e.key==='ArrowDown'?1:-1)+ids.length)%ids.length
      showOptions(kind)
    } else if(e.key==='Enter') {
      e.preventDefault(); if(ids[active<0?0:active]) selectOption(kind,ids[active<0?0:active])
    }
  })
  dialog.addEventListener('change',e=>{
    const el=e.target as HTMLSelectElement
    if(el.id==='inv-level') draft.level=Math.max(byId.get(draft.personaId)!.baseLevel,Math.min(99,Math.floor(Number(el.value)||1)))
    if(el.id==='inv-status') draft.status=el.value==='registered'?'registered':'owned'
  })
  dialog.addEventListener('click',e=>{
    const input=e.target as HTMLInputElement
    if(input.id==='inv-persona-query' || input.id==='inv-trait-query') {
      const kind=input.id==='inv-persona-query'?'persona':'trait'
      if(dialog.querySelector<HTMLElement>('#inv-'+kind+'-options')?.hidden) {
        if(kind==='persona') personaQuery=''; else traitQuery=''
        active=-1; input.select(); showOptions(kind)
      }
      return
    }
    const b=(e.target as HTMLElement).closest<HTMLElement>('button'); if(!b) return
    if(b.dataset.invOption && (b.dataset.invKind==='persona' || b.dataset.invKind==='trait')) {
      selectOption(b.dataset.invKind,b.dataset.invOption)
      return
    }
    if(b.hasAttribute('data-inv-clear-trait')) { draft.trait=''; traitQuery=''; render(); return }
    if(b.hasAttribute('data-inv-close')) { dialog.close(); return }
    if(b.dataset.invRemove) { draft.skills=draft.skills.filter(s=>s!==b.dataset.invRemove); render() }
    if(b.hasAttribute('data-inv-add')) {
      const id=dialog.querySelector<HTMLSelectElement>('#inv-skill')?.value
      if(id && draft.skills.length<8) { draft.skills.push(id); query=''; render() }
    }
    if(b.hasAttribute('data-inv-reset')) {
      const p=byId.get(draft.personaId)!; draft.skills=skillsAtLevel(p,draft.level).map(s=>s.skillId).slice(0,8); draft.trait=p.traitId||''; render()
    }
    if(b.hasAttribute('data-inv-save')) { save({...draft,skills:[...draft.skills]}); dialog.close() }
  })
  dialog.addEventListener('close',()=>dialog.remove(),{once:true}); render(); dialog.showModal()
}
export function exportInventory(entries: InventoryEntry[]) {
  const url=URL.createObjectURL(new Blob([JSON.stringify({format:inventoryFormat,entries},null,2)],{type:'application/json'}))
  const a=document.createElement('a'); a.href=url; a.download='arcana-lab-inventory.json'; a.click()
  window.setTimeout(()=>URL.revokeObjectURL(url),1000)
}
export async function importInventory(file: File): Promise<InventoryEntry[] | undefined> {
  if(file.size>5_000_000) return
  try { return readInventoryBackup(JSON.parse(await file.text())) } catch { return }
}
