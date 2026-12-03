# 효과음 조사·분류표

마지막으로 받은 효과음 373개(중복 제외, punch·SpritePilot 제외)를 모두 길이·최대 음량·주파수 분포(저음/고음 비율)·잔향 길이·타격 횟수로 분석해서 분류했다.
원본 파일은 지우거나 이름을 바꾸지 않았고, 게임용 사본만 잘라 내고 겹치고 볼륨을 맞춰 `snd/`에 넣었다.

| 분류 | 게임 효과음 | 사용한 원본 파일 (편집 방법) |
|---|---|---|
| 주사위 굴리기 | dshake, dthrow | cards_board_35_dice_cup_shake (앞 0.75초), cards_board_36_dice_cup_empty (앞 0.55초) |
| 주사위 굴림 | droll / drollq | cards_board_33_die_roll_long + 32_die_roll_short / 07_dice_roll |
| 주사위 정지 | dstop | dice_land_01 |
| 검 공격 | hitblade | chop + knifeSlice + impactMetal_004 |
| 둔기 공격 | hitblunt | impactMetal_001 + doorClose_4 + bookPlace1 |
| 맨손 공격 | hitfist | impactMetal_002 + dropLeather + heavy_piece_place + bookPlace2 |
| 강력한 공격 / 치명타 | hitbig / crit | impactMetal_003 + explosionCrunch_000 + chop / impactMetal_001 + explosionCrunch_002 + knifeSlice2 + metalPot2 |
| 방어 성공 | block | metalPot1 + impactMetal_000 |
| 회피 성공 | evade | knifeSlice + cloth1 |
| 몬스터 피격 | hit 계열 + 카드 흔들림 | 위 타격음 |
| 몬스터 사망 | diesm / kill / diebig | dropLeather + cloth2 / dropLeather + doorClose_4 + chop / doorClose_4 + dropLeather + explosionCrunch_003 |
| 동물 피격·기절 | hurt / ko | impactMetal_002 + dropLeather + bookPlace2 / dropLeather + lowFrequency_explosion_001 |
| 아이템 획득 (일반) | draw | cards_board_11_draw_fast |
| 아이템 획득 (희귀) | rare | cards_board_12_draw_slow + bag_open |
| 아이템 획득 (전설) | legend | cards_board_26_card_reveal + chainmail_equip_01 + chest_open_wood |
| 보물상자 열기 | treasure | key_unlock + chest_open_wood + handleCoins |
| 보상 획득 | reward | handleCoins + cards_board_18_deal_three |
| 새로운 지역 발견 | discover | cards_board_03_flip_card + doorOpen_1 + wood_token_place |
| 함정 발동 | trap | metalLatch + impactMetal_000 + slime_000 |
| 몬스터 출현 | monster | lowFrequency_explosion_001 + heavy_piece_place + doorClose_4 |
| 보스 등장 | boss | lowFrequency_explosion_000 + impactMetal_001 + metalPot1 + explosionCrunch_003 |
| 위험 경고 (보스 미터) | alert | metalPot1 + lowFrequency_explosion_001 + doorClose_4 |
| 방 붕괴 | collapse | explosionCrunch_003 + doorClose_4 + dropLeather |
| 카드 선택·사용 | use, give, drop | cards_board_02_place_card, 13_slide_card_long, 20_discard_card |
| 카드 뒤집기 | discover / place | cards_board_03_flip_card, 48_domino_place |
| 말 이동 | step1·2 / mstep1·2 | wood_token_place, move_piece / heavy_piece_place, chess_move |
| 전투 승리 / 패배 | fwin / flose | cards_board_47_chips_pour + 18_deal_three / hand_lose_01 |
| 게임 승리 / 패배 | victory / defeat | achievement-unlocked + chips_pour / hand_lose_01 + explosionCrunch_001 |
| 버튼 | click, toggle | kenney-switch-7, switch_006 |

## 이 게임에 없는 것 / 자료에 없는 소리
- 퀘스트·레벨·경험치·골드: 이 보드게임 규칙에는 없는 요소라 넣지 않았다 (규칙 유지).
- 괴물 포효·신음, 돌문 소리, 오케스트라 팡파르: 받은 자료에 없어서 비슷한 소리(저음 충격, 나무 문, 업적 달성 효과음)를 겹쳐서 대신했다.
- 인터페이스 효과음 묶음은 대부분 '띵' 하는 전자음이라 쓰지 않고, 나무 말·카드·주사위·가죽·금속·문 같은 실제 물건 소리를 썼다.

## 재생 규칙
- 효과음마다 볼륨·우선순위·최소 간격을 따로 정했다 (app.js 의 SFX 표).
- 같은 효과음은 정한 간격 안에 다시 울리지 않고, 변형이 있는 소리는 바로 앞과 다른 파일을 고른다.
- 보스 등장·보물·치명타·승리 같은 중요한 소리가 나면 배경음과 작은 알림음을 잠시 줄인다.
- 휴대폰 스피커에서 뭉개지지 않도록 전체 출력에 압축기를 걸었다.
