# 크레딧 & 라이선스

## 원작
- **THE DEEP** — 게임 디자인 **Decklab** (https://decklab.ai)
- 라이선스: **CC BY-NC 4.0** (https://creativecommons.org/licenses/by-nc/4.0/) — 출처를 밝히면 비상업적 용도로 인쇄·복사·공유·변경 가능.
- 이 디지털판의 규칙 문구와 카드 문구는 원작 영어를 한국어로 옮긴 것입니다. 카드 수치·개수는 룰북 표와 PnP 카드를 대조했습니다.
- 카드 일러스트: 원작 PnP에 "AI-generated art"로 표기된 그림을 그대로 잘라 사용 (원작 크레딧 표기 유지).

## 아이콘 (game-icons.net, CC BY 3.0 — https://creativecommons.org/licenses/by/3.0/)
| 파일 | 원래 이름 | 작가 |
|---|---|---|
| assets/icons/depth.svg | Anchor | Lorc (http://lorcblog.blogspot.com) |
| assets/icons/line.svg | Fishing hook | Lorc |
| assets/icons/waves.svg | Waves | Lorc |
| assets/icons/bait.svg | Fishing lure | Delapouite (http://delapouite.com) |
| assets/icons/legend.svg | Kraken tentacle | Delapouite |
| assets/icons/coin.svg | Two coins | Delapouite |
| assets/icons/draw.svg | Card draw | Faithtoken (http://fungustoken.deviantart.com) |

원작 PnP 크레딧 페이지에 적힌 아이콘과 같은 것을 game-icons.net 공식 저장소(github.com/game-icons/icons)에서 받아 색만 바꿨습니다.

## 효과음 (사용자 제공 파일을 편집해 적용)
| 게임 효과음 | 파일 | 원본 / 가공 |
|---|---|---|
| 모든 버튼 클릭 | click.mp3 | 사용자 제공 `kenney-switch-7.wav` (Kenney, CC0) — 0.2초로 자르고 꼬리 페이드 |
| 카드 선택 | select.mp3 | 사용자 제공 `freesound_community-card-shuffle-94662` 0.09~0.19초 한 장 튕김 |
| 카드 내기 | play.mp3 | 같은 파일 0.60~0.80초 (카드가 놓이는 소리) |
| 카드 뽑기 | draw.mp3 | 같은 파일 0.96~1.20초 (미끄러지는 소리) |
| 턴 끝 5장 뽑기 | deal.mp3 | 같은 파일 0.44~1.06초 (여러 장 연속) |
| 버림 더미 섞기 | shuffle.mp3 | 같은 파일 2.86~3.52초 (리플 셔플) |
| 시작 카드 제거 | scrap.mp3 | 같은 파일 1.64~1.82초 |
| 물고기 판매 | sell.mp3 | 사용자 제공 `soundza-cash-register-purchase.wav` — 1.5초로 자르고 끝 페이드, 저역 정리, 음량을 다른 효과음보다 약간 작게(-22 LUFS, 게임 내 60%) |
| 잠수·발견·낚시·전설·구매·코인·턴·오류·승패 | 기존 | Kenney Interface/Impact Sounds (CC0) 편집 + 자체 합성 |

카드 효과음은 모두 저역 정리(150Hz 이하 컷), 음량 정규화(-20 LUFS), 앞뒤 짧은 페이드로 잡음·딸깍임을 없앴습니다.
`freesound_community` 파일은 Pixabay 배포본으로 보이며 Pixabay Content License(상업 이용 가능, 표기 불필요)입니다.

## 배경음
- `assets/bgm/kaitei-no-iseki.mp3` — 사용자 제공 「海底の遺跡 (kaitei no iseki)」. 끝부분 무음 정리, 처음 1.5초 페이드인·끝 3초 페이드아웃, 음량 정규화(-18 LUFS) 후 끊김 없이 무한 반복. 기본 볼륨 10.
- ※ 이 곡의 원 출처·라이선스는 파일을 받은 사이트에서 확인해 주세요(공개 배포 시 해당 사이트의 표기 규칙을 따르세요).
- 곡을 불러오지 못하면 Web Audio로 생성하는 자체 앰비언트로 자동 대체됩니다.

## 글꼴
- Cinzel, Noto Serif KR — SIL Open Font License 1.1 (Google Fonts에서 불러옴)
