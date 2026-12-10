# TUMBLIN' DICE · 텀블링 다이스

원목 계단 보드 위로 주사위를 튕겨 높은 배수 칸에 안착시키고, 상대 주사위는 쳐서 떨어뜨리는 **3D 물리 주사위 대전 게임**.
HTML5 + Three.js(3D) + cannon-es(물리) · 설치 없이 브라우저에서 실행 · Android / iPhone / PC 크롬 지원.

- 모드: **온라인 친구 대전(2~4인)** · **AI 대전(2~4인, 난이도 3단계)** · **연습 모드**
- 보드: **A형 클래식 곡선**(평평한 곡선 층 + 말뚝 + 혀 모양 ×4 판) / **B형 계단 부채꼴**(내리막 경사 · 오르막 단 · 깊은 낙차 · 모서리 ×4) — 충돌 구조 자체가 다릅니다.
- 점수: 살아남은 주사위 **윗면 숫자 × 칸 배수(×0~×4)**, 보드 밖은 0점.

---

## 1. 폴더 구조

```
tumblin-dice/
├─ index.html              # 진입점 + 카카오톡 공유 미리보기 메타태그
├─ css/style.css
├─ js/
│  ├─ main.js              # 앱 흐름, 입력(드래그 발사), HUD, 라운드/결과, 온라인 재생
│  ├─ board.js             # 보드 2종 정의(구역·높이·경사·말뚝) — 물리/렌더/AI 공용
│  ├─ physics.js           # cannon-es 물리, 충돌 속도/충격량 감지, 궤적 기록
│  ├─ scene.js             # Three.js 렌더링(원목 보드, 주사위, 조명, 카메라 연출)
│  ├─ audio.js             # 사운드 엔진(물리 이벤트 ↔ 효과음 동기화)
│  ├─ rules.js             # 규칙/점수 계산 (순수 함수, 온라인과 공용)
│  ├─ ai.js                # 시뮬레이션 기반 AI
│  ├─ online.js            # Firebase 실시간 DB 멀티플레이
│  └─ firebase-config.js   # ★ Firebase / 카카오 키 입력 파일
├─ lib/                    # three.js, cannon-es (CDN 없이 동작하도록 포함)
├─ sounds/
│  ├─ original/            # 제공받은 원본 효과음 3개
│  ├─ sfx/                 # 원본을 분석·분할한 이벤트별 클립 (게임이 사용하는 파일)
│  └─ bgm/                 # bgm.mp3 를 넣으면 배경음악으로 사용 (없으면 잔잔한 합성 앰비언트)
├─ assets/textures/        # 원목 텍스처 (자작나무, 메이플, 월넛, 합판 단면)
├─ assets/images/          # 공유 미리보기 이미지, 아이콘
└─ database.rules.json     # Firebase 보안 규칙 (서버 검증)
```

## 2. 온라인 대전 (설정 필요 없음)

기본값은 **공개 무료 중계 서버(MQTT)** 를 사용합니다. GitHub Pages에 올리기만 하면 방 만들기 → 카카오톡 초대 → 대전이 바로 됩니다. (캐롬·크로키놀과 같은 방식)

## 2-1. (선택) Firebase 설정

GitHub Pages 는 정적 호스팅이라 실시간 서버가 없습니다. 무료 **Firebase Realtime Database** 를 연결합니다.

1. https://console.firebase.google.com → **프로젝트 추가** (Google 애널리틱스는 꺼도 됨)
2. 왼쪽 **빌드 → Authentication → 시작하기 → 로그인 방법 → 익명** 사용 설정
3. **빌드 → Realtime Database → 데이터베이스 만들기** (위치: 싱가포르 `asia-southeast1` 권장, *잠금 모드*로 시작)
4. Realtime Database **규칙** 탭에 `database.rules.json` 내용을 붙여넣고 **게시**
5. **프로젝트 설정(톱니) → 일반 → 내 앱 → 웹(</>)** 앱 등록 → 표시되는 `firebaseConfig` 값을 `js/firebase-config.js` 에 복사
   - `databaseURL` 이 꼭 들어가야 합니다 (Realtime Database 화면 상단의 주소)
6. **Authentication → 설정 → 승인된 도메인** 에 `heonam5-create.github.io` (본인 GitHub Pages 도메인) 추가

> 무료(Spark) 요금제: 동시 접속 100, 저장 1GB, 다운로드 10GB/월. 한 판(2인·3라운드)은 약 0.5~1MB 정도 사용합니다.
> 오래된 방은 콘솔의 Realtime Database → `rooms` 에서 가끔 삭제해 주세요.

### 온라인 동기화 방식 (모든 화면에서 같은 결과)
- 차례인 플레이어의 기기만 물리를 계산하고, **30fps 궤적 + 충돌 이벤트 + 최종 위치/회전/윗면 숫자**를 업로드합니다.
- 다른 플레이어는 같은 궤적과 소리를 그대로 재생한 뒤, 최종 상태로 정확히 맞춥니다 → 화면마다 물리 결과가 달라지지 않습니다.
- 보안 규칙이 **차례인 사람만**, **순서 번호(seq)가 정확히 +1일 때만** 기록을 허용하고 발사 힘 범위를 검사합니다 (중복 입력·남의 턴 조작 차단).
- 연결이 끊긴 플레이어는 🔴 표시되며, 그 사람 차례면 다른 사람이 **차례 넘기기**를 누를 수 있습니다.
- 새로고침/재접속 시 같은 기기는 같은 익명 계정이라 진행 중인 게임이 그대로 복구됩니다.

