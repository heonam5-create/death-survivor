// ▼ Firebase 콘솔 → 프로젝트 설정 → 내 앱(웹) 의 firebaseConfig 값을 그대로 붙여넣으세요. (README 2장 참고)
// 이 값들은 공개되어도 괜찮은 '식별자'입니다. 보안은 database.rules.json 규칙으로 지킵니다.
export const firebaseConfig = {
  apiKey: "",
  authDomain: "",
  databaseURL: "",          // 예: https://your-project-default-rtdb.asia-southeast1.firebasedatabase.app
  projectId: "",
  storageBucket: "",
  messagingSenderId: "",
  appId: "",
};

// ▼ (선택) 카카오 디벨로퍼스 JavaScript 키. 비워두면 휴대폰 공유창(Web Share) → 링크 복사 순으로 동작합니다.
export const KAKAO_JS_KEY = "";

// ▼ 공유 링크 기본 주소 (비워두면 현재 페이지 주소 사용)
export const SHARE_BASE_URL = "";
