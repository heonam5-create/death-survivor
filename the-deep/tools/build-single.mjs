// 원클릭 실행 파일: 모든 JS·CSS·카드 데이터·그림·효과음을 HTML 한 파일에 넣는다.
// 실행: node tools/build-single.mjs  →  dist/THE-DEEP.html (더블클릭으로 바로 실행, 서버 불필요)
import { readFileSync, writeFileSync, mkdirSync, readdirSync } from 'node:fs';
const root = new URL('..', import.meta.url);
const read = (p) => readFileSync(new URL(p, root), 'utf8');
const b64 = (p) => readFileSync(new URL(p, root)).toString('base64');
const MIME = { webp: 'image/webp', png: 'image/png', jpg: 'image/jpeg', mp3: 'audio/mpeg', svg: 'image/svg+xml' };
const uri = (p) => `data:${MIME[p.split('.').pop()]};base64,${b64(p)}`;

const assets = {};
for (const dir of ['art', 'full', 'sfx', 'bgm']) for (const f of readdirSync(new URL(`assets/${dir}/`, root))) if (/\.(webp|mp3)$/.test(f)) assets[`assets/${dir}/${f}`] = uri(`assets/${dir}/${f}`);
assets['assets/hero.webp'] = uri('assets/hero.webp');

const ORDER = ['config', 'store', 'engine', 'ai', 'cards-ui', 'fx', 'audio', 'modal', 'game-view', 'local', 'tutorial', 'codex', 'online', 'app'];
const ASSET_RE = /(?<![\w/.])assets\/((?:[^"'`\s)$]|\$\{[^}]*\})+?\.(?:webp|mp3|png|jpg))/g;
const strip = (src) => src
  .replace(/^import[^;]+;\s*$/gm, '')
  .replace(/^export\s+(?=(async\s+)?function|const|let|class)/gm, '')
  .replace(/^export\s*\{[^}]*\};?\s*$/gm, '')
  .replace(ASSET_RE, (m, p) => '${A(`assets/' + p + '`)}');
const engineExports = [...read('js/engine.js').matchAll(/^export\s+(?:async\s+)?(?:function|const|let|class)\s+(\w+)/gm)].map((m) => m[1]);
let js = ORDER.map((m) => `// ===== js/${m}.js =====\n${strip(read(`js/${m}.js`))}` + (m === 'engine' ? `\nconst E = { ${engineExports.join(', ')} };\n` : '')).join('\n');
js = js.replace("await (await fetch('data/cards.json')).json()", 'CARD_DATA');
if (js.includes("fetch('data/cards.json')")) throw new Error('카드 데이터 치환 실패');

let css = read('css/style.css').replace(/url\(\.\.\/assets\/icons\/([\w-]+)\.svg\)/g, (m, n) => `url("${uri(`assets/icons/${n}.svg`)}")`);

let html = read('index.html')
  .replace('<link rel="stylesheet" href="css/style.css">', () => `<style>\n${css}\n</style>`)
  .replace(/<link rel="(icon|apple-touch-icon)" href="assets\/icon.png">/g, (m, r) => `<link rel="${r}" href="${uri('assets/icon.png')}">`)
  .replace('<script type="module" src="js/app.js"></script>', () => `<script>window.__ASSETS__=${JSON.stringify(assets)};</script>
<script type="module">
const ASSETS = window.__ASSETS__; const A = (p) => ASSETS[p] || p;
const CARD_DATA = ${read('data/cards.json')};
${js}
</script>`);
mkdirSync(new URL('dist/', root), { recursive: true });
writeFileSync(new URL('dist/THE-DEEP.html', root), html);
console.log('생성: dist/THE-DEEP.html', (html.length / 1024 / 1024).toFixed(2) + 'MB');