## 3. GitHub Pages 배포

1. 이 폴더 전체를 저장소에 업로드 (예: 기존 `death-survivor` 저장소의 `tumblin-dice/` 폴더)
2. 저장소 **Settings → Pages → Branch: main / (root)** 저장
3. 주소 예: `https://heonam5-create.github.io/death-survivor/tumblin-dice/`
4. **`index.html` 의 `og:image`, `og:url` 주소를 실제 배포 주소로 수정** (카카오톡 미리보기는 절대주소만 인식)
5. 카카오톡 미리보기가 예전 것으로 보이면: https://developers.kakao.com/tool/debugger/sharing 에서 URL 캐시 초기화

## 4. 카카오톡 공유

- 기본: 휴대폰에서 **카카오톡 초대** 버튼 → 시스템 공유창(Web Share)에서 카카오톡 선택. 미지원 브라우저는 링크 자동 복사.
- (선택) 카카오 공유 API 카드: https://developers.kakao.com → 앱 생성 → **플랫폼 → Web 사이트 도메인** 에 GitHub Pages 도메인 등록 → **JavaScript 키**를 `firebase-config.js` 의 `KAKAO_JS_KEY` 에 입력.
- 초대 링크 형식: `…/tumblin-dice/?room=ABCDE` — 누르면 닉네임 입력 후 바로 그 방으로 입장 (닉네임이 저장돼 있으면 자동 입장).

## 5. 사운드

### 첨부 효과음 분석 → 적용 (sounds/sfx)
| 게임 상황 | 클립 | 원본 | 재생 조건 |
|---|---|---|---|
| 1. 발사 순간 | `launch` | shaking-and-rolling (0.58s 흔들림→첫 타격) | 손을 떼는 순간, 힘에 비례한 음량·피치 |
| 2. 공중 회전 | `air_spin_loop` (무봉합 루프) | shaking-and-rolling 중간 덜그럭 구간 | 공중에 뜬 주사위의 **각속도**로 음량·피치 실시간 제어 |
| 3. 나무 보드 첫 착지 | `land_thump`(저역 450Hz 몸통) + `land_hit`(2kHz 타격) | shaking / impact | 발사 후 첫 보드 접촉, **충돌 법선 속도**로 음량 |
| 4. 보드 위 튕김 | `bounce_1~6` (나무 질감 EQ) | dice-roll 개별 타격 | 이후 보드 접촉마다 + 구르며 면이 바닥을 칠 때(속도 급변) |
| 5. 주사위끼리 | `clack_1~4` (6kHz 딱딱한 플라스틱) | shaking / dice-roll | 주사위-주사위 접촉, 상대 접근 속도로 음량 |
| 6. 구르다 정지 | `rollout_1~4` (지수 감쇠 꼬리) | dice-roll 굴림 꼬리 | 구르던 주사위가 감속하는 순간, 최고 속도 비례 |
| 7. 보드 밖 낙하 | 바람 소리(합성) + `floor_drop`(저역·피치다운) | impact-dice-roll | 보드 이탈 순간 / 테이블 바닥 충돌 |
| 말뚝 충돌 | `land_thump` 고피치 + bounce | | 말뚝 접촉 |

- **물리 엔진 실제 값 사용**: 매 물리 스텝(1/120초) 충돌 직전 속도의 법선 성분과 속도 변화량(충격량/질량)을 측정해 0~1로 정규화 → 음량·피치에 반영.
- **중복 방지**: 같은 주사위·같은 종류는 40ms 내 재발생 금지, 종류별 최대 동시 재생 수 제한, 전체 14보이스 제한(작은 소리부터 생략), 마스터 컴프레서.
- 좌우 위치에 따라 스테레오 팬. 온라인 재생 시에도 기록된 충돌 이벤트가 같은 타이밍에 재생됩니다.
- **모바일**: 첫 터치에서 오디오 잠금 해제(iOS 무음 버퍼 트릭), iOS 무음 스위치 대응(`audioSession = playback`), 앱 전환 시 일시정지/재개.
- 파일이 없거나 로드에 실패하면 합성음으로 대체되어 **오류 없이 실행**됩니다.

### 추가 사운드 넣는 법
- 배경음악: `sounds/bgm/bgm.mp3` (또는 `.ogg`/`.m4a`) 파일을 넣으면 자동 반복 재생. 기본 볼륨 20%.
- 효과음을 바꾸려면 `sounds/sfx/` 의 같은 이름 `.wav` 를 교체하면 됩니다.
- 라운드 결과창·최종 결과창: `sounds/ui/result.mp3` (제공 효과음 level-complete).
- 배경음악: `sounds/bgm/bgm.mp3` (제공 피아노곡 peaceful-garden, 128kbps 변환), 기본 볼륨 20%.
- 점수·버튼음은 첨부 클립 변형 + 합성 벨 소리로 만들어집니다.

## 6. 로컬 실행 / 테스트

```bash
cd tumblin-dice
python3 -m http.server 8000     # 브라우저에서 http://localhost:8000
```
- 파일을 더블클릭(file://)하면 모듈 로딩이 막히므로 반드시 로컬 서버로 여세요.
- Firebase 없이 온라인 흐름 테스트: `http://localhost:8000/?backend=local` 로 **같은 브라우저 탭 2개**를 열어 방 만들기/입장.

## 7. 조작
- 화면을 누른 채 **던질 방향으로 끌었다가 놓기** (끄는 방향 = 방향, 끄는 거리 = 힘). 뒤로 끌면 취소.
- 하단 **출발 위치** 슬라이더로 출발대 좌우 위치 조절.
