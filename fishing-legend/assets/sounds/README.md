# 사운드 교체 슬롯

기본 상태에서는 모든 소리를 `js/audio.js`가 Web Audio API로 합성하므로 이 폴더는 비어 있습니다.

상업적 이용이 가능한 라이선스(CC0 등)를 확인한 음원으로 교체하려면:
1. 이 폴더에 파일을 넣습니다. 예: `catch.ogg`
2. `js/audio.js`의 `SLOTS`에 등록합니다. 예: `SLOTS.catch = 'assets/sounds/catch.ogg';`
3. 아래 표에 출처와 라이선스를 기록합니다.

슬롯 이름: click, lineOut, reelTick, nibble, bite, hook, perfect, splash, thrash, snap, escape, catch, sell, buy, levelup, achieve, unlock, action, actionOk, fail, surface

| 파일 | 출처 | 라이선스 |
|---|---|---|
| click.wav (메뉴 버튼 클릭음, 슬롯 이름 menu) | Kenney — UI Audio 'switch-7' (사용자 제공 파일) | CC0 1.0 (상업적 이용 가능) |
| 그 외 모든 소리 | 자체 합성 (js/audio.js) | - |
