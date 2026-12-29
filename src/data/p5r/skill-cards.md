# P5R 스킬 카드

[Megami Tensei Wiki 기여자, Skill Cards in Persona 5 Royal, 판 436229](https://megatenwiki.com/index.php?title=Skill_Cards_in_Persona_5_Royal&oldid=436229) 원표를 JSON으로 변환하고 한국어명과 프로젝트 ID를 연결했다. 원표 및 그 가공 데이터의 라이선스는 [CC BY-NC-SA 4.0](https://creativecommons.org/licenses/by-nc-sa/4.0/)이다.

- 원표에 획득처가 있는 스킬 카드 279종을 수록했다. 백지 카드는 제외했다.
- nameEn은 원표 표기다. Drain은 Absorb, Divine Judgment는 Divine Judgement, Makajama는 Makajam으로 대조했다.
- skillId는 기존 스킬 ID다. proposedId가 true인 8종은 기존 목록에 없어 임시 ID와 속성별 한국어 표기를 부여했다. 이 경우 표시에는 labelKo를 직접 사용한다.
- negotiation, itemization, alarmItemization은 각각 교섭, 일반 아이템화, 경보 아이템화에 쓰이는 personas.json ID 배열이다. Koropokguru는 koropokkuru, 여성 오르페우스 피카로는 orpheus_f_picaro로 연결했다.
- accident는 무작위 경보 사고 조건, other는 기타 획득처다. 두 필드는 영어이며 빈 배열은 원표에 해당 정보가 없다는 뜻이다.
- 기존 sharp_student(코칭)의 CJ Gym 표기는 원표와 [일본 공략표](https://game-kouryaku.info/p5royal/item_skillcard.html)에서 확인되지 않아 제외했다. 네트워크 합체 자체도 카드 획득처로 계산하지 않았다.
