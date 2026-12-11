// 카드 그리기 (원본 PnP 일러스트 + 한국어 문구)
import { def, getData } from './engine.js';

export const ic = (k) => `<i class="ic ic-${k}" aria-hidden="true"></i>`;
const LABEL = { depth: '깊이', line: '줄 힘', coins: '코인', draw: '카드 뽑기' };

export function zoneOf(z) { return getData().zones[z]; }

export function statsHTML(d) {
  const parts = [];
  if (d.depth) parts.push(`<b>+${d.depth}</b>${ic('depth')}`);
  if (d.line) parts.push(`<b>+${d.line}</b>${ic('line')}`);
  if (d.coins) parts.push(`<b>+${d.coins}</b>${ic('coin')}`);
  if (d.draw) parts.push(`<b>+${d.draw}</b>${ic('draw')}`);
  return parts.join(' ');
}
export function baitHTML(b) {
  if (!b) return '';
  const p = [];
  if (b.depth) p.push(`+${b.depth}${ic('depth')}`);
  if (b.line) p.push(`+${b.line}${ic('line')}`);
  return `${ic('bait')}<span>미끼</span> ${p.join(' ')}`;
}
export function statsText(d) {
  const p = [];
  for (const k of ['depth', 'line', 'coins', 'draw']) if (d[k]) p.push(`${LABEL[k]} +${d[k]}`);
  return p.join(', ');
}

const TYPE_KO = { starter: '시작 카드', basic: '기본 장비', special: '특수 장비', catch: '생물', legend: '전설', zone: '해역' };

// 작은/중간 카드 요소
export function cardEl(defId, uid = null, extra = '') {
  const d = def(defId);
  const el = document.createElement('div');
  el.className = `card k-${d.type} ${extra}`;
  if (uid) el.dataset.uid = uid;
  el.dataset.def = defId;
  el.innerHTML = cardInner(d);
  return el;
}
export function cardInner(d) {
  if (d.type === 'zone') {
    return `<div class="c-art full"><img src="assets/art/${d.id}.webp" alt="" draggable="false"></div>
      <div class="c-zone-text"><div class="c-title">${d.name}</div><div class="c-sub">${d.real}</div><div class="c-reach">${ic('depth')} ${d.reach}</div></div>`;
  }
  if (d.type === 'legend') {
    const z = zoneOf(d.zone);
    return `<div class="c-art full"><img src="assets/art/${d.id}.webp" alt="" draggable="false"></div>
      <div class="c-legend-text"><div class="c-kicker">전설</div><div class="c-title">${d.name}</div>
      <div class="c-band" style="--zc:${z.color}">${z.name}</div>
      <div class="c-req">${ic('depth')}${d.depth} · ${ic('line')}${d.strength}</div></div>`;
  }
  if (d.type === 'catch') {
    const z = zoneOf(d.zone);
    return `<div class="c-art"><img src="assets/art/${d.id}.webp" alt="" draggable="false"></div>
      <div class="c-band" style="--zc:${z.color}">${z.name}</div>
      <div class="c-name">${d.name}</div>
      <div class="c-stats ${d.bait ? '' : 'none'}">${d.bait ? baitHTML(d.bait) : `${ic('line')}${d.strength} · ${ic('coin')}${d.value}`}</div>`;
  }
  // 시작 카드 / 장비
  return `<div class="c-art green"><img src="assets/art/${d.id}.webp" alt="" draggable="false"></div>
    <div class="c-band gear">${TYPE_KO[d.type]}</div>
    <div class="c-name">${d.name}</div>
    <div class="c-stats">${statsHTML(d)}${d.rule ? `<span class="c-rule-dot" title="특수 효과">✦</span>` : ''}</div>`;
}

export function backEl(kind = 'catch', count = null, extra = '') {
  const el = document.createElement('div');
  el.className = `card back back-${kind} ${extra}`;
  el.innerHTML = `<img src="assets/art/back_${kind === 'legend' ? 'legend' : 'catch'}.webp" alt="" draggable="false">${count !== null ? `<span class="cnt">${count}</span>` : ''}`;
  return el;
}

// 큰 카드 + 설명 (미리보기/도감)
export function describe(d) {
  const z = d.zone !== undefined && d.type !== 'zone' ? zoneOf(d.zone) : null;
  const rows = [];
  if (d.type === 'catch') {
    rows.push(`<li>${ic('line')} <b>힘 ${d.strength}</b> — 줄 힘이 ${d.strength} 이상이어야 잡을 수 있어요.</li>`);
    rows.push(`<li>${ic('coin')} <b>가치 ${d.value}</b> — 팔면 이번 턴 코인 +${d.value}.</li>`);
    rows.push(`<li>${ic('depth')} <b>${z.name}</b> — 깊이 ${z.depth} 이상이면 닿아요.</li>`);
    rows.push(d.bait ? `<li>${ic('bait')} <b>미끼 보너스</b> ${baitText(d.bait)} — 미끼로 보관하면 내 덱에 들어가고, 낼 때마다 이 보너스만 줍니다(힘·가치는 없음).</li>`
      : `<li>${ic('bait')} 미끼 보너스가 없어 <b>팔기만</b> 할 수 있어요.</li>`);
  } else if (d.type === 'legend') {
    rows.push(`<li>${ic('depth')} <b>${z.name}</b> — 깊이 ${d.depth} 이상 필요.</li>`);
    rows.push(`<li>${ic('line')} <b>힘 ${d.strength}</b> — 줄 힘 ${d.strength} 이상 필요.</li>`);
    rows.push(`<li>${ic('legend')} 잡으면 내 앞에 공개해 둡니다. 전설 수로 승부를 가려요.</li>`);
  } else if (d.type === 'zone') {
    rows.push(`<li>${ic('depth')} <b>${d.reach}</b> · 실제 수심 ${d.real}</li>`);
  } else {
    if (d.cost !== undefined) rows.push(`<li>${ic('coin')} <b>가격 ${d.cost}코인</b></li>`);
    const g = statsText(d);
    if (g) rows.push(`<li>낼 때: <b>${g}</b></li>`);
    if (d.draw) rows.push(`<li>${ic('draw')} 카드를 ${d.draw}장 뽑고, 뽑은 카드도 이번 턴에 냅니다.</li>`);
    if (d.ruleText) rows.push(`<li class="rule">✦ ${d.ruleText}</li>`);
    if (d.type === 'starter') rows.push(`<li>장비를 산 턴에, 이번 턴에 낸 시작 카드 1장을 게임에서 <b>제거</b>할 수 있어요.</li>`);
  }
  return `<div class="desc"><div class="d-type">${TYPE_KO[d.type]}${d.en ? ` · <span class="en">${d.en}</span>` : ''}</div>
    <h3>${d.name}</h3><ul>${rows.join('')}</ul>${d.flavor ? `<p class="flavor">${d.flavor}</p>` : ''}</div>`;
}
export function baitText(b) { return [b.depth ? `깊이 +${b.depth}` : '', b.line ? `줄 힘 +${b.line}` : ''].filter(Boolean).join(', '); }

export function bigCardHTML(defId, showOriginal = false) {
  const d = def(defId);
  return `<div class="big-wrap">
    <div class="big-card ${showOriginal ? 'orig' : ''}">
      <div class="card k-${d.type} big">${cardInner(d)}</div>
      <img class="orig-img" src="assets/full/${d.id}.webp" alt="${d.en || ''} 원본 카드" loading="lazy">
    </div>
    ${describe(d)}
  </div>`;
}
