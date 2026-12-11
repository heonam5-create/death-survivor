# THE DEEP — 한국어 온라인 디지털판

다섯 해역으로 잠수해 생물을 잡고, 팔아서 장비를 사고, 심해의 **전설**을 낚는 2~4인 덱빌딩 보드게임.
원작: **THE DEEP** — Decklab (decklab.ai), **CC BY-NC 4.0**. 이 저장소는 비상업 팬 제작 디지털판입니다.

- 온라인 대전 (2~4명, 추천 3명) · 방 코드 · 초대 링크 · 카카오톡 공유 · 재접속
- AI 대전 (AI 1~3명, 초보/일반/고급) · 같은 기기 대전
- 튜토리얼 (직접 눌러 보며 배우는 20단계 연습)
- 규칙 & 카드 도감 · 게임 기록 · 설정 (배경음/효과음 각각 ON/OFF·음량)
- 설치 없이 모바일 브라우저에서 실행, PC는 넓은 테이블 화면

---

## 1. 폴더 구성

```
index.html            게임 시작 파일
css/style.css         디자인
js/
  engine.js           규칙 엔진 (룰북 기준, 브라우저·서버 공용)
  ai.js               AI (엔진의 검사 함수로만 행동 → 불가능한 행동 없음)
  game-view.js        게임 화면·안내·애니메이션
  local.js            AI/같은 기기 대전 (자동 저장 → "이어하기")
  tutorial.js         튜토리얼
  online.js           온라인 대전 클라이언트 (Supabase)
  codex.js            규칙·카드 도감
  audio.js            효과음·배경음
  config.js           ★ 배포 설정 (Supabase 주소/키, 카카오 키)
data/cards.json       카드 데이터 (이름·종류·깊이·줄 힘·코인·미끼·특수 능력·가격·개수·해역)
assets/art/           카드 일러스트 (원본 PnP에서 추출)
assets/full/          원본 카드 이미지 (도감의 "원본 카드")
assets/icons/         아이콘 (game-icons.net, CC BY 3.0)
assets/sfx/           효과음 (출처: CREDITS.md)
server/core.js        온라인 권위 서버 로직
supabase/schema.sql   DB 테이블 + RLS 정책 + 원자적 커밋 함수
supabase/functions/deep/index.ts   Edge Function (자동 생성, 이 파일 하나로 배포)
tests/                자동화 테스트
RULES.md / CREDITS.md 규칙 설명서 / 출처·라이선스
```

## 1-1. 원클릭 실행 파일
`dist/THE-DEEP.html` 하나에 그림·효과음·카드 데이터가 모두 들어 있습니다. 파일을 더블클릭하거나 휴대폰에서 열면 바로 실행됩니다(서버·설치 불필요). AI 대전·튜토리얼·도감·같은 기기 대전이 되고, 온라인 대전은 GitHub Pages + Supabase 배포판에서만 됩니다. 코드를 고친 뒤에는 `npm run build:single`로 다시 만드세요.

## 2. GitHub Pages 배포 (오프라인 모드는 이것만으로 동작)

1. GitHub에서 새 저장소(예: `the-deep`)를 만들고 이 폴더의 파일을 모두 올립니다.
2. 저장소 **Settings → Pages → Build and deployment → Source: Deploy from a branch**, Branch: `main` / `(root)` → Save.
3. 1~2분 뒤 `https://<아이디>.github.io/the-deep/` 에서 실행됩니다.

> AI 대전·튜토리얼·도감·같은 기기 대전은 여기까지만 하면 바로 됩니다.
> 공유 미리보기 이미지 주소는 `index.html`의 `og:image`와 `js/config.js`의 `SHARE_IMAGE`에 들어 있습니다(기본값 `https://heonam5-create.github.io/the-deep/assets/og.jpg`). 주소가 다르면 바꿔 주세요.

## 3. 온라인 설정 (Supabase, 무료 플랜으로 충분)

1. https://supabase.com 에서 새 프로젝트 생성.
2. **SQL Editor** → `supabase/schema.sql` 내용을 통째로 붙여 넣고 **Run**.
3. **Authentication → Sign In / Providers → Anonymous sign-ins** 를 켭니다. (닉네임만으로 입장, 같은 브라우저면 재접속 시 자동으로 같은 자리)
4. **Edge Functions → Deploy a new function → Via Editor**, 함수 이름을 `deep` 으로 하고 `supabase/functions/deep/index.ts` 내용을 붙여 넣어 Deploy.
   - CLI를 쓴다면: `supabase functions deploy deep`
   - "Verify JWT" 옵션은 켜 둔 채로 두세요(로그인한 사용자만 호출).
