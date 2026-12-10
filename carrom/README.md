# CARROM · 캐롬 (HTML5)

정통 캐롬 보드게임. 설치 없이 스마트폰/PC 브라우저에서 실행됩니다.

## 구성
- `index.html` : 화면·UI
- `js/physics.js` : 원반 물리엔진 (고정 스텝 1/480초, 결정론적)
- `js/rules.js` : 규칙·퀸·파울·턴·점수 (물리와 분리)
- `js/ai.js` : AI 쉬움/보통/어려움 (실제 시뮬레이션 기반)
- `js/net.js` : 온라인 대결 (PeerJS, 방 코드)
- `js/sound.js` : 사운드 관리 — 상단 `SOUND_CONFIG`에서 파일만 바꾸면 교체
- `js/main.js` : 렌더링·입력·상태 머신
- `sounds/` : 배경음 2곡 + 첨부 효과음을 편집한 이벤트별 효과음
- `peerjs.min.js` : 무료 오픈소스 P2P 라이브러리 (MIT)

## GitHub Pages 배포
1. 이 폴더 전체를 저장소에 올립니다. (예: `death-survivor/carrom/`)
2. Settings → Pages 가 켜져 있으면 `https://<아이디>.github.io/<저장소>/carrom/` 으로 접속됩니다.
3. 온라인 대결: 방 만들기 → "초대 링크 보내기"로 카카오톡에 공유하면 친구가 링크로 바로 입장합니다.

## 효과음 연결 (sounds/)
| 이벤트 | 파일 | 원본 |
|---|---|---|
| 스트라이커 발사 | shot.mp3 | wooden disc 1번째 충돌음 |
| 가벼운 충돌 | hit_light.mp3 | 2번째 충돌음, 고역 강조·볼륨 낮춤 |
| 강한 충돌 | hit_hard.mp3 | 3번째 충돌음 |
| 쿠션 | cushion.mp3 | 충돌음 저역 필터 |
| 포켓 | pocket.mp3 | 미끄러짐+충돌, 음정 낮춤·울림 |
| 퀸 포켓 | queen_pocket.mp3 | 충돌음 음정 낮춤·에코 |
| 퀸 커버 | queen_cover.mp3 | First Light Particles 3초 발췌 |
| 파울 | foul.mp3 | 낮은 이중 노크 |
| 승리 / 패배 | win.mp3 / lose.mp3 | First Light 발췌 / 피아노 발췌(감속) |
| 배경음 | bgm_menu.mp3 / bgm_game.mp3 | Peaceful Garden 피아노 / First Light Particles |

음원이 없어도 게임은 오류 없이 실행됩니다.
