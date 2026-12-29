const elements: Record<string,string> = {
  Bless:'축복', Curse:'주원', Elec:'전격', Fire:'화염', Ice:'빙결',
  Nuke:'핵열', Psy:'염동', Wind:'질풍', Gun:'총격'
}

export function accidentKo(source: string): string {
  const level=source.match(/^Lv\. (\d+-\d+) white-named Persona$/)
  if(level) return `이름이 흰색인 Lv. ${level[1]} 페르소나`
  if(source==='Any yellow-named Persona') return '이름이 노란색인 모든 페르소나'
  const property=source.match(/^Yellow-named Persona that (drains|nulls|repels|resists) at least one element$/)
  if(property) {
    const labels: Record<string,string>={drains:'흡수',nulls:'무효',repels:'반사',resists:'내성'}
    return `이름이 노란색이고 하나 이상의 속성에 ${labels[property[1]]} 상성이 있는 페르소나`
  }
  const affinity=source.match(/^Yellow-named Persona (not weak to|w\/ weakness to) (\w+)$/)
  if(affinity) return `이름이 노란색이고 ${elements[affinity[2]]||affinity[2]}에 ${affinity[1]==='not weak to'?'약점이 없는':'약점이 있는'} 페르소나`
  return source
}

const places: Record<string,string> = {
  'Protein Lovers Gym':'프로틴 러버즈 헬스장',
  'Maid Café (Akihabara)':'메이드 카페(아키하바라)',
  'Movie Theater (Shibuya)':'영화관(시부야)',
  'Miura Beach':'미우라 해변',
  'Underground Mall (Shibuya)':'지하 쇼핑몰(시부야)',
  'Café Leblanc':'카페 르블랑',
  'Big Bang Burger (Shibuya)':'빅뱅 버거(시부야)',
  'Aquarium (Shinagawa)':'수족관(시나가와)',
  'Skytree (Asakusa)':'스카이트리(아사쿠사)',
  'Art Gallery (Ueno)':'미술관(우에노)',
  '(Kanda Church)':'칸다 교회',
  'Destinyland (Maihama)':'데스티니랜드(마이하마)'
}
const requests: Record<string,string> = {
  "Who's Been Assaulting People?":'누가 사람들을 폭행하고 있는가',
  "Daughter's Just a Meal Ticket":'딸을 돈벌이로만 보는 부모',
  'The Killer Who Cleans Up Trash':'쓰레기를 청소하는 살인마',
  'Fighting for Truth in Journalism':'진실을 위해 싸우는 기자',
  'Bad Medicine':'의사에게 내려진 신벌',
  "Winners Don't Use Cheats":'승자는 부정행위를 하지 않는다',
  'An Idol and a Unicorn':'아이돌과 유니콘',
  'Man of Many Faces and Debts':'여러 얼굴과 빚을 가진 남자'
}
const battles: Record<string,string> = {
  'Foggy Day':'안개 낀 날', 'Trickster':'트릭스터', 'Chain':'체인',
  'Trial':'시련', 'Full Moon':'보름달', 'Technical':'테크니컬'
}
export function otherKo(source: string): string {
  if(source==='Skill Card Set DLC') return 'DLC 스킬 카드 세트'
  if(source==='Emperor Confidant, Rank 1') return '황제 코옵 랭크 1'
  if(source==="Madarame's Palace — Monk of the Valley mini-boss drop") return '마다라메 팰리스 · 계곡의 승려 중간 보스 드롭'
  if(source==='Lavenza Hangout - Leblanc Attic') return '라벤차와 외출 · 르블랑 다락방'
  if(source.startsWith('Twins Hangout - ')) {
    const place=source.slice('Twins Hangout - '.length)
    return `쌍둥이와 외출 · ${places[place]||place}`
  }
  const request=source.match(/^Mementos Request: "(.*)"$/)
  if(request) return `메멘토스 의뢰 · ${requests[request[1]]||request[1]}`
  const battle=source.match(/^Challenge Battle - (.*): Lv\. (\d+|\?\?\?) \(([\d,]+) pts\)$/)
  if(battle) return `챌린지 배틀 · ${battles[battle[1]]||battle[1]} · Lv. ${battle[2]} · ${battle[3]}점`
  return source
}
