// ===== 배포 설정 — 여기만 바꾸면 됩니다 =====
// Supabase 대시보드 → Project Settings → API 에서 복사하세요.
// anon(public) 키는 공개되어도 되는 키입니다. service_role 키는 절대 넣지 마세요.
export const CONFIG = {
  SUPABASE_URL: '',        // 예: 'https://abcdxyz.supabase.co'
  SUPABASE_ANON_KEY: '',   // 예: 'eyJhbGciOi...'
  EDGE_FUNCTION: 'deep',   // 배포한 Edge Function 이름
  // (선택) 카카오 JavaScript 키 — 넣으면 카카오톡 공유 카드(그림+버튼)로 보냅니다.
  // 비워 두면 휴대폰 공유창(카카오톡 선택 가능) 또는 링크 복사를 사용합니다.
  KAKAO_JS_KEY: '',
  // 공유 미리보기 이미지(절대 주소). GitHub Pages 주소에 맞게 바꾸세요.
  SHARE_IMAGE: 'https://heonam5-create.github.io/death-survivor/the-deep/assets/og.jpg',
};
