# 천자관 한자 마법학교 (8급 한자 50자)

초등 4학년을 위한 8급 한자 학습 게임입니다.

- 학생: `index.html` — 반 코드·번호·별명으로 입학 (로그인 없음, Firebase 익명 인증)
- 선생님: `teacher.html` — Google 로그인, 반 만들기, 실시간 학생 현황, 랭킹 크게 보기

## 구조
- 7개의 탑(숫자 → 요일·자연 → 방향 → 가족 → 학교 → 나라 → 크기·색) × 5스테이지
  1. 봉인된 카드(짝맞추기) 2. 주문 외우기(훈음) 3. 마법진 그리기(획순) 4. 합체 마법(낱말) 5. 탑의 수호자(보스전)
- `js/data.js` 한자·낱말 데이터, `data/strokes.json` 획순 데이터(hanzi-writer 형식)
- `firestore.rules` Firestore 보안 규칙 (Firebase 콘솔 → Firestore → 규칙에 게시)

## 그림
수채화 상형 그림(`assets/cards`), 탑 배경·수호자·마스코트(`assets/ui`, Canva 생성). `assets/ui`는 현재 미리보기 크기이며 원본으로 교체 예정입니다.

## 사용한 외부 자료 (모두 CC0 — 출처 표시 의무 없음, 감사의 뜻으로 적어 둡니다)
- 효과 그림: [Kenney Particle Pack](https://kenney.nl/assets/particle-pack) (Kenney Vleugels) → `assets/fx/`
- 효과음 → `assets/sfx/`
  - Kenney: Impact Sounds, Sci-Fi Sounds, Digital Audio, Interface Sounds, Music Jingles
  - rubberduck: 80 CC0 RPG SFX (주문, 수호자 소리, 보석, 책)
  - JaggedStone: Magic Spell SFX (기 모으기, 주문)
- 그림(탑, 수호자, 이야기, 지팡이): Canva로 직접 만든 그림
- 결계 지도 그림: 선생님이 Gemini(나노바나나)로 만든 그림 → `assets/ui/worldmap.webp`
- 교장 선생님 공격 장면, 까막눈 마법사 2·3단계 변신 그림: 선생님이 Gemini(나노바나나)로 만든 그림
- 배경음악: [HoliznaCC0](https://freemusicarchive.org/music/holiznacc0/) (CC0) — 인트로 'Dangerous Voyage (Music Box)', 정체 공개 'Dangerous Voyage', 엔딩 'Spring on the Horizon' → `assets/bgm/`
- 엔딩 임명식 주인공 그림: 선생님이 Gemini(나노바나나)로 만든 그림 → `assets/ui/hero.webp` (지팡이는 등급에 맞게 합성)
