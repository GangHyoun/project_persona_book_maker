import { affinityGrid } from './affinity_grid'
import './style.css'
import { arcanaImage, personaImage, personaPortrait, enablePortraitHover } from './persona_art'
import { skillCardBadge, showSkillCard } from './skill_cards'
import { abilityButton, showAbilityInfo } from './ability_info'
import { personas, byId, nameOf, arcanaName, arcanaNames, groups, available, fuse, recipesFor, skills, traits, skillName, traitName, skillInfo, externalSkillSources } from './engine'
import type { Persona, Recipe } from './engine'
import { openGoalEditor } from './goal_editor'
import type { GoalBuild } from './goal_recommend'
import { normalizePlan } from './goal_recommend'
import { normalizeSavedRecipes, makeSavedRecipe, isDuplicateRecipe, savedRecipesPage, goalProgressHtml, primaryRecipe, inventoryFromRecipe } from './saved_recipes'
import { checklistDone, updateChecklist } from './fusion_checklist'
import { normalizeInventory } from './inventory'
import type { InventoryEntry } from './inventory'
import { inventoryPage, inventoryCards, openInventoryEditor, exportInventory, importInventory } from './inventory_ui'

const icons: Record<string, string> = {
  search:'<circle cx="10.5" cy="10.5" r="6.5"/><path d="m16 16 5 5"/>',
  cards:'<path d="m8 4 11 2-2 15-11-2z"/><path d="m5 16-2-11 11-3"/>',
  bookmark:'<path d="M6 3h12v18l-6-4-6 4z"/>',
  spark:'<path d="m12 2 2.5 7.5L22 12l-7.5 2.5L12 22l-2.5-7.5L2 12l7.5-2.5z"/>',
  chevron:'<path d="m7 10 5 5 5-5"/>',
  arrow:'<path d="M3 12h17m-6-6 6 6-6 6"/>',
  plus:'<path d="M12 4v16M4 12h16"/>',
  check:'<path d="m4 12 5 5L20 6"/>',
  sliders:'<path d="M4 7h16M4 17h16"/><circle cx="9" cy="7" r="2"/><circle cx="15" cy="17" r="2"/>',
  close:'<path d="m5 5 14 14M19 5 5 19"/>',
  fusion:'<path d="m4 4 7 7-7 9m16-16-7 7 7 9"/><path d="m8 4 4 4 4-4"/>'
}
const icon = (n: string, size=20) => `<svg width="${size}" height="${size}" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">${icons[n] || ''}</svg>`
const esc = (s: unknown) => String(s ?? '').replace(/[&<>"']/g, c => ({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]!))
const normalizeSearch = (s: string) => s.toLocaleLowerCase().replace(/[\s\-·'’]/g,'')
const allGroups = groups.map(g => g.id)
const readStore = (key: string): unknown => { try { return JSON.parse(localStorage.getItem(key) || 'null') } catch { return null } }
const writeStore = (key: string, value: unknown) => { try { localStorage.setItem(key, JSON.stringify(value)) } catch { toast('브라우저 저장 공간을 사용할 수 없습니다.') } }
const storedGoals = readStore('arcana-lab-goals-v1')
let goals = new Set<string>(Array.isArray(storedGoals) ? storedGoals.filter((x): x is string => typeof x === 'string' && byId.has(x)) : [])
const storedBuilds = readStore('arcana-lab-goal-builds-v1')
const goalBuilds: Record<string,GoalBuild> = {}
if(storedBuilds && typeof storedBuilds==='object' && !Array.isArray(storedBuilds)) {
  for(const [id,value] of Object.entries(storedBuilds)) {
    if(!byId.has(id) || !value || typeof value!=='object') continue
    const b=value as Partial<GoalBuild>
    goalBuilds[id]={skills:Array.isArray(b.skills)?[...new Set(b.skills.filter(s=>typeof s==='string' && skillInfo.has(s)))].slice(0,8):[],
      trait:typeof b.trait==='string' && traits.has(b.trait)?b.trait:'',plan:normalizePlan(b.plan)}
  }
}
let savedRecipes=normalizeSavedRecipes(readStore('arcana-lab-saved-recipes-v1'))
let inventory=normalizeInventory(readStore('arcana-lab-inventory-v1'))
function persistInventory() { writeStore('arcana-lab-inventory-v1',inventory) }
function saveInventory(entry: InventoryEntry) {
  const index=inventory.findIndex(e=>e.id===entry.id)
  if(index<0) inventory.push(entry); else inventory[index]=entry
  persistInventory(); render(); toast('보유 기록을 저장했습니다.')
}
function editInventory(id?:string, personaId?:string) {
  openInventoryEditor(inventory.find(e=>e.id===id),personaId,saveInventory)
}
let goalsView: 'personas'|'recipes'='personas'
let savedTargetFilter=''
const comparedRecipes=new Set<string>()
function persistRecipes() { writeStore('arcana-lab-saved-recipes-v1',savedRecipes) }
const storedGroups = readStore('arcana-lab-dlc-v1')
let enabled = new Set<string>(Array.isArray(storedGroups) ? storedGroups.filter((x): x is string => typeof x === 'string' && allGroups.includes(x)) : allGroups)
type Page = 'fusion' | 'compendium' | 'goals' | 'inventory'
let page: Page = 'fusion'
let mode: 'target' | 'pair' = 'target'
let selections: Record<string,string> = {target:'arse_ne', first:'jack_frost', second:'jack_o_lantern'}
let searched: Record<string,string> = {...selections}
let results: Recipe[] = []
let pairResult: Persona | undefined
let pairAll = true, pairQuery = '', pairOrder: 'asc' | 'desc' = 'asc', pairVisible = 10
let pairTab: 'normal' | 'treasure' = 'normal'
let pairCandidates: {second: Persona; result: Persona}[] = []
let limit = 10, treasureLimit = 10, recipeQuery = ''
let recipeOrder: 'asc' | 'desc' = 'asc'
let recipeTab: 'normal' | 'treasure' = 'normal'
let filterText = '', filterArcana = '', filterField = 'name'
let filterCategory = ''
function abilityFilter(label: string, names: Map<string,string>, display: (id:string)=>string) {
  const items=Array.from(names,([id,en])=>{
    const name=display(id)
    return {id,name,en,terms:[normalizeSearch(name),normalizeSearch(en)]}
  }).sort((a,b)=>a.name.localeCompare(b.name,'ko'))
  return {label,items,display,selected:''}
}
const filters={
  skill:abilityFilter('스킬',skills,skillName),
  trait:abilityFilter('특성',traits,traitName)
}
function getFilter(key: string) {
  return key==='skill'||key==='trait' ? filters[key] : undefined
}
function pickerValue(key: string) {
  const filter=getFilter(key)
  if(filter) return filter.selected ? filter.display(filter.selected) : ''
  return nameOf(byId.get(selections[key])!)
}
const currentLevels: Record<string,number> = {}
let toastTimer = 0
let activeOption = -1
let openPicker = ''
let currentQuery = ''
let lastFocus: HTMLElement | null = null


function hero() {
  return `<section class="hero">
    <div class="hero-copy"><h1>페르소나 합체 검색</h1>
    <p>목표나 재료를 선택해 합체 조합을 찾아보세요.</p></div>
    <div class="hero-art" aria-hidden="true">
      <img src="${arcanaImage('back')}" alt="">
      <img src="${arcanaImage('fool')}" alt="">
    </div>
  </section>`
}
function header() {
  const nav: [Page,string,string][] = [['fusion','fusion','합체 검색'],['compendium','cards','전서 탐색'],['inventory','cards','보유 페르소나'],['goals','bookmark','목표 목록']]
  return `<header class="top"><div class="top-inner"><button class="brand" data-page="fusion" aria-label="아르카나 랩 홈"><span class="brand-mark">${icon('spark',25)}</span><span>ARCANA<span class="brand-light"> LAB</span></span></button>
  <nav aria-label="주 메뉴">${nav.map(([id,i,label]) => `<button data-page="${id}" class="nav-item ${page===id?'active':''}" ${page===id?'aria-current="page"':''}>${icon(i,18)}<span>${label}</span>${id==='goals'&&goals.size?`<b class="nav-count">${goals.size}</b>`:''}</button>`).join('')}</nav>
  <div class="edition">Persona 5 Royal</div></div></header>`
}
function detailCard(p: Persona) {
  return `<img class="token large" src="${arcanaImage(p.arcanaId)}" alt="" loading="lazy">`
}
function picker(key: string, label: string) {
  const filter=getFilter(key)
  const placeholder=filter ? '전체 '+filter.label+' · 한글/영문 검색' : key==='target'?'이름·스킬·특성 검색':'이름 검색'
  return `<div class="picker" data-picker="${key}"><label for="pick-${key}">${label}</label>
  <div class="input-wrap">${icon('search',18)}<input id="pick-${key}" autocomplete="off" role="combobox" aria-expanded="false" aria-controls="options-${key}" aria-autocomplete="list" placeholder="${placeholder}" value="${esc(pickerValue(key))}"><span class="drop-icon">${icon('chevron',16)}</span></div>
  <div class="options" id="options-${key}" role="listbox" hidden></div></div>`
}
function settings() {
  return `<details class="dlc-settings"><summary><span>${icon('sliders',17)} DLC 설정</span><span class="setting-state">${enabled.size===allGroups.length?'전체 포함':enabled.size===0?'전체 제외':enabled.size+'/'+allGroups.length} ${icon('chevron',15)}</span></summary>
  <div class="dlc-body"><label class="check-row"><input type="checkbox" id="all-dlc" ${enabled.size===allGroups.length?'checked':''}> 전체 DLC 포함</label>
  ${groups.map(g=>`<label class="check-row"><input type="checkbox" data-dlc="${g.id}" ${enabled.has(g.id)?'checked':''}> ${esc(byId.get(g.personaIds[0]) ? nameOf(byId.get(g.personaIds[0])!) : g.id)}</label>`).join('')}</div></details>`
}
function selectedPersona(p: Persona) {
  return `<div class="selected-persona">
    <button class="selected-main" data-detail="${p.id}" aria-label="${esc(nameOf(p))} 상세 정보">
      ${personaPortrait(p,true)}<span><strong>${esc(nameOf(p))}</strong><small>${esc(p.nameEn)} · ${esc(arcanaName(p.arcanaId))} · Lv. ${p.baseLevel}</small></span>
    </button>
    <button class="icon-button ${goals.has(p.id)?'saved':''}" data-goal="${p.id}" title="목표 목록 ${goals.has(p.id)?'에서 제거':'에 저장'}" aria-label="목표 목록 ${goals.has(p.id)?'에서 제거':'에 저장'}">${icon(goals.has(p.id)?'check':'bookmark',19)}</button>
  </div>`
}
function searchPanel() {
  const p = byId.get(selections.target)!
  return `<section class="panel controls"><div class="panel-heading"><h2>검색 조건</h2></div>
  <div class="segmented" role="group" aria-label="검색 방식"><button data-mode="target" aria-pressed="${mode==='target'}" class="${mode==='target'?'chosen':''}">결과로 검색</button><button data-mode="pair" aria-pressed="${mode==='pair'}" class="${mode==='pair'?'chosen':''}">재료로 검색</button></div>
  ${mode==='target' ? picker('target','목표 페르소나') : picker('first','첫 번째 재료')+
    `<label class="check-row pair-all"><input type="checkbox" id="pair-all" ${pairAll?'checked':''}> 두 번째 재료 전체 검색</label>`+
    (pairAll?'':picker('second','두 번째 재료'))+'<div id="level-controls">'+levelControls()+'</div>'}
  ${mode==='target' ? selectedPersona(p) : ''}
  ${mode==='target' ? ingredientFilters() : ''}
  ${settings()}<button class="primary" id="search-recipes">${icon('search',18)} ${mode==='target'?'레시피 검색':'합체 결과 확인'} ${icon('arrow',18)}</button></section>`
}
function levelControls() {
  const a=byId.get(selections.first)!, b=byId.get(selections.second)!
  if(pairAll && a.treasureDemon) return '<p class="hint">후보 재료의 기본 레벨로 보마 합체를 계산합니다.</p>'
  if(!pairAll && a.treasureDemon === b.treasureDemon) return ''
  const normal=pairAll?a:a.treasureDemon?b:a
  return `<div class="level-control"><label for="current-level">${esc(nameOf(normal))} 현재 레벨</label>
    <input type="number" id="current-level" min="${normal.baseLevel}" max="99" value="${currentLevels[normal.id] ?? normal.baseLevel}" data-level-id="${normal.id}">
    <small>기본 Lv. ${normal.baseLevel} · 보마 합체에 적용</small></div>`
}
function ingredientFilters() {
  return `<details class="dlc-settings ingredient-settings" ${filters.skill.selected||filters.trait.selected?'open':''}>
    <summary><span>${icon('sliders',17)} 재료 스킬·특성 필터</span>${icon('chevron',15)}</summary>
    <div class="ingredient-filters">
    ${picker('skill','재료의 습득 스킬')}
    ${picker('trait','재료 특성')}
    <p>재료의 습득 스킬과 특성을 기준으로 찾습니다. 보마는 계승 후보 특성도 포함합니다.</p></div></details>`
}
function recipePersona(p: Persona) {
  return `<button class="ingredient" data-detail="${p.id}">${personaPortrait(p)}<span><strong>${esc(nameOf(p))}</strong><small>${esc(arcanaName(p.arcanaId))} · Lv. ${p.baseLevel}</small></span></button>`
}
function displayIngredients(items: Persona[]) {
  return items.length===2 && items[0].treasureDemon && !items[1].treasureDemon
    ? [items[1],items[0]] : items
}
function recipeCard(r: Recipe, i: number) {
  const isTreasure = r.ingredients.some(p=>p.treasureDemon)
  const label = isTreasure ? '보마 합체' : r.ingredients.length>2 || r.result.specialFusion ? '특수 합체' : '일반 합체'
  return `<article class="recipe ${r.ingredients.length > 2 ? 'multi-fusion' : ''} ${isTreasure?'treasure-recipe':''}"><div class="recipe-top"><span class="recipe-tag"><span></span>${label}</span><span class="recipe-number">#${String(i+1).padStart(2,'0')}</span></div>
  <div class="ingredients" data-count="${r.ingredients.length}">${displayIngredients(r.ingredients).map(recipePersona).join(`<span class="join">+</span>`)}</div></article>`
}
function matchingRecipes() {
  const q=normalizeSearch(recipeQuery)
  return results.map((r,i)=>({r,i})).filter(({r})=>!q || r.ingredients.some(p=>
    [nameOf(p),p.nameEn,arcanaName(p.arcanaId)].some(n=>normalizeSearch(n).includes(q))))
    .sort((a,b)=>{
      const direction=recipeOrder==='asc'?1:-1
      const total=(r: Recipe)=>r.ingredients.reduce((sum,p)=>sum+p.baseLevel,0)
      return ((a.r.result.baseLevel-b.r.result.baseLevel) || (total(a.r)-total(b.r))) * direction || a.i-b.i
    })
}
function recipeTabs() {
  const matches=matchingRecipes()
  const treasure=matches.filter(({r})=>r.ingredients.some(p=>p.treasureDemon)).length
  return `<div class="recipe-tabs" role="tablist" aria-label="합체 유형">
    <button id="tab-normal" role="tab" data-recipe-tab="normal" aria-controls="recipe-groups" aria-selected="${recipeTab==='normal'}" tabindex="${recipeTab==='normal'?0:-1}">일반·특수 합체 <span>${matches.length-treasure}</span></button>
    <button id="tab-treasure" role="tab" data-recipe-tab="treasure" aria-controls="recipe-groups" aria-selected="${recipeTab==='treasure'}" tabindex="${recipeTab==='treasure'?0:-1}">보마 합체 <span>${treasure}</span></button>
  </div>`
}
function recipeListContent() {
  const treasure=recipeTab==='treasure'
  const entries=matchingRecipes().filter(({r})=>r.ingredients.some(p=>p.treasureDemon)===treasure)
  const visible=treasure?treasureLimit:limit
  if(!entries.length) {
    const p=byId.get(searched.target)!
    return `<div class="empty">${recipeQuery?'검색 조건에 맞는 레시피가 없습니다.':treasure?'보마 합체 레시피가 없습니다.':'합체 레시피가 없습니다.'}${!recipeQuery&&p.treasureDemon?' 보마는 합체 결과로 만들 수 없습니다.':''}</div>`
  }
  return `<div class="recipe-list">${entries.slice(0,visible).map(({r,i})=>recipeCard(r,i)).join('')}</div>
    ${entries.length>visible?`<button class="more" data-more-group="${recipeTab}">레시피 더 보기 ${icon('chevron',17)} <small>${visible} / ${entries.length}</small></button>`:''}`
}
function refreshRecipeList(resetScroll=false) {
  const el=document.querySelector<HTMLElement>('#recipe-groups')
  const tabs=document.querySelector('.recipe-tabs')
  if(tabs) tabs.outerHTML=recipeTabs()
  if(el) {
    el.innerHTML=recipeListContent()
    el.setAttribute('aria-labelledby','tab-'+recipeTab)
    if(resetScroll) el.scrollTop=0
  }
}
function matchingPairs() {
  const q=normalizeSearch(pairQuery)
  return pairCandidates.filter(({second,result})=>!q || [nameOf(result),result.nameEn,nameOf(second),second.nameEn]
    .some(n=>normalizeSearch(n).includes(q)))
    .sort((a,b)=>(a.result.baseLevel-b.result.baseLevel)*(pairOrder==='asc'?1:-1) ||
      a.result.nameEn.localeCompare(b.result.nameEn) || a.second.baseLevel-b.second.baseLevel)
}
function pairTabs() {
  const matches=matchingPairs(), treasure=matches.filter(x=>x.second.treasureDemon || byId.get(searched.first)!.treasureDemon).length
  return `<div class="recipe-tabs" role="tablist" aria-label="합체 유형">
    <button id="pair-tab-normal" role="tab" data-pair-tab="normal" aria-controls="pair-list" aria-selected="${pairTab==='normal'}" tabindex="${pairTab==='normal'?0:-1}">일반·특수 합체 <span>${matches.length-treasure}</span></button>
    <button id="pair-tab-treasure" role="tab" data-pair-tab="treasure" aria-controls="pair-list" aria-selected="${pairTab==='treasure'}" tabindex="${pairTab==='treasure'?0:-1}">보마 합체 <span>${treasure}</span></button>
  </div>`
}
function pairListContent() {
  const first=byId.get(searched.first)!
  const entries=matchingPairs().filter(x=>(first.treasureDemon || x.second.treasureDemon)===(pairTab==='treasure'))
  if(!entries.length) return '<div class="empty">표시할 합체 결과가 없습니다.</div>'
  return `<div class="recipe-list">${entries.slice(0,pairVisible).map(({second,result})=>`
    <article class="recipe ${pairTab==='treasure'?'treasure-recipe':''}">
      <div class="recipe-top"><span class="recipe-tag"><span></span>합체 결과</span></div>
      <button class="pair-result-main" data-detail="${result.id}">
        ${personaPortrait(result,true)}<span><small>합체 결과</small><strong>${esc(nameOf(result))}</strong><small>${esc(arcanaName(result.arcanaId))} · Lv. ${result.baseLevel}</small></span>
      </button>
      <div class="pair-materials"><span class="pair-material-label">재료</span>
        ${displayIngredients([first,second]).map(p=>{
          const level=p===first ? currentLevels[p.id] ?? p.baseLevel : p.baseLevel
          return `<button data-detail="${p.id}">${esc(nameOf(p))} <small>Lv. ${level}</small></button>`
        }).join('<span class="join">+</span>')}
      </div>
    </article>`).join('')}</div>
    ${entries.length>pairVisible?`<button class="more" id="pair-more">결과 더 보기 ${icon('chevron',17)} <small>${pairVisible} / ${entries.length}</small></button>`:''}`
}
function refreshPairList(resetScroll=false) {
  const tabs=document.querySelector('.pair-browser .recipe-tabs')
  if(tabs) tabs.outerHTML=pairTabs()
  const list=document.querySelector<HTMLElement>('#pair-list')
  if(list) {
    list.innerHTML=pairListContent()
    list.setAttribute('aria-labelledby','pair-tab-'+pairTab)
    if(resetScroll) list.scrollTop=0
  }
}
function pairBrowser() {
  return `<section class="results pair-browser"><div class="section-head"><div><h2>합체 결과 탐색 <span class="count">${pairCandidates.length}</span></h2></div></div>
    <p class="pair-description">첫 번째 재료 ${esc(nameOf(byId.get(searched.first)!))} 기준입니다. 결과와 두 번째 재료를 검색할 수 있습니다.</p>
    <div class="pair-tools"><div class="input-wrap">${icon('search',18)}<input id="pair-search" aria-label="합체 결과 또는 재료 검색" placeholder="결과·재료 페르소나 검색" value="${esc(pairQuery)}"></div>
      <select id="pair-order" aria-label="결과 레벨 정렬"><option value="asc" ${pairOrder==='asc'?'selected':''}>레벨 낮은 순</option><option value="desc" ${pairOrder==='desc'?'selected':''}>레벨 높은 순</option></select></div>
    ${pairTabs()}<div id="pair-list" class="recipe-scroll" role="tabpanel" tabindex="0" aria-labelledby="pair-tab-${pairTab}">${pairListContent()}</div>
    <p class="hint">보마 합체는 지정한 현재 레벨을 적용합니다. 후보 재료의 레벨은 기본 레벨을 사용합니다.</p></section>`
}
function fusionResults() {
  if (mode==='pair' && pairAll) return pairBrowser()
  if (mode==='pair') {
    const a=byId.get(searched.first)!, b=byId.get(searched.second)!
    return `<section class="results"><div class="section-head"><div><h2>합체 결과</h2></div></div>
    <div class="recipe pair-output">${recipeCard({ingredients:[a,b],result:pairResult || a},0)}
    <div class="pair-answer">${icon('arrow')} ${pairResult ? recipePersona(pairResult) : '이 조합은 합체할 수 없습니다.'}</div></div>
    <p class="hint">보마 합체는 일반 재료의 현재 레벨을 기준으로 계산합니다.</p></section>`
  }
  return `<section class="results"><div class="section-head"><div><h2>${esc(nameOf(byId.get(searched.target)!))} 합체 레시피 <span class="count">${results.length}</span></h2></div>
  </div>
  <div class="pair-tools"><div class="input-wrap">${icon('search',18)}<input id="recipe-search" aria-label="레시피 재료 검색" placeholder="레시피 재료 페르소나 검색" value="${esc(recipeQuery)}"></div>
    <select id="recipe-order" aria-label="결과 레벨 정렬"><option value="asc" ${recipeOrder==='asc'?'selected':''}>결과 레벨 낮은 순</option><option value="desc" ${recipeOrder==='desc'?'selected':''}>결과 레벨 높은 순</option></select></div>
  <p class="hint recipe-sort-hint">결과 레벨이 같으면 재료 레벨 합계로 정렬합니다.</p>
  ${recipeTabs()}
  <div id="recipe-groups" class="recipe-scroll" role="tabpanel" tabindex="0" aria-labelledby="tab-${recipeTab}">${recipeListContent()}</div>
  <p class="hint">${icon('spark',15)} 기본 레벨 기준이며 보마 합체는 실제 레벨에 따라 달라질 수 있습니다.</p></section>`
}
function fusionPage() {
  return `${hero()}<div class="workspace">${searchPanel()}${fusionResults()}</div>`
}
function libraryPage() {
  const isGoals = page==='goals'
  if(isGoals && goalsView==='recipes') return savedRecipesPage(savedRecipes,enabled,comparedRecipes,savedTargetFilter)
  return `<section class="library"><div class="library-title"><span class="kicker">${isGoals?'SAVED GOALS':'PERSONA COMPENDIUM'}</span><h1>${isGoals?'목표 목록':'전서 탐색'}</h1>
  <p>${isGoals?'만들고 싶은 페르소나를 이 브라우저에 저장합니다.':'페르소나의 기본 정보, 스킬과 특성을 찾아보세요.'}</p></div>
  ${isGoals?`<div class="recipe-tabs"><button data-goals-view="personas" aria-selected="true">목표 페르소나</button><button data-goals-view="recipes">저장한 레시피 · ${savedRecipes.length}</button></div>`:''}
  <div class="library-filters"><select id="field" aria-label="검색 기준">${[['name','이름'],['skill','스킬'],['trait','특성']].map(([v,l])=>`<option value="${v}" ${filterField===v?'selected':''}>${l}</option>`).join('')}</select>
  <div class="input-wrap">${icon('search',18)}<input id="library-search" placeholder="한글 또는 영문 이름 검색" value="${esc(filterText)}"></div>
  ${isGoals ? '' : `<select id="category-filter" aria-label="페르소나 분류"><option value="">전체 분류</option><option value="treasure" ${filterCategory==='treasure'?'selected':''}>보마</option><option value="dlc" ${filterCategory==='dlc'?'selected':''}>DLC</option></select>`}
  <select id="arcana-filter" aria-label="아르카나 필터"><option value="">모든 아르카나</option>${Object.entries(arcanaNames).map(([k,v])=>`<option value="${k}" ${filterArcana===k?'selected':''}>${v}</option>`).join('')}</select></div>
  <div id="library-content"></div></section>`
}
function libraryContent() {
  const q=normalizeSearch(filterText)
  const list=personas.filter(p=> (page==='goals'?goals.has(p.id):filterCategory==='dlc'?!!p.dlcGroupId:available(p,enabled)) &&
    (!filterCategory || (filterCategory==='treasure' && p.treasureDemon) || (filterCategory==='dlc' && !!p.dlcGroupId)) && (!filterArcana||p.arcanaId===filterArcana) &&
    (!q || (filterField==='name' ? [nameOf(p),p.nameEn,arcanaName(p.arcanaId)] : filterField==='skill' ? p.skills.flatMap(s=>[skillName(s.skillId),skills.get(s.skillId)||s.skillId]) : [p.traitId||'',...(p.inheritanceTraitIds||[])].flatMap(id=>[traitName(id),traits.get(id)||''])).some(s=>normalizeSearch(s).includes(q))))
    .sort((a,b)=>a.baseLevel-b.baseLevel)
  const el=document.querySelector('#library-content')
  if (!el) return
  const linkedSkills = new Set(personas.flatMap(p=>p.skills.map(s=>s.skillId)))
  const unlinked = (filterField==='skill' || filterField==='name') && q && page==='compendium' ? Array.from(skillInfo.values()).filter(s=>
    !linkedSkills.has(s.id) && [s.nameEn,skillName(s.id)].some(n=>filterField==='name'?normalizeSearch(n)===q:normalizeSearch(n).includes(q))) : []
  const unlinkedHtml = unlinked.length ? `<div class="library-count">전서에 연결되지 않은 스킬</div>
    <div class="skill-list">${unlinked.map(s=>`<span>${abilityButton('skill',s.id)} <small>${esc(s.nameEn)}${s.uniqueToName?' · '+esc(s.uniqueToName)+' 전용':''}${externalSkillSources.get(s.id)==='Network Fusion'?' · 네트워크 합체':''}</small>${skillCardBadge(s.id)}</span>`).join('')}</div>` : ''
  el.innerHTML=`<div class="library-count">페르소나 <b>${list.length}</b></div><div class="library-grid ${page==='goals'?'goal-list':''}">${list.map(p=>`<article class="library-card">
    <button class="library-main" data-detail="${p.id}">${personaPortrait(p,true)}<span><strong>${esc(nameOf(p))}</strong><small>${esc(p.nameEn)}</small><em>${esc(arcanaName(p.arcanaId))} · Lv. ${p.baseLevel}${p.dlcGroupId?' · DLC':''}</em></span></button>
    <button class="icon-button ${goals.has(p.id)?'saved':''}" data-goal="${p.id}" aria-label="목표 목록 ${goals.has(p.id)?'에서 제거':'에 저장'}">${icon(goals.has(p.id)?'check':'bookmark',18)}</button>${page==='goals'?`${goalProgressHtml(p,goalBuilds[p.id],savedRecipes,enabled)}<div class="goal-actions">
      <button class="goal-config" data-config-goal="${p.id}" aria-label="${esc(nameOf(p))} 목표 스킬·특성 설정 및 추천">목표 설정 및 추천</button>
      ${primaryRecipe(savedRecipes,p.id)?`<button data-goal-recipes="${p.id}">저장 레시피 보기</button>`:''}
    </div>`:''}</article>`).join('')||(unlinked.length?'':'<div class="empty">표시할 페르소나가 없습니다.</div>')}</div>`+unlinkedHtml
}
function render() {
  closePicker()
  document.querySelector('#app')!.innerHTML = `${header()}<main class="container">${page==='fusion'?fusionPage():page==='inventory'?inventoryPage(inventory):libraryPage()}</main>
  <footer class="footer"><span>ARCANA LAB <b>/</b> P5R</span><span>팬 제작 도구 · 한국어 이름 및 합체 데이터 검토 중</span></footer><dialog id="detail-dialog"></dialog><div id="toast" role="status"></div>`
  if(page==='compendium' || page==='goals') libraryContent()
}
function calculate() {
  searched={...selections}; limit=10; treasureLimit=10; recipeQuery=''; recipeTab='normal'
  if(mode==='target') results=recipesFor(byId.get(searched.target)!,enabled).filter(r =>
    (!filters.skill.selected || r.ingredients.some(p=>p.skills.some(s=>s.skillId===filters.skill.selected))) &&
    (!filters.trait.selected || r.ingredients.some(p=>p.traitId===filters.trait.selected || p.inheritanceTraitIds?.includes(filters.trait.selected))))
  else if(pairAll) {
    const first=byId.get(searched.first)!
    pairCandidates=[]
    for(const second of personas) {
      if(second.id===first.id || !available(second,enabled)) continue
      const result=fuse(first,second,enabled,currentLevels)
      if(result) pairCandidates.push({second,result})
    }
    pairQuery=''; pairVisible=10; pairTab=first.treasureDemon?'treasure':'normal'
  } else pairResult=fuse(byId.get(searched.first)!,byId.get(searched.second)!,enabled,currentLevels)
}
function toast(message: string) {
  const el=document.querySelector<HTMLElement>('#toast')
  if(!el) return
  el.textContent=message; el.classList.add('visible')
  window.clearTimeout(toastTimer); toastTimer=window.setTimeout(()=>el.classList.remove('visible'),2200)
}
function closePicker() {
  if(openPicker) {
    const input=document.querySelector<HTMLInputElement>('#pick-'+openPicker)
    if(input) { input.value=pickerValue(openPicker); input.setAttribute('aria-expanded','false'); input.removeAttribute('aria-activedescendant') }
    const list=document.querySelector<HTMLElement>('#options-'+openPicker); if(list) list.hidden=true
  }
  openPicker=''; activeOption=-1
}
function pickerTerms(p: Persona, field: 'name'|'skill'|'trait') {
  if(field==='skill') return p.skills.flatMap(s=>[skillName(s.skillId),skills.get(s.skillId)||s.skillId])
  if(field==='trait') return [p.traitId||'',...(p.inheritanceTraitIds||[])].flatMap(id=>[traitName(id),traits.get(id)||id])
  return [nameOf(p),p.nameEn,arcanaName(p.arcanaId)]
}
function targetMatch(p: Persona, query: string) {
  for(const [rank,field,label] of [[0,'name','이름'],[1,'skill','스킬'],[2,'trait','특성']] as const) {
    const term=pickerTerms(p,field).find(s=>normalizeSearch(s).includes(query))
    if(term) return {rank,label:label+' · '+term}
  }
  return undefined
}
function showOptions(key: string, query: string) {
  if(openPicker && openPicker!==key && !commitPicker()) closePicker()
  openPicker=key; currentQuery=query; activeOption=-1
  const list=document.querySelector<HTMLElement>('#options-'+key)!
  const q=normalizeSearch(query)
  const filter=getFilter(key)
  if(filter) {
    const matches=filter.items.filter(item=>item.terms.some(term=>term.includes(q)))
    if(q) matches.sort((a,b)=>Number(b.terms.includes(q))-Number(a.terms.includes(q)))
    const reset=`<button type="button" tabindex="-1" role="option" id="${key}-all" data-pick="">전체 ${filter.label}</button>`
    list.innerHTML=(!q?reset:'')+matches.map(({id,name,en})=>
      `<button type="button" tabindex="-1" role="option" id="${key}-${esc(id)}" data-pick="${esc(id)}"><span>${esc(name)}</span><small>${esc(en)}</small></button>`
    ).join('') || '<div class="no-options">검색 결과가 없습니다.</div>'
    const input=document.querySelector<HTMLInputElement>('#pick-'+key)!
    const rect=input.getBoundingClientRect()
    const below=window.innerHeight-rect.bottom
    const above=below<300 && rect.top>below
    list.classList.toggle('opens-up',above)
    list.style.maxHeight=Math.max(80,Math.min(290,(above?rect.top:below)-18))+'px'
    list.hidden=false
    list.scrollTop=0
    input.removeAttribute('aria-activedescendant')
    input.setAttribute('aria-expanded','true')
    return
  }
  const matches=personas.filter(p=>available(p,enabled)).map(p=>({
    p, match:!q?{rank:0,label:''}:key==='target'?targetMatch(p,q):
      pickerTerms(p,'name').some(s=>normalizeSearch(s).includes(q))?{rank:0,label:''}:undefined
  })).filter(x=>x.match!==undefined).sort((a,b)=>(a.match!.rank-b.match!.rank) || nameOf(a.p).localeCompare(nameOf(b.p),'ko'))
  list.innerHTML=matches.slice(0,60).map(({p,match})=>
    `<button type="button" role="option" data-pick="${p.id}">${personaPortrait(p)}<span>${esc(nameOf(p))}<small>${match?.label?esc(match.label)+' · ':''}${esc(p.nameEn)} · Lv. ${p.baseLevel}</small></span></button>`
  ).join('') || `<div class="no-options">검색 결과가 없습니다.${key==='target' && q && [...externalSkillSources.keys()].some(id=>[skillName(id),skills.get(id)||id].some(n=>normalizeSearch(n).includes(q)))?' 네트워크 합체로 별도 획득하는 스킬은 기본 습득 페르소나가 없습니다.':''}</div>`
  if(matches.length>60) list.insertAdjacentHTML('beforeend','<div class="no-options">이름을 입력해 결과를 좁혀 주세요.</div>')
  list.hidden=false; document.querySelector('#pick-'+key)?.setAttribute('aria-expanded','true')
}
function choose(id: string) {
  const filter=getFilter(openPicker)
  if(filter) {
    filter.selected=id
    closePicker()
    return
  }
  if(!openPicker || !byId.has(id)) return
  const key=openPicker; selections[key]=id; closePicker()
  const levels=document.querySelector('#level-controls')
  if(levels) levels.innerHTML=levelControls()
  if(key==='target') {
    const p=byId.get(id)!; const summary=document.querySelector('.selected-persona')
    if(summary) summary.outerHTML=selectedPersona(p)
  }
}
function commitPicker() {
  if(!openPicker) return true
  const input=document.querySelector<HTMLInputElement>('#pick-'+openPicker)
  const q=normalizeSearch(input?.value || '')
  const filter=getFilter(openPicker)
  if(filter) {
    if(!q) { choose(''); return true }
    const matches=filter.items.filter(item=>item.terms.includes(q))
    if(matches.length===1) { choose(matches[0].id); return true }
    toast('목록에서 '+filter.label+' 항목을 선택해 주세요.')
    return false
  }
  const selected=byId.get(selections[openPicker])!
  if(q===normalizeSearch(nameOf(selected)) || q===normalizeSearch(selected.nameEn)) { closePicker(); return true }
  const matches=personas.filter(p=>available(p,enabled) && q &&
    (['name',...(openPicker==='target'?['skill','trait']:[]) ] as ('name'|'skill'|'trait')[])
      .some(field=>pickerTerms(p,field).some(n=>normalizeSearch(n)===q)))
  if(matches.length===1) { choose(matches[0].id); return true }
  toast('검색창에서 페르소나를 선택해 주세요.'); return false
}
function detail(id: string) {
  const p=byId.get(id); const dialog=document.querySelector<HTMLDialogElement>('#detail-dialog')
  if(!p||!dialog) return
  lastFocus=document.activeElement as HTMLElement
  const statNames: Record<string,string>={strength:'힘',magic:'마',endurance:'내',agility:'속',luck:'운'}
  dialog.innerHTML=`<div class="dialog-content"><button class="dialog-close icon-button" id="close-dialog" aria-label="닫기">${icon('close')}</button>
  <span class="kicker">PERSONA DETAILS</span><div class="detail-title">${detailCard(p)}<div><h2>${esc(nameOf(p))}</h2><small>${esc(p.nameEn)} · ${esc(arcanaName(p.arcanaId))} · Lv. ${p.baseLevel}</small></div></div>
  <button type="button" class="persona-art" aria-expanded="false">
    <span class="art-viewport"><img src="${personaImage(p)}" alt="${esc(nameOf(p))} 전신 이미지"></span>
    <span class="art-label">확대</span>
  </button>
  <h3>기본 능력치</h3><div class="stat-grid">${Object.entries(p.stats).map(([k,v])=>`<span>${statNames[k]||k} <b>${v}</b></span>`).join('')}</div>
  <h3>속성 내성</h3>${affinityGrid(p)}
  <h3>기본 특성</h3><p>${p.traitId?abilityButton('trait',p.traitId):'정보 없음'}</p>${p.inheritanceTraitIds?.length ? `<h3>계승 후보 특성</h3><p>${p.inheritanceTraitIds.map(id=>abilityButton('trait',id)).join(' · ')}</p>` : ''}<h3>습득 스킬</h3>
  <div class="skill-list">${p.skills.map(s=>`<span title="${esc(skills.get(s.skillId)||s.skillId)}">${abilityButton('skill',s.skillId)} <small>${s.initial?'초기':s.learnLevel?'Lv. '+s.learnLevel:'—'}</small>${skillCardBadge(s.skillId)}</span>`).join('')}</div>
  <button class="primary" data-goal="${p.id}">${icon(goals.has(p.id)?'check':'bookmark',18)} ${goals.has(p.id)?'목표 목록에서 제거':'목표 목록에 저장'}</button>
  <button class="more" data-register-inventory="${p.id}">보유 페르소나로 등록</button>
  <button class="more" data-config-goal="${p.id}">목표 스킬·특성 설정</button>
  <button class="more" data-find="${p.id}">이 페르소나 합체 검색 ${icon('arrow',17)}</button></div>`
  const art = dialog.querySelector<HTMLButtonElement>('.persona-art')!
  art.onclick = () => {
    const expand = art.getAttribute('aria-expanded') !== 'true'
    art.setAttribute('aria-expanded', String(expand))
    const viewport = art.querySelector<HTMLElement>('.art-viewport')!
    viewport.scrollLeft = (viewport.scrollWidth - viewport.clientWidth) / 2
    art.querySelector('.art-label')!.textContent = expand ? '축소' : '확대'
  }
  dialog.showModal()
  dialog.addEventListener('close',()=>lastFocus?.focus(),{once:true})
}
function navigate(p: Page) { page=p; filterText=''; filterArcana=''; filterField='name'; filterCategory=''; render(); window.scrollTo({top:0}) }

document.addEventListener('click',e=>{
  const el=(e.target as HTMLElement).closest<HTMLElement>('button, summary, .picker')
  if(!el) { closePicker(); return }
  if(el.dataset.abilityId && (el.dataset.abilityKind==='skill'||el.dataset.abilityKind==='trait')) {
    showAbilityInfo(el.dataset.abilityKind,el.dataset.abilityId); return
  }
  if(el.dataset.skillCard) { showSkillCard(el.dataset.skillCard); return }
  if(el.dataset.pick!==undefined) { choose(el.dataset.pick); return }
  if(el.dataset.page) { navigate(el.dataset.page as Page); return }
  if(el.hasAttribute('data-add-inventory')) { editInventory(); return }
  if(el.dataset.recipeInventory) {
    const recipe=savedRecipes.find(r=>r.id===el.dataset.recipeInventory)
    const result=recipe && inventoryFromRecipe(recipe,enabled)
    if(result) openInventoryEditor(result.entry,undefined,saveInventory,{omitted:result.omitted})
    else toast('현재 합체 조건을 확인해 주세요.')
    return
  }
  if(el.dataset.registerInventory) {
    document.querySelector<HTMLDialogElement>('#detail-dialog')?.close()
    editInventory(undefined,el.dataset.registerInventory); return
  }
  if(el.dataset.editInventory) { editInventory(el.dataset.editInventory); return }
  if(el.dataset.deleteInventory) {
    if(confirm('이 보유 기록을 삭제할까요?')) {
      inventory=inventory.filter(e=>e.id!==el.dataset.deleteInventory); persistInventory(); render()
    }
    return
  }
  if(el.hasAttribute('data-export-inventory')) { exportInventory(inventory); return }
  if(el.dataset.goalsView) {
    goalsView=el.dataset.goalsView==='recipes'?'recipes':'personas'
    savedTargetFilter=''; comparedRecipes.clear()
    render(); return
  }
  if(el.dataset.goalRecipes) {
    goalsView='recipes'; savedTargetFilter=el.dataset.goalRecipes; comparedRecipes.clear()
    render(); window.scrollTo(0,0); return
  }
  if(el.dataset.primaryRecipe) {
    const selected=savedRecipes.find(r=>r.id===el.dataset.primaryRecipe)
    if(selected) {
      savedRecipes.filter(r=>r.targetId===selected.targetId).forEach(r=>r.primary=r.id===selected.id)
      persistRecipes(); const top=window.scrollY; render(); window.scrollTo(0,top)
    }
    return
  }
  if(el.dataset.deleteRecipe) {
    if(!confirm('저장한 레시피를 삭제할까요?')) return
    savedRecipes=savedRecipes.filter(r=>r.id!==el.dataset.deleteRecipe)
    comparedRecipes.delete(el.dataset.deleteRecipe); persistRecipes(); render(); return
  }
  if(el.dataset.removeCompare) {
    const buttons=Array.from(document.querySelectorAll('[data-remove-compare]'))
    const next=Math.max(0,Math.min(buttons.indexOf(el),buttons.length-2))
    comparedRecipes.delete(el.dataset.removeCompare)
    render()
    const focus=document.querySelectorAll<HTMLButtonElement>('[data-remove-compare]')[next] ??
      document.querySelector<HTMLSelectElement>('#saved-target-filter')
    focus?.focus({preventScroll:true})
    focus?.scrollIntoView({block:'nearest'})
    return
  }
  if(el.hasAttribute('data-clear-compare')) {
    comparedRecipes.clear()
    render()
    document.querySelector<HTMLSelectElement>('#saved-target-filter')?.focus()
    return
  }
  if(el.dataset.mode) { mode=el.dataset.mode as typeof mode; calculate(); render(); return }
  if(el.dataset.configGoal) {
    const id=el.dataset.configGoal, p=byId.get(id)
    if(p) {
      const detailDialog=document.querySelector<HTMLDialogElement>('#detail-dialog')
      if(detailDialog?.open) detailDialog.close()
      openGoalEditor(p,goalBuilds[id],new Set(enabled),build=>{
        goalBuilds[id]=build; writeStore('arcana-lab-goal-builds-v1',goalBuilds)
        if(!goals.has(id)) {
          goals.add(id); writeStore('arcana-lab-goals-v1',[...goals])
        }
        render()
      },detail,(rec,build,step)=>{
        const entry=makeSavedRecipe(id,rec,build,step)
        if(isDuplicateRecipe(savedRecipes,entry)) return false
        const previous=primaryRecipe(savedRecipes,id)
        if(previous) previous.primary=true
        entry.primary=!previous
        savedRecipes.push(entry); persistRecipes()
        if(!goals.has(id)) {
          goals.add(id); goalBuilds[id]=build
          writeStore('arcana-lab-goals-v1',[...goals]); writeStore('arcana-lab-goal-builds-v1',goalBuilds)
        }
        render()
        return true
      },inventory)
    }
    return
  }
  if(el.dataset.goal) {
    const id=el.dataset.goal
    if(goals.has(id)) {
      goals.delete(id); delete goalBuilds[id]; writeStore('arcana-lab-goal-builds-v1',goalBuilds)
    } else if(byId.has(id)) goals.add(id)
    writeStore('arcana-lab-goals-v1',[...goals])
    const dialog=document.querySelector<HTMLDialogElement>('#detail-dialog')
    if(dialog?.open) { dialog.close(); render(); detail(id) } else render()
    toast(goals.has(id)?'목표 목록에 저장했습니다.':'목표 목록에서 제거했습니다.'); return
  }
  if(el.dataset.detail) { detail(el.dataset.detail); return }
  if(el.dataset.find) {
    const p=byId.get(el.dataset.find)!
    document.querySelector<HTMLDialogElement>('#detail-dialog')?.close()
    if(p.dlcGroupId) { enabled.add(p.dlcGroupId); writeStore('arcana-lab-dlc-v1',[...enabled]) }
    selections.target=p.id; mode='target'; calculate(); navigate('fusion'); return
  }
  if(el.id==='close-dialog') { document.querySelector<HTMLDialogElement>('#detail-dialog')?.close(); return }
  if(el.id==='search-recipes') { if(!commitPicker()) return; calculate(); render(); return }
  if(el.dataset.pairSelect) {
    selections.first=searched.first; selections.second=el.dataset.pairSelect; pairAll=false
    calculate(); render(); return
  }
  if(el.dataset.pairTab) {
    pairTab=el.dataset.pairTab as typeof pairTab; pairVisible=10; refreshPairList(true)
    document.querySelector<HTMLElement>('#pair-tab-'+pairTab)?.focus({preventScroll:true}); return
  }
  if(el.id==='pair-more') { pairVisible+=10; refreshPairList(); return }
  if(el.dataset.recipeTab) {
    recipeTab=el.dataset.recipeTab as typeof recipeTab
    refreshRecipeList(true)
    document.querySelector<HTMLElement>('#tab-'+recipeTab)?.focus({preventScroll:true})
    return
  }
  if(el.dataset.moreGroup) {
    if(el.dataset.moreGroup==='treasure') treasureLimit+=10; else limit+=10
    refreshRecipeList(); return
  }
  if(el.id==='more') { limit+=10; render(); return }
  const pickerEl=el.closest<HTMLElement>('[data-picker]')
  if(pickerEl && (e.target as HTMLElement).closest('.input-wrap')) {
    const key=pickerEl.dataset.picker!; const input=document.querySelector<HTMLInputElement>('#pick-'+key)!
    input.focus(); input.select(); if(openPicker!==key) showOptions(key,'')
  } else if(!pickerEl) closePicker()
})
document.addEventListener('focusin',e=>{
  const el=e.target as HTMLInputElement
  if(el.id.startsWith('pick-')) { const key=el.id.slice(5); el.select(); showOptions(key,'') }
})
document.addEventListener('input',e=>{
  const el=e.target as HTMLInputElement
  if(el.id.startsWith('pick-')) showOptions(el.id.slice(5),el.value)
  if(el.id==='library-search') { filterText=el.value; libraryContent() }
  if(el.id==='inventory-search') {
    const cards=document.querySelector('#inventory-cards')
    if(cards) cards.innerHTML=inventoryCards(inventory,el.value)
  }
  if(el.id==='pair-search') { pairQuery=el.value; pairVisible=10; refreshPairList(true) }
  if(el.id==='recipe-search') {
    recipeQuery=el.value; limit=10; treasureLimit=10; refreshRecipeList(true)
  }
})
document.addEventListener('keydown',e=>{
  const pairTabButton=(e.target as HTMLElement).closest<HTMLElement>('[data-pair-tab]')
  if(pairTabButton && ['ArrowLeft','ArrowRight','Home','End'].includes(e.key)) {
    e.preventDefault()
    pairTab=e.key==='Home'?'normal':e.key==='End'?'treasure':pairTab==='normal'?'treasure':'normal'
    pairVisible=10; refreshPairList(true)
    document.querySelector<HTMLElement>('#pair-tab-'+pairTab)?.focus({preventScroll:true}); return
  }
  const tab=(e.target as HTMLElement).closest<HTMLElement>('[data-recipe-tab]')
  if(tab && ['ArrowLeft','ArrowRight','Home','End'].includes(e.key)) {
    e.preventDefault()
    recipeTab=e.key==='Home'?'normal':e.key==='End'?'treasure':recipeTab==='normal'?'treasure':'normal'
    refreshRecipeList(true)
    document.querySelector<HTMLElement>('#tab-'+recipeTab)?.focus({preventScroll:true})
    return
  }
  if(e.isComposing) return
  if(!openPicker || (e.target as HTMLElement).id!=='pick-'+openPicker) return
  if(e.key==='Tab' && getFilter(openPicker)) {
    if(!commitPicker()) closePicker()
    return
  }
  const options=Array.from(document.querySelectorAll<HTMLButtonElement>('#options-'+openPicker+' [data-pick]'))
  if(e.key==='Escape') { closePicker(); e.preventDefault() }
  if(e.key==='ArrowDown'||e.key==='ArrowUp') {
    e.preventDefault(); if(!options.length) return
    activeOption=activeOption<0?(e.key==='ArrowDown'?0:options.length-1):(activeOption+(e.key==='ArrowDown'?1:-1)+options.length)%options.length
    options.forEach((o,i)=>o.classList.toggle('highlight',i===activeOption))
    if(options[activeOption].id) (e.target as HTMLElement).setAttribute('aria-activedescendant',options[activeOption].id)
    options[activeOption].scrollIntoView({block:'nearest'})
  }
  if(e.key==='Enter' && options.length) {
    e.preventDefault()
    if(activeOption>=0 || currentQuery.trim()) choose(options[Math.max(0,activeOption)].dataset.pick!)
    else if(getFilter(openPicker)) commitPicker()
    else closePicker()
  }
})
document.addEventListener('change',e=>{
  const input=e.target as HTMLInputElement | HTMLSelectElement
  if(input.id==='inventory-import') {
    const file=(input as HTMLInputElement).files?.[0]
    if(file) void importInventory(file).then(entries=>{
      if(!entries) { toast('올바른 보유 목록 백업 파일이 아닙니다.'); return }
      if(!confirm('백업 기록을 합칠까요? 같은 기록 ID는 백업 내용으로 갱신됩니다.')) return
      const merged=new Map(inventory.map(x=>[x.id,x]))
      entries.forEach(x=>merged.set(x.id,x)); inventory=[...merged.values()]
      persistInventory(); render(); toast('백업을 가져왔습니다.')
    })
    return
  }
  if(input.dataset.checkRecipe && input.dataset.checkKey) {
    const recipe=savedRecipes.find(r=>r.id===input.dataset.checkRecipe)
    if(recipe) {
      updateChecklist(recipe,input.dataset.checkKey,(input as HTMLInputElement).checked)
      persistRecipes()
      const checklist=input.closest('.fusion-checklist')
      const count=checklist?.querySelector('[data-check-count]')
      const progress=checklist?.querySelector('progress')
      if(count && progress) {
        progress.value=checklistDone(recipe).size
        count.textContent=progress.value+' / '+progress.max
      }
    }
    return
  }
  if(input.dataset.readyRecipe && input.dataset.readyMaterial) {
    const recipe=savedRecipes.find(r=>r.id===input.dataset.readyRecipe)
    const id=input.dataset.readyMaterial
    if(recipe && (recipe.ingredientIds.includes(id) || recipe.step?.ingredientIds.includes(id))) {
      const ready=new Set(recipe.preparedIds||[])
      if((input as HTMLInputElement).checked) ready.add(id); else ready.delete(id)
      recipe.preparedIds=[...ready]; persistRecipes()
      const top=window.scrollY; render(); window.scrollTo(0,top)
    }
    return
  }
  if(input.dataset.compare) {
    const id=input.dataset.compare
    const before=input.getBoundingClientRect().top
    if((input as HTMLInputElement).checked && comparedRecipes.size<3) comparedRecipes.add(id)
    else comparedRecipes.delete(id)
    render()
    const checkbox=document.querySelector<HTMLInputElement>(`[data-compare="${CSS.escape(id)}"]`)
    if(checkbox) {
      checkbox.focus({preventScroll:true})
      window.scrollBy(0,checkbox.getBoundingClientRect().top-before)
    }
    return
  }
  if(input.id==='saved-target-filter') {
    savedTargetFilter=input.value; comparedRecipes.clear(); render(); return
  }
  const el=e.target as HTMLInputElement | HTMLSelectElement
  if(el.id==='pair-all') {
    closePicker(); pairAll=(el as HTMLInputElement).checked; calculate(); render(); return
  }
  if(el.id==='recipe-order') {
    recipeOrder=el.value==='desc'?'desc':'asc'; limit=10; treasureLimit=10; refreshRecipeList(true); return
  }
  if(el.id==='pair-order') {
    pairOrder=el.value==='desc'?'desc':'asc'; pairVisible=10; refreshPairList(true); return
  }
  if(el.id==='current-level') {
    const input=el as HTMLInputElement
    const p=byId.get(input.dataset.levelId!)!
    const value=Math.max(p.baseLevel,Math.min(99,Math.floor(Number(input.value)||p.baseLevel)))
    currentLevels[p.id]=value; input.value=String(value); return
  }
  if(el.id==='field') { filterField=el.value; libraryContent(); return }
  if(el.id==='category-filter') { filterCategory=el.value; libraryContent(); return }
  if(el.id==='arcana-filter') { filterArcana=el.value; libraryContent(); return }
  if(el.id==='all-dlc' || el.dataset.dlc) {
    if(el.id==='all-dlc') enabled=new Set((el as HTMLInputElement).checked?allGroups:[])
    else if((el as HTMLInputElement).checked) enabled.add(el.dataset.dlc!)
    else enabled.delete(el.dataset.dlc!)
    writeStore('arcana-lab-dlc-v1',[...enabled])
    for(const key of Object.keys(selections)) {
      const p=byId.get(selections[key])!
      if(!available(p,enabled)) selections[key]=personas.find(x=>available(x,enabled))!.id
    }
    calculate(); render()
    const details=document.querySelector<HTMLDetailsElement>('.dlc-settings'); if(details) details.open=true
  }
})
enablePortraitHover()
calculate()
render()
