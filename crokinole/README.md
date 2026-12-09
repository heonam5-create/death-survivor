# CROKINOLE ARENA (크로키놀)

원반을 튕겨 중앙 점수 구역을 차지하는 3D 크로키놀 웹게임. 플레이: https://heonam5-create.github.io/death-survivor/crokinole/

## 모드 (js/modes.js — 모드마다 규칙을 따로 관리)
- **2인전**: 12개씩, 상대 원반이 없으면 15점 원 안에 들어가야 유효, 상쇄 점수, 100점 선취
- **3인 개인전**: 8개씩(총 24개), 시계 방향(아래→왼쪽→위), 두 상대 중 누구든 맞히면 유효, 상대 원반 없으면 자유 발사, 라운드 순위 승점 2/1/0(동점은 같은 순위 승점), 4라운드
- **3인 팀전**: 준비 중 (MODES.team3에 자리만 등록)

## 구성
- `js/phys.js` 2D 물리(고정 240Hz, 원형 충돌) + 유효 샷 판정/점수
- `js/game.js` 경기 진행(순수 로직, 온라인 동기화 대상)
- `js/ai.js` 실제 물리 시뮬레이션으로 후보 샷 비교하는 AI(쉬움/보통/어려움)
- `js/net.js` 공개 MQTT 중계 서버(WebSocket)로 방 상태 동기화 — 서버 없이 무료
- `js/main.js` Three.js 렌더링·입력·화면
- 테스트: `node crokinole/tests/rules.test.js`

## 에셋
- `assets/tex/oak_light_2k.jpg`, `oak_light_1k.jpg` — 첨부한 light-brown-oak-2k 텍스처(모바일은 1K)
- `assets/tex/walnut_dark_1k.jpg`, `walnut_normal_1k.jpg` — 첨부 checkers.glb의 다크 우드 영역/노멀맵에서 잘라 낸 것
- 원반 색(검정·빨강) 재질 값 — checkers.glb의 charcoal/red 재질
- 원반·기둥 메시는 직접 생성(원본 하키퍽·체커 모델은 1만 정점 이상이라 모바일용으로 최적화)
- `assets/sfx/*.mp3` — Kenney Impact Sounds / Interface Sounds 2 (CC0), 아이폰 호환을 위해 mp3로 변환
- `assets/sfx/clack_*.wav` — 원반끼리 충돌음. 첨부 stonehit1/2.wav(aerror, Freesound)에서 겹친 소리 없이 단발 "딱"만 40~55ms로 잘라 저음·잔향·잡음 제거(지연 없는 wav). 상대 속도 28cm/s 미만 약함, 75 미만 보통, 그 이상 강함
- `assets/sfx/slide_loop.wav` — 첨부 wooden-crokinole-disc-piece-sliding-and-clashing.wav(5ro4, Freesound)에서 "딱" 충돌 부분을 빼고 미끄러지는 꼬리만 이어 붙인 0.96초 무이음 루프. 움직이는 원반 속도에 맞춰 음량·음높이 변화
- `assets/bgm/first_light_particles.mp3` — 첨부 배경음(wav → mp3 112kbps). 끝 3초를 다음 반복과 겹쳐 자연스럽게 반복, 게임 시작 시 3.5초 페이드인
- 소리 기본값: 배경음 16%, 효과음 80% (메뉴 › 소리 설정에서 조절, 기기에 저장). 충돌 순간 음악을 잠깐 낮추고(덕킹) 음악의 2~5kHz 대역을 살짝 비워 충돌음이 항상 또렷함
