import { affinityGrid } from './affinity_grid'
import { skillInfo, traits, skillName, traitName, nameOf, byId, externalSkillSources } from './engine'
import type { Persona } from './engine'
import { recommend, uniqueTraitIds, normalizePlan, cardTeachSkills } from './goal_recommend'
import { skillCardLabel } from './skill_cards'
import { abilityButton } from './ability_info'
import type { GoalBuild, Recommendation } from './goal_recommend'
import { recommendMulti } from './multistep'
import type { FusionStep, MultiRecommendation } from './multistep'
import type { InventoryEntry } from './inventory'

const esc=(s:unknown)=>String(s??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]!))
const norm=(s:string)=>s.toLowerCase().replace(/[\s\-·'’]/g,'')
export function openGoalEditor(target: Persona, initial: GoalBuild | undefined, enabled: Set<string>, save: (build: GoalBuild)=>void, showDetail: (id: string)=>void, saveRecipe: (rec: Recommendation, build: GoalBuild, step?: FusionStep)=>boolean, inventory: InventoryEntry[]=[]) {
  const draft: GoalBuild={skills:[...(initial?.skills || [])],trait:initial?.trait ?? target.traitId ?? ''}
  const plan=normalizePlan(initial?.plan)
  draft.plan=plan
  const dialog=document.createElement('dialog')
  dialog.className='goal-editor'
  document.body.append(dialog)
  let tab: 'edit'|'recommend'|'multi'='edit', visible=10, query='', traitQuery=''
  let activeTrait=-1
  let useInventory=true
  let currentRecommendations:Recommendation[]=[]
  let multiResults:MultiRecommendation[]=[], multiKey=''
  const allowedSkills=[...skillInfo.values()]
    .filter(s=>!s.uniqueToName || target.skills.some(t=>t.skillId===s.id))
    .map(s=>({...s,name:skillName(s.id),terms:[norm(skillName(s.id)),norm(s.nameEn)]}))
    .sort((a,b)=>a.name.localeCompare(b.name,'ko'))
  let selectedSkill=''
  function skillMatches(value: string) {
    const q=norm(value)
    const matches=allowedSkills.filter(s=>!draft.skills.includes(s.id) && s.terms.some(term=>term.includes(q)))
    return q?matches.sort((a,b)=>Number(b.terms.includes(q))-Number(a.terms.includes(q))):matches
  }
  function skillPicker() {
    const full=draft.skills.length>=8
    return `<div class="goal-add"><div class="goal-skill-picker">
      <input id="goal-skill-query" role="combobox" aria-autocomplete="list" aria-expanded="false"
        aria-controls="goal-skill-options" autocomplete="off" aria-label="목표 스킬 검색"
        placeholder="${full?'최대 8개까지 추가 가능':'스킬 이름 검색'}" value="${esc(query)}" ${full?'disabled':''}>
      <div class="options" id="goal-skill-options" role="listbox" hidden></div>
    </div><button type="button" class="more" data-add ${full||(!selectedSkill&&!norm(query))?'disabled':''}>추가</button></div>`
  }
  function bindSkillPicker() {
    const input=dialog.querySelector<HTMLInputElement>('#goal-skill-query')!
    const list=dialog.querySelector<HTMLElement>('#goal-skill-options')!
    const add=dialog.querySelector<HTMLButtonElement>('[data-add]')!
    let active=-1
    function close() {
      list.hidden=true
      input.setAttribute('aria-expanded','false')
      input.removeAttribute('aria-activedescendant')
      active=-1
    }
    function show() {
      const matches=skillMatches(selectedSkill?'':query)
      list.innerHTML=matches.map(({id,name,nameEn})=>{
        const info=skillCardLabel(id)+(externalSkillSources.get(id)==='Network Fusion'?' · 네트워크 합체':'')
        return `<button type="button" role="option" tabindex="-1" id="goal-option-${esc(id)}"
          data-skill-option="${esc(id)}" aria-selected="${id===selectedSkill}">
          <span>${esc(name+info)}</span><small>${esc(nameEn)}</small></button>`
      }).join('') || '<div class="no-options">검색 결과가 없습니다.</div>'
      active=-1
      list.hidden=false
      positionOptions()
      list.scrollTop=0
      input.setAttribute('aria-expanded','true')
      input.removeAttribute('aria-activedescendant')
      add.disabled=!selectedSkill && (!norm(query)||!matches.length)
    }
    function select(id:string) {
      selectedSkill=id
      input.value=query=skillName(id)
      add.disabled=false
      close()
    }
    input.onfocus=()=>{ input.select(); show() }
    input.onclick=()=>{ if(list.hidden) { input.select(); show() } }
    input.oninput=()=>{ selectedSkill=''; query=input.value; show() }
    input.onblur=close
    list.onmousedown=e=>{ if((e.target as Element).closest('button')) e.preventDefault() }
    list.onclick=e=>{
      const id=(e.target as Element).closest('button')?.dataset.skillOption
      if(id) select(id)
    }
    input.onkeydown=e=>{
      if(e.isComposing) return
      if(e.key==='Escape' && !list.hidden) {
        e.preventDefault(); e.stopPropagation(); close(); return
      }
      if(e.key==='Enter') {
        e.preventDefault()
        if(list.hidden) { add.click(); return }
        const id=list.querySelectorAll('button')[Math.max(active,0)]?.dataset.skillOption
        if(id) select(id)
        return
      }
      if(e.key!=='ArrowDown' && e.key!=='ArrowUp') return
      e.preventDefault()
      if(list.hidden) show()
      const options=list.querySelectorAll('button')
      if(!options.length) return
      options[active]?.classList.remove('highlight')
      const step=e.key==='ArrowDown'?1:-1
      active=active<0?(step===1?0:options.length-1):(active+step+options.length)%options.length
      const option=options[active]
      option.classList.add('highlight')
      input.setAttribute('aria-activedescendant',option.id)
      if(option.offsetTop<list.scrollTop) list.scrollTop=option.offsetTop
      else if(option.offsetTop+option.offsetHeight>list.scrollTop+list.clientHeight)
        list.scrollTop=option.offsetTop+option.offsetHeight-list.clientHeight
    }
    add.onclick=()=>{
      const id=selectedSkill || (norm(query) && skillMatches(query)[0]?.id)
      if(!id || draft.skills.length>=8 || draft.skills.includes(id)) return
      draft.skills.push(id)
      query=selectedSkill=''
      render()
    }
  }
  function traitMatches() {
    const q=norm(traitQuery)
    return [...traits.keys()].filter(id=>(id===target.traitId || !uniqueTraitIds.has(id)) &&
      (!q || [traitName(id),traits.get(id)||id].some(n=>norm(n).includes(q))))
      .sort((a,b)=>traitName(a).localeCompare(traitName(b),'ko'))
  }
  function positionOptions() {
    const list=dialog.querySelector<HTMLElement>('.options:not([hidden])')
    if(!list || list.hidden) return
    const bounds=dialog.getBoundingClientRect()
    const field=list.parentElement!.getBoundingClientRect()
    const view=window.visualViewport
    const top=view?.offsetTop??0
    const above=field.top-Math.max(bounds.top,top)-12
    const below=Math.min(bounds.bottom,top+(view?.height??innerHeight))-field.bottom-12
    const up=below<280 && above>below
    list.classList.toggle('opens-up',up)
    list.style.maxHeight=Math.max(0,Math.min(280,up?above:below))+'px'
  }
  dialog.addEventListener('scroll',positionOptions)
  const controller=new AbortController()
  for(const viewport of [window,window.visualViewport]) {
    viewport?.addEventListener('resize',positionOptions,{signal:controller.signal})
  }
  window.visualViewport?.addEventListener('scroll',positionOptions,{signal:controller.signal})
  function showTraitOptions() {
    const list=dialog.querySelector<HTMLElement>('#goal-trait-options')
    const input=dialog.querySelector<HTMLInputElement>('#goal-trait-query')
    if(!list || !input) return
    const ids=traitMatches()
    if(activeTrait>=ids.length) activeTrait=ids.length-1
    list.innerHTML=ids.map((id,i)=>'<button type="button" role="option" id="goal-trait-option-'+i+'" data-trait-option="'+esc(id)+'" aria-selected="'+(i===activeTrait)+'" class="'+(i===activeTrait?'highlight':'')+'">'+esc(traitName(id))+' <small>'+esc(traits.get(id)||id)+'</small></button>').join('') || '<div class="no-options">검색 결과가 없습니다.</div>'
    list.hidden=false
    positionOptions()
    input.setAttribute('aria-expanded','true')
    if(activeTrait>=0) {
      input.setAttribute('aria-activedescendant','goal-trait-option-'+activeTrait)
      const option=list.querySelector<HTMLElement>('.highlight')!
      if(option.offsetTop<list.scrollTop) list.scrollTop=option.offsetTop
      else if(option.offsetTop+option.offsetHeight>list.scrollTop+list.clientHeight)
        list.scrollTop=option.offsetTop+option.offsetHeight-list.clientHeight
    } else {
      list.scrollTop=0
      input.removeAttribute('aria-activedescendant')
    }
  }
  function hideTraitOptions() {
    const list=dialog.querySelector<HTMLElement>('#goal-trait-options')
    const input=dialog.querySelector<HTMLInputElement>('#goal-trait-query')
    if(list) list.hidden=true
    input?.setAttribute('aria-expanded','false')
    input?.removeAttribute('aria-activedescendant')
    activeTrait=-1
  }
  function selectTrait(id: string) {
    if(!traits.has(id)) return
    draft.trait=id; traitQuery=''
    const input=dialog.querySelector<HTMLInputElement>('#goal-trait-query')
    if(input) { input.value=traitName(id); input.focus(); input.value=traitName(id) }
    const label=dialog.querySelector<HTMLElement>('#goal-current-trait')
    if(label) label.textContent='선택한 특성 · '+traitName(id)
    const info=dialog.querySelector<HTMLElement>('#goal-trait-info')
    if(info) info.innerHTML=abilityButton('trait',id,'설명')
    hideTraitOptions()
  }
  function affinitySummary() {
    return '<section class="goal-affinities"><h3>기본 상성</h3>'+affinityGrid(target)+'</section>'
  }
  function planSettings() {
    return '<details class="goal-plan-settings" id="goal-plan-settings"><summary>추천 조건 설정</summary>'+
      '<label><input type="checkbox" id="plan-inventory" '+(useInventory?'checked':'')+'> 보유·전서 등록 정보 반영 ('+inventory.length+'개)</label>'+
      '<label>주인공 레벨 <input type="number" min="1" max="99" id="plan-player-level" placeholder="미지정" value="'+(plan.playerLevel??'')+'"></label>'+
      '<label><input type="checkbox" id="plan-special" '+(plan.specialTreatment?'checked':'')+'> 특별 조치 사용</label>'+
      '<label><input type="checkbox" id="plan-target-lock" '+(plan.lockedIds.includes(target.id)?'checked':'')+'> 목표 페르소나 미해금</label>'+
      '<p class="hint">해금 여부는 게임 진행에 맞춰 직접 표시합니다. DLC 포함 여부는 합체 검색 설정을 따릅니다.</p>'+
      (plan.lockedIds.length?'<div class="goal-chips">'+plan.lockedIds.map(id=>'<button data-unlock="'+esc(id)+'">'+esc(byId.get(id)?.nameEn||id)+' 해금 표시 ×</button>').join('')+'</div>':'')+
      (Object.entries(plan.cardSkills).some(([,skills])=>skills.length)?'<div class="goal-chips">'+Object.entries(plan.cardSkills).flatMap(([id,skills])=>
        skills.map(skill=>'<button data-remove-card="'+esc(id)+'" data-card-skill="'+esc(skill)+'">'+esc(nameOf(byId.get(id)!))+' · '+esc(skillName(skill))+' ×</button>')).join('')+'</div>':'')+
      '<button class="more" data-reset-levels>재료 레벨 초기화</button></details>'
  }
  function refreshPlan() {
    const top=dialog.scrollTop
    const wasOpen=dialog.querySelector<HTMLDetailsElement>('#goal-plan-settings')?.open
    const openMaterials=new Set(Array.from(dialog.querySelectorAll<HTMLDetailsElement>('.goal-material-settings[open]')).map(el=>el.dataset.recipeKey))
    render()
    const settings=dialog.querySelector<HTMLDetailsElement>('#goal-plan-settings')
    if(settings && wasOpen) settings.open=true
    dialog.querySelectorAll<HTMLDetailsElement>('.goal-material-settings').forEach(el=>{
      if(openMaterials.has(el.dataset.recipeKey)) el.open=true
    })
    dialog.scrollTop=top
  }
  function render() {
    const head='<div class="goal-editor-head"><div><span class="kicker">GOAL BUILD</span><h2>'+esc(nameOf(target))+' 목표 설정</h2></div><button class="icon-button" data-close aria-label="닫기">×</button></div>'
    const tabs='<div class="recipe-tabs"><button data-tab="edit" aria-selected="'+(tab==='edit')+'">목표 설정</button><button data-tab="recommend" aria-selected="'+(tab==='recommend')+'">1단계 추천</button><button data-tab="multi" aria-selected="'+(tab==='multi')+'">다단계 추천</button></div>'
    if(tab==='edit') {
      dialog.innerHTML=head+affinitySummary()+tabs+'<h3>목표 스킬 <small>'+draft.skills.length+' / 8</small></h3>'+
        '<div class="goal-chips">'+(draft.skills.map(id=>'<span class="ability-chip">'+abilityButton('skill',id)+'<button data-remove="'+esc(id)+'" aria-label="'+esc(skillName(id))+' 제거">×</button></span>').join('') || '<span class="hint">스킬을 추가해 주세요.</span>')+'</div>'+
        skillPicker()+
        '<h3>목표 특성</h3><div class="goal-trait-picker"><input id="goal-trait-query" role="combobox" autocomplete="off" aria-expanded="false" aria-controls="goal-trait-options" placeholder="특성 이름 검색" aria-label="특성 검색" value="'+esc(traitQuery || (draft.trait?traitName(draft.trait):''))+'">'+
        '<div class="options" id="goal-trait-options" role="listbox" hidden></div></div>'+
        '<p class="hint" id="goal-current-trait">선택한 특성 · '+esc(draft.trait?traitName(draft.trait):'없음')+'</p>'+
        '<span id="goal-trait-info">'+abilityButton('trait',draft.trait,'설명')+'</span>'+
        '<button class="text-link" data-clear-trait>특성 선택 해제</button>'+
        '<p class="hint">직접 습득할 수 있는 스킬은 추천에서 따로 표시합니다.</p>'+
        '<button class="primary" data-save>목표 설정 저장</button><p class="goal-save-status" role="status" aria-live="polite"></p>'
      bindSkillPicker()
    } else if(tab==='multi') {
      const key=JSON.stringify([draft.skills,draft.trait,plan,useInventory])
      if(key!==multiKey) { multiResults=recommendMulti(target,draft,enabled,useInventory?inventory:[]); multiKey=key }
      dialog.innerHTML=head+affinitySummary()+tabs+planSettings()+
        '<p class="hint">중간 페르소나 하나를 제작한 뒤 목표를 합체하는 경로입니다. 1단계보다 목표 충족 수가 늘어나는 후보를 우선 탐색합니다. 보마 경로와 합체 경보는 제외합니다.</p>'+
        (multiResults.length?'<div class="goal-recommend-list">'+multiResults.slice(0,visible).map((r,index)=>
          '<article class="recipe"><div class="recipe-top"><strong>'+r.matched+' / '+(draft.skills.length+(draft.trait?1:0))+' 충족</strong><small>2회 합체</small></div>'+
          (r.final.blocked.length?'<p class="goal-blocked">'+esc(r.final.blocked.join(' · '))+'</p>':'')+
          '<h3>1단계 · '+esc(nameOf(byId.get(r.step.targetId)!))+' 제작</h3><div class="goal-recipe-materials">'+
          r.step.ingredientIds.map(id=>'<button data-persona="'+esc(id)+'">'+esc(nameOf(byId.get(id)!))+'</button>').join(' + ')+'</div>'+
          (r.step.build.plan?'<p class="hint">1단계 재료 · '+r.step.ingredientIds.map(id=>{
            const entry=r.step.build.plan?.inventoryMaterials[id]
            return esc(nameOf(byId.get(id)!))+' · '+(entry?(entry.status==='owned'?'보유':'전서 소환')+' Lv. '+entry.level:'기본 전서 기준')
          }).join(' / ')+'</p>':'')+
          '<p class="hint">중간 페르소나 Lv. '+r.step.level+'까지 육성 · 전달할 스킬 '+esc(r.step.build.skills.map(skillName).join(', ')||'없음')+
          (r.step.build.trait?' · 특성 '+esc(traitName(r.step.build.trait)):'')+'</p>'+
          '<h3>2단계 · 목표 합체</h3><div class="goal-recipe-materials">'+r.final.recipe.ingredients.map(p=>
            '<button data-persona="'+esc(p.id)+'">'+esc(nameOf(p))+(p.id===r.step.targetId?' · 1단계 결과':'')+'</button>').join(' + ')+'</div>'+
          (r.final.materialPlan?'<p class="hint">2단계 재료 · '+r.final.recipe.ingredients.filter(p=>p.id!==r.step.targetId).map(p=>{
            const entry=r.final.materialPlan?.inventoryMaterials[p.id]
            return esc(nameOf(p))+' · '+(entry?(entry.status==='owned'?'보유':'전서 소환')+' Lv. '+entry.level:'기본 전서 기준')
          }).join(' / ')+'</p>':'')+
          '<div class="goal-match-list">'+r.final.skills.map(s=>'<span class="match-'+s.status+'">'+abilityButton('skill',s.id)+' · '+
            esc(s.status==='native'?'직접 습득':s.status==='inherit'?'계승 · '+s.sources.map(nameOf).join(', '):s.status==='capacity'?'슬롯 부족':s.reason||'충족 불가')+'</span>').join('')+
          (draft.trait?'<span>'+abilityButton('trait',draft.trait)+' · '+(r.final.trait==='missing'?'충족 불가':'충족')+'</span>':'')+'</div>'+
          '<div class="saved-actions"><button class="more" data-save-multi="'+index+'">경로 저장</button><span class="recipe-save-status" role="status"></span></div></article>'
        ).join('')+'</div>'+(multiResults.length>visible?'<button class="more" data-more>10개 더 보기</button>':''):
          '<div class="empty">현재 조건에서 목표 충족 수를 높이는 2회 합체 경로를 찾지 못했습니다.</div>')+
        '<p class="hint">추천은 유망한 중간 페르소나와 경로 일부를 탐색합니다. 모든 가능한 경로를 보장하지 않습니다.</p>'
    } else {
      const ranked=draft.skills.length || draft.trait ? recommend(target,draft,enabled,true,useInventory?inventory:[]) : []
      currentRecommendations=ranked
      dialog.innerHTML=head+affinitySummary()+tabs+planSettings()+'<p class="hint">합체 경보가 없는 1단계 합체 기준입니다. 계승 슬롯 안에서 충족하는 항목 수를 우선합니다.</p>'+
        (!draft.skills.length && !draft.trait?'<div class="empty">목표 스킬이나 특성을 먼저 설정해 주세요.</div>':
        ranked.length?'<div class="goal-recommend-list">'+ranked.slice(0,visible).map((r,index)=>{
          const label=(s:typeof r.skills[number])=>s.status==='native'?(s.learnLevel?'직접 습득 Lv. '+s.learnLevel:'초기 습득'):s.status==='inherit'?'계승 · '+s.sources.map(p=>nameOf(p)).join(', '):s.status==='capacity'?'슬롯 부족':s.reason||'충족 불가'
          const traitLabel=r.trait==='native'?'기본 특성':r.trait==='inherit'?'계승 후보 · '+r.traitSources.map(p=>nameOf(p)).join(', '):'충족 불가'
          return '<article class="recipe"><div class="recipe-top"><strong>'+r.matched+' / '+(draft.skills.length+(draft.trait?1:0))+' 충족</strong><small>계승 '+r.slots+'칸 · 재료 스킬 '+r.parentSkillCount+'개</small></div>'+
          (r.blocked.length?'<p class="goal-blocked">'+esc(r.blocked.join(' · '))+'</p>':'')+
          (useInventory && inventory.length?'<p class="hint">'+r.recipe.ingredients.map(p=>{
            const entry=r.materialPlan?.inventoryMaterials[p.id]
            return esc(nameOf(p))+' · '+(entry?(entry.status==='owned'?'보유':'전서 소환')+' Lv. '+entry.level:'기록 없음 · 기본 전서 가정')
          }).join(' / ')+'</p>':'')+
          (r.treasureLevel?'<p class="hint">보마 합체 · 일반 재료 Lv. '+r.treasureLevel.min+'–'+r.treasureLevel.max+' 필요 · 계산 Lv. '+r.treasureLevel.chosen+'</p>':'')+
          '<div class="goal-recipe-materials">'+r.recipe.ingredients.map(p=>'<button data-persona="'+esc(p.id)+'">'+esc(nameOf(p))+' · Lv. '+p.baseLevel+'</button>').join(' + ')+'</div>'+
          '<div class="goal-match-list">'+r.skills.map(s=>'<span class="match-'+s.status+'">'+abilityButton('skill',s.id)+' · '+esc(label(s))+'</span>').join('')+
          (draft.trait?'<span class="match-'+r.trait+'">'+abilityButton('trait',draft.trait)+' · '+esc(traitLabel)+'</span>':'')+'</div>'+
          '<details class="goal-material-settings" data-recipe-key="'+esc(r.recipe.ingredients.map(p=>p.id).join('|'))+'"><summary>재료 레벨·해금 조정</summary>'+
          r.recipe.ingredients.map(p=>{
            const entry=r.materialPlan?.inventoryMaterials[p.id]
            const level=entry?entry.level:r.treasureLevel?.personaId===p.id?r.treasureLevel.chosen:(plan.materialLevels[p.id]??p.baseLevel)
            return '<label>'+esc(nameOf(p))+' Lv. <input type="number" min="'+p.baseLevel+'" max="99" data-material-level="'+esc(p.id)+'" value="'+level+'" '+(entry?'disabled':'')+'></label>'
          }).join('')+
          Object.values(r.materialPlan?.inventoryMaterials||{}).map(entry=>'<p class="hint">'+esc(nameOf(byId.get(entry.personaId)!))+' · '+
            esc(entry.trait?traitName(entry.trait):'특성 없음')+' · '+esc(entry.skills.map(skillName).join(', '))+'</p>').join('')+
          r.recipe.ingredients.map(p=>draft.skills.filter(id=>cardTeachSkills.has(id) && !p.skills.some(s=>s.skillId===id)).map(id=>
            '<label><input type="checkbox" data-card-persona="'+esc(p.id)+'" data-card-skill="'+esc(id)+'" '+
            (plan.cardSkills[p.id]?.includes(id)?'checked':'')+'> '+esc(nameOf(p))+'에 '+esc(skillName(id))+' 카드로 부여</label>').join('')).join('')+
          r.recipe.ingredients.map(p=>'<button data-lock="'+esc(p.id)+'">'+esc(nameOf(p))+(plan.lockedIds.includes(p.id)?' 해금 표시':' 미해금 표시')+'</button>').join('')+'</details><div class="saved-actions"><button class="more" data-save-recipe="'+index+'">레시피 저장</button><span class="recipe-save-status" role="status"></span></div></article>'
        }).join('')+'</div>'+(ranked.length>visible?'<button class="more" data-more>10개 더 보기</button>':''):'<div class="empty">현재 DLC 설정에서 합체 레시피가 없습니다.</div>')+
        '<p class="hint">재료 레벨을 조정하면 습득 스킬과 슬롯이 갱신됩니다. 일부 스킬은 재료 레벨·해금 조정에서 카드 부여를 선택할 수 있습니다. 합체 경보는 제외합니다.</p>'+
        '<button class="primary" data-save>목표 설정 저장</button><p class="goal-save-status" role="status" aria-live="polite"></p>'
    }
  }
  dialog.addEventListener('input',e=>{
    const el=e.target as HTMLInputElement
    if(el.id==='goal-trait-query') {
      traitQuery=el.value
      activeTrait=-1; showTraitOptions()
    }
  })
  dialog.addEventListener('focusin',e=>{
    const el=e.target as HTMLElement
    if(el.id==='goal-trait-query') {
      ;(el as HTMLInputElement).select()
      traitQuery=''; activeTrait=-1; showTraitOptions()
    }
  })
  dialog.addEventListener('focusout',e=>{
    const el=e.target as HTMLElement
    if(el.closest('.goal-trait-picker') && !(e.relatedTarget as HTMLElement|null)?.closest('.goal-trait-picker')) hideTraitOptions()
  })
  dialog.addEventListener('keydown',e=>{
    const el=e.target as HTMLElement
    if(!el.closest('.goal-trait-picker')) return
    if(e.key==='Escape' && !dialog.querySelector<HTMLElement>('#goal-trait-options')?.hidden) {
      e.preventDefault(); e.stopPropagation(); hideTraitOptions(); return
    }
    if(e.key==='ArrowDown' || e.key==='ArrowUp') {
      e.preventDefault()
      const ids=traitMatches()
      if(!ids.length) return
      activeTrait=activeTrait<0?(e.key==='ArrowDown'?0:ids.length-1):(activeTrait+(e.key==='ArrowDown'?1:-1)+ids.length)%ids.length
      showTraitOptions()
    } else if(e.key==='Enter' && activeTrait>=0) {
      e.preventDefault()
      const id=traitMatches()[activeTrait]
      if(id) selectTrait(id)
    }
  })
  function toggleLock(id: string) {
    plan.lockedIds=plan.lockedIds.includes(id)?plan.lockedIds.filter(x=>x!==id):[...plan.lockedIds,id]
  }
  dialog.addEventListener('change',e=>{
    const el=e.target as HTMLSelectElement
    if(el.id==='plan-inventory') { useInventory=(el as unknown as HTMLInputElement).checked; refreshPlan(); return }
    if(el.dataset.cardPersona && el.dataset.cardSkill && cardTeachSkills.has(el.dataset.cardSkill)) {
      const id=el.dataset.cardPersona, skill=el.dataset.cardSkill
      const selected=new Set(plan.cardSkills[id]||[])
      if((el as unknown as HTMLInputElement).checked) selected.add(skill); else selected.delete(skill)
      if(selected.size) plan.cardSkills[id]=[...selected]; else delete plan.cardSkills[id]
      refreshPlan(); return
    }
    if(el.id==='plan-player-level') {
      plan.playerLevel=el.value?Math.max(1,Math.min(99,Math.floor(Number(el.value)||1))):null
      refreshPlan()
    }
    if(el.id==='plan-special') { plan.specialTreatment=(el as unknown as HTMLInputElement).checked; refreshPlan() }
    if(el.id==='plan-target-lock') {
      toggleLock(target.id); refreshPlan()
    }
    if(el.dataset.materialLevel) {
      const id=el.dataset.materialLevel, p=byId.get(id)
      if(p) { plan.materialLevels[id]=Math.max(p.baseLevel,Math.min(99,Math.floor(Number(el.value)||p.baseLevel))); refreshPlan() }
    }
  })
  dialog.addEventListener('click',e=>{
    const input=e.target as HTMLElement
    if(input.id==='goal-trait-query') {
      const list=dialog.querySelector<HTMLElement>('#goal-trait-options')
      if(list?.hidden) { traitQuery=''; activeTrait=-1; showTraitOptions() }
      return
    }
    const el=(e.target as HTMLElement).closest<HTMLElement>('button')
    if(!el) return
    if(el.dataset.traitOption) { selectTrait(el.dataset.traitOption); return }
    if(el.hasAttribute('data-close')) { dialog.close(); return }
    if(el.hasAttribute('data-clear-trait')) { draft.trait=''; traitQuery=''; render(); return }
    if(el.dataset.lock) { toggleLock(el.dataset.lock); refreshPlan(); return }
    if(el.dataset.unlock) { toggleLock(el.dataset.unlock); refreshPlan(); return }
    if(el.dataset.removeCard && el.dataset.cardSkill) {
      const id=el.dataset.removeCard
      plan.cardSkills[id]=(plan.cardSkills[id]||[]).filter(s=>s!==el.dataset.cardSkill)
      if(!plan.cardSkills[id].length) delete plan.cardSkills[id]
      refreshPlan(); return
    }
    if(el.hasAttribute('data-reset-levels')) { plan.materialLevels={}; refreshPlan(); return }
    if(el.dataset.tab) { tab=el.dataset.tab==='edit'?'edit':el.dataset.tab==='multi'?'multi':'recommend'; visible=10; render(); return }
    if(el.dataset.remove) { draft.skills=draft.skills.filter(id=>id!==el.dataset.remove); render(); return }
    if(el.dataset.saveRecipe!==undefined) {
      const rec=currentRecommendations[Number(el.dataset.saveRecipe)]
      if(rec) {
        const saved=saveRecipe(rec,{skills:[...draft.skills],trait:draft.trait,plan:normalizePlan(plan)})
        const status=el.parentElement?.querySelector<HTMLElement>('.recipe-save-status')
        if(status) status.textContent=saved?'저장했습니다.':'이미 저장한 레시피입니다.'
      }
      return
    }
    if(el.dataset.saveMulti!==undefined) {
      const r=multiResults[Number(el.dataset.saveMulti)]
      if(r) {
        const saved=saveRecipe(r.final,{skills:[...draft.skills],trait:draft.trait,plan:normalizePlan(plan)},r.step)
        const status=el.parentElement?.querySelector<HTMLElement>('.recipe-save-status')
        if(status) status.textContent=saved?'경로를 저장했습니다.':'이미 저장한 경로입니다.'
      }
      return
    }
    if(el.hasAttribute('data-more')) { visible+=10; render(); return }
    if(el.dataset.persona) {
      if(byId.has(el.dataset.persona)) showDetail(el.dataset.persona)
      return
    }
    if(el.hasAttribute('data-save')) {
      save({skills:[...draft.skills],trait:draft.trait,plan:normalizePlan(plan)})
      const status=dialog.querySelector<HTMLElement>('.goal-save-status')
      if(status) status.textContent='목표 설정을 저장했습니다.'
    }
  })
  dialog.addEventListener('close',()=>{ controller.abort(); dialog.remove() },{once:true})
  render(); dialog.showModal()
}
