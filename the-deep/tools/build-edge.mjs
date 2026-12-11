// 엔진·AI·서버 로직·카드 데이터를 하나의 Edge Function 파일로 합친다.
// 실행: node tools/build-edge.mjs  →  supabase/functions/deep/index.ts
// (대시보드 Edge Functions 편집기에 이 파일 하나만 붙여 넣어도 배포됩니다)
import { readFileSync, writeFileSync, mkdirSync } from 'node:fs';
const root = new URL('..', import.meta.url);
const read = (p) => readFileSync(new URL(p, root), 'utf8');
const strip = (src) => src
  .replace(/^import[^;]+;\s*$/gm, '')
  .replace(/^export\s+(?=(async\s+)?function|const|let|class)/gm, '')
  .replace(/^export\s*\{[^}]*\};?\s*$/gm, '');
const data = JSON.parse(read('data/cards.json'));
const out = `// @ts-nocheck
// THE DEEP — Supabase Edge Function (자동 생성 파일: node tools/build-edge.mjs)
// 원작: THE DEEP by Decklab (CC BY-NC 4.0)
${read('server/edge-main.js').match(/^import[^;]+;$/m)[0]}

const CARD_DATA = ${JSON.stringify(data)};

// ===== js/engine.js =====
${strip(read('js/engine.js'))}
// ===== js/ai.js =====
${strip(read('js/ai.js'))}
// ===== server/core.js =====
${strip(read('server/core.js'))}
// ===== server/edge-main.js =====
${strip(read('server/edge-main.js'))}
`;
mkdirSync(new URL('supabase/functions/deep/', root), { recursive: true });
writeFileSync(new URL('supabase/functions/deep/index.ts', root), out);
console.log('생성: supabase/functions/deep/index.ts', (out.length / 1024).toFixed(1) + 'KB');
