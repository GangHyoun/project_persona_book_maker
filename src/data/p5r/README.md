# P5R 데이터 출처 및 이용 안내

이 데이터는 공개 계산기 chinhodado/persona5_calculator의 P5R 자료를 구조화한 개발용 자료다. 게임과 대조한 완전한 검증은 아직 수행하지 않았다.

## 출처와 라이선스

- 원본 저장소 https://github.com/chinhodado/persona5_calculator
- 저장소 라이선스 Apache License 2.0. 동봉한 LICENSE-APACHE-2.0.txt 참조.
- 원본 TypeScript 객체를 JSON으로 변환하고 이름 기반 참조를 ID로 바꾸었다. 설명문과 이미지, 아이템 설명은 제외했다.
- 원본 파일 및 blob SHA는 metadata.json에 기록했다.

Apache 2.0은 기여자가 허락할 수 있는 권리에 적용된다. Atlus와 SEGA의 게임 저작물, 상표, 공식 번역문 등에 대한 별도 권리를 보장하지 않는다. 공개 배포 전 이용 범위와 권리를 확인한다. 게임 수치와 규칙도 데이터베이스의 대량 추출 및 재이용 권리 등을 검토해야 한다.

## 파일

- personas.json 페르소나 232개, 레벨, 능력치, 내성, 스킬, 특성, DLC와 일부 해금 플래그
- skills.json 스킬 정보
- traits.json 특성 이름과 제한 관련 원본 값
- fusion-rules.json 아르카나 조합, 특수 합체, 보물 악마, DLC 그룹, 계승 행렬
- metadata.json 출처와 변환 범위

스킬 learnLevel이 null이고 initial이 true이면 초기 스킬이다. DLC 그룹과 계승 행렬은 원본 계산기의 의미를 확인해 적용한다. uniqueToName은 원본의 고유 스킬 관련 값이며 캐릭터 등 페르소나 외 이름도 포함할 수 있다.

## 추가 확인

한국어 표기, 쌍둥이 간수 의뢰, 특성 효과 설명, 상세 해금 조건은 별도 확보가 필요하다. 출처와 권리를 확인한 후 추가한다. 이 파일을 넣는 것만으로 합체 엔진이 완성되지는 않는다.