5. **Project Settings → API** 에서 `Project URL`과 `anon public` 키를 복사해 `js/config.js`에 넣고 다시 올립니다.
   - `service_role` 키는 절대 넣지 마세요. (Edge Function 안에서는 Supabase가 자동으로 제공합니다)

### 카카오톡 초대
- 기본: **카카오톡으로 초대** 버튼 → 휴대폰 공유창에서 카카오톡 선택 (공유창이 없으면 초대 문구+링크 복사).
- 링크 형식: `https://…/the-deep/?room=ABCDE` — 카카오톡에서 누르면 바로 그 방으로 입장합니다(닉네임이 없으면 닉네임만 묻고 입장).
- (선택) 카카오 개발자 콘솔에서 앱을 만들고 **JavaScript 키**를 `config.js`의 `KAKAO_JS_KEY`에 넣으면 그림·버튼이 있는 카카오 공유 카드로 보냅니다. 이때 콘솔의 **플랫폼 → Web 사이트 도메인**에 GitHub Pages 주소를 등록해야 합니다.

### 온라인 보안 구조
- 클라이언트는 어떤 테이블에도 **쓸 수 없습니다**(RLS + 권한 회수). 모든 변경은 Edge Function이 규칙 엔진으로 검증한 뒤 반영합니다.
- 서버가 턴 소유권을 확인하고, 클라이언트가 보낸 좌석 번호는 무시합니다. 코인·깊이·줄 힘·전설 수는 서버가 카드로부터 계산합니다.
- 행동마다 고유 ID → 더블 클릭/재전송 중복 적용 방지. 버전 번호로 동시 요청 충돌 방지(`deep_commit` 한 트랜잭션).
- 전체 상태(덱 순서·난수)는 `game_secrets`(클라이언트 접근 불가), 손패는 `player_private`(본인만 읽기), 나머지 공개 정보만 `rooms.public_state`.
- 연결이 60초 이상 끊긴 사람의 차례는 다른 사람이 "자동 진행"(일반 AI 규칙)으로 넘길 수 있습니다. 끊긴 사람은 같은 브라우저로 링크를 다시 열면 이어서 합니다.

## 4. 테스트

```bash
npm test               # 규칙 엔진 24개 + 온라인 서버 로직 9개 (Node 18+)
npm i -D @electric-sql/pglite && npm run test:sql   # schema.sql을 실제 PostgreSQL(WASM)에 적용해 RLS 검사
npm run build:edge     # 엔진/AI/서버 로직 수정 후 Edge Function 파일 다시 만들기
npm run serve          # http://localhost:8080 로컬 실행
```

## 5. 규칙 해석 메모 (룰북 기준)
- **PLAY**: 룰북 Q&A("손패 전체를 낸다")대로 손의 카드를 모두 냅니다. 한 장씩 눌러 내거나 "모두 내기".
- **잡기**: 한 턴에 생물 1장 또는 전설 1장. 그물은 장당 햇빛/황혼 생물 1회 추가(전설 불가, 조건 동일, 전설 잡은 턴에도 가능). 그물 추가 잡기가 가능한 생물은 자동으로 그물 몫을 먼저 사용해 본 잡기(전설 포함)를 남깁니다.
- **판 생물**은 해역 더미 맨 아래로, **미끼**는 내 버림 더미로. 아이스박스는 판 생물에만 +1(장마다).
- **구매 후 시장**: 산 자리는 비워 뒀다가 구매가 끝나면 당겨 채우고, 정리 단계에서 맨 왼쪽을 장비 덱 아래로 보낸 뒤 다시 당겨 채웁니다.
- **종료**: 2인 3장 / 3·4인 2장, 또는 마지막 전설이 잡히면 라운드를 마저 끝냄. 동점 → 가장 깊은 전설의 해역 → 공동 승리.

## 6. 라이선스
- 게임 디자인·카드·규칙: Decklab, CC BY-NC 4.0 (비상업, 출처 표시). 상업적 배포·광고 수익화는 권리자 허가 없이는 하지 마세요.
- 아이콘 CC BY 3.0, 효과음 CC0 — 자세한 내용은 `CREDITS.md`.
