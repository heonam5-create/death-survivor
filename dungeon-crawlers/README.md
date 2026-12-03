# 해피 리틀 던전 크롤러 한글판 (온라인 협동)

- 게임 주소: https://heonam5-create.github.io/death-survivor/dungeon-crawlers/
- 방장이 '온라인 방 만들기' → '카카오톡으로 초대 보내기'를 누르면, 친구는 링크 한 번으로 바로 입장합니다 (PeerJS P2P, 최대 4명).
- 카드·타일 그림은 저장소에 들어 있지 않습니다. 방장(또는 혼자 하는 사람)이 처음 한 번 `HLDC_Print_and_Play.pdf`를 불러오면 브라우저가 카드 그림을 잘라 폰에 저장하고, 방에 들어온 친구에게 직접 보내 줍니다.
- 룰북 기준: 이동 → 몬스터 이동 → 보스 이동 → 몬스터 소환, 단계마다 전투 확인. 보스 미터 8단계. 인쇄 자료에 보스 카드가 우주 고래 1장뿐이라 보스는 1마리.
- 카드 틀: Mechanized Magic (Dumivid, CC0) / 카드 그림: HLDC 프린트앤플레이 PDF에서 방장 폰이 직접 잘라 씀
- 효과음: 사용자가 첨부한 파일만 편집해서 사용 (Card Game SFX Lite, Cockatrice Cardsounds, Kenney RPG·UI, Loot and Inventory LITE, achievement-unlocked, reward-chest-open)
- 타격음: punch.mp3 + SpritePilot Combat SFX (CC0)를 겹치고 다듬어 제작
- 주사위: 큰 화면은 three.js + cannon-es 3D 물리 주사위 (D4·D6·D10·D20), 전투 화면 작은 주사위는 첨부한 픽셀 주사위 시트
- 효과음 분류표: SOUND_ASSETS.md
- 배경음: 던전 1~5 (설정에서 선택)
