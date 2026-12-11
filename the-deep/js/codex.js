// 게임 규칙 & 카드 도감
import { getData, def } from './engine.js';
import { cardEl, bigCardHTML, ic } from './cards-ui.js';
import { openModal } from './modal.js';

export const RULES_HTML = `
<section class="rules">
<h3>한눈에 보기</h3>
<p>다섯 해역으로 잠수해 그곳에 사는 생물을 잡고, 팔아서 더 좋은 장비를 삽니다. 깊은 어둠 어딘가에 <b>전설</b>이 있어요. 전설을 충분히 잡으면 승리!</p>
<p class="muted">2~4인 · 25~40분 · 12세 이상 · 원작 Decklab</p>
<h3>카드에 적힌 것</h3>
<ul><li>${ic('depth')} <b>깊이</b> — 얼마나 깊이 잠수할 수 있는지</li><li>${ic('line')} <b>줄 힘</b> — 얼마나 센 생물을 끌어올릴 수 있는지</li><li>${ic('coin')} <b>코인</b> — 장비를 사는 돈</li><li>${ic('draw')} <b>카드 뽑기</b> — 그만큼 카드를 뽑고, 그 카드도 냅니다</li><li>${ic('bait')} <b>미끼</b> — 미끼로 보관한 생물이 낼 때 주는 보너스</li></ul>
<h3>준비</h3>
<ol><li>해역 카드 5장을 햇빛 구역부터 해구까지 한 줄로 놓습니다.</li><li>생물을 해역별로 나눠 섞고 각 해역 아래에 뒷면으로 놓은 뒤, 맨 위 카드를 공개합니다.</li><li>전설 6장을 섞어 3장은 앞면, 나머지는 뒷면으로 둡니다.</li><li>기본 장비(납추·튼튼한 줄)를 앞면으로 놓고, 특수 장비를 섞어 장비 덱을 만든 뒤 5장을 공개해 <b>장비 시장</b>을 만듭니다.</li><li>각자 시작 덱(노 4, 손낚싯줄 4, 잔돈 2)을 섞고 5장을 뽑습니다.</li><li>가장 최근에 바다에 갔던 사람이 먼저, 시계 방향으로 진행합니다.</li></ol>
<h3>내 차례 (5단계)</h3>
<ol class="turn">
<li><b>카드 내기</b> — 손의 카드를 모두 내고 깊이·줄 힘·코인을 더합니다. 카드 뽑기가 있으면 뽑아서 그 카드도 냅니다. 덱이 떨어지면 버림 더미를 섞어 새 덱을 만듭니다.</li>
<li><b>잠수</b> — 깊이로 닿는 가장 깊은 해역과, 그보다 얕은 모든 해역에서 낚시할 수 있습니다.</li>
<li><b>잡기</b> — 닿는 해역의 앞면 생물 1장 또는 전설 1장을, 줄 힘이 그 힘 이상이면 잡습니다.
 <ul><li><b>팔기</b>: 가치만큼 이번 턴 코인에 더하고, 그 카드는 해역 더미 맨 아래로.</li><li><b>미끼로 보관</b>(미끼 보너스가 있는 생물만): 내 버림 더미에 넣습니다. 이제 내 덱의 카드가 되며, 낼 때마다 미끼 보너스만 줍니다(힘·가치 없음).</li><li><b>전설</b>은 내 앞에 앞면으로 둡니다.</li></ul>
 그 자리에 다음 카드를 공개합니다.</li>
<li><b>구매</b> — 코인으로 기본 장비와 시장의 장비를 원하는 만큼 삽니다. 산 카드는 버림 더미로. 하나라도 샀다면 이번 턴에 낸 시작 카드 1장을 게임에서 <b>제거</b>할 수 있습니다. 구매를 마치면 시장 카드를 왼쪽으로 밀고 장비 덱에서 오른쪽을 채웁니다.</li>
<li><b>정리</b> — 낸 카드를 모두 버리고 5장을 뽑습니다. 쓰지 않은 코인은 사라집니다. 시장이 흘러갑니다: 맨 왼쪽 장비를 장비 덱 맨 아래에 넣고, 나머지를 밀고, 채웁니다.</li></ol>
<h3>특수 규칙이 있는 장비</h3>
<ul><li><b>아이스박스</b>: 이번 턴에 파는 생물마다 1코인 더(2장이면 2코인 더). 미끼로 보관한 생물은 해당 없음.</li><li><b>그물</b>: 이번 턴 햇빛 또는 황혼 구역에서 생물을 한 번 더 잡을 수 있습니다(2장이면 2번). 그물로는 전설을 잡을 수 없고, 깊이·줄 힘 조건은 그대로 필요합니다. 전설을 잡은 턴에도 쓸 수 있어요.</li></ul>
<h3>게임 종료와 승리</h3>
<p>누군가 <b>3번째 전설</b>(2인) 또는 <b>2번째 전설</b>(3~4인)을 잡으면, 모두가 같은 횟수의 턴을 하도록 그 라운드를 마저 끝냅니다. 마지막 전설이 잡혀도 그 라운드를 끝내고 종료합니다.</p>
<p>전설이 가장 많은 사람이 승리. 동점이면 <b>가장 깊은 해역</b>의 전설을 가진 사람이, 그래도 같으면 함께 승리합니다.</p>
<h3>자주 묻는 질문</h3>
<dl><dt>손의 카드를 다 내야 하나요?</dt><dd>네. 매 턴 손패 전체를 냅니다.</dd><dt>코인을 다음 턴에 남길 수 있나요?</dt><dd>아니요. 턴이 끝나면 사라집니다.</dd><dt>가장 깊은 해역보다 얕은 곳에서도 낚시할 수 있나요?</dt><dd>네, 닿는 모든 해역에서 할 수 있어요.</dd><dt>전설은 깊이도 필요한가요?</dt><dd>네. 그 해역에 닿아야 하고 줄 힘도 그 힘 이상이어야 해요.</dd><dt>무엇을 제거할 수 있나요?</dt><dd>이번 턴에 낸 시작 카드 1장만, 무언가를 산 턴에만.</dd><dt>해역 더미가 다 떨어지면?</dt><dd>그 해역에서는 더 잡을 게 없어요.</dd><dt>장비 덱이나 기본 장비 더미가 떨어지면?</dt><dd>채울 수 있는 만큼만 채우고, 빈 더미는 살 수 없어요.</dd></dl>
<h3>팁</h3>
<ul><li>전설마다 깊이+줄 힘 합이 대략 11~12입니다. 바다뱀은 강한 줄과 얕은 깊이, 리바이어선은 깊은 잠수와 약한 줄이 필요해요. 노리는 전설에 맞춰 덱을 만드세요.</li><li>살 때마다 시작 카드를 제거하세요. 얇은 덱이 좋은 카드를 더 자주 뽑습니다.</li><li>미끼는 덱을 영원히 강하게 하지만, 팔았을 코인을 포기하는 것입니다.</li></ul>
</section>`;

export function renderCodex(root, onBack) {
  const D = getData();
  const groups = [
    { k: 'rules', n: '규칙' },
    { k: 'zones', n: '5개 해역', ids: D.zones.map((z) => z.id) },
    { k: 'catches', n: '일반 생물', ids: D.catches.map((c) => c.id), counts: Object.fromEntries(D.catches.map((c) => [c.id, c.count])) },
    { k: 'legends', n: '전설 생물', ids: D.legends.map((c) => c.id) },
    { k: 'starters', n: '시작 카드', ids: D.starters.map((c) => c.id), counts: Object.fromEntries(D.starters.map((c) => [c.id, c.countPerPlayer])) },
    { k: 'basic', n: '기본 장비', ids: D.basicGear.map((c) => c.id), counts: Object.fromEntries(D.basicGear.map((c) => [c.id, c.count])) },
    { k: 'special', n: '특수 장비', ids: D.specialGear.map((c) => c.id), counts: Object.fromEntries(D.specialGear.map((c) => [c.id, c.count])) },
  ];
  root.innerHTML = `<div class="page codex">
    <header class="page-head"><button class="btn ghost" data-back>← 돌아가기</button><h2>규칙 & 카드 도감</h2></header>
    <nav class="tabs">${groups.map((g, i) => `<button class="tab ${i === 0 ? 'on' : ''}" data-tab="${g.k}">${g.n}</button>`).join('')}</nav>
    <div class="codex-body"></div></div>`;
  const body = root.querySelector('.codex-body');
  const show = (k) => {
    root.querySelectorAll('.tab').forEach((t) => t.classList.toggle('on', t.dataset.tab === k));
    const g = groups.find((x) => x.k === k);
    if (k === 'rules') { body.innerHTML = RULES_HTML; return; }
    body.innerHTML = '';
    const grid = document.createElement('div'); grid.className = 'codex-grid';
    for (const id of g.ids) {
      const cell = document.createElement('button'); cell.className = 'codex-cell'; cell.dataset.def = id;
      const el = cardEl(id, null, 'md'); cell.appendChild(el);
      const d = def(id);
      const cnt = g.counts?.[id];
      cell.insertAdjacentHTML('beforeend', `<div class="cc-cap">${d.name}${cnt ? ` <small>×${cnt}${k === 'starters' ? ' (1인)' : ''}</small>` : ''}${d.cost !== undefined ? ` <small>${ic('coin')}${d.cost}</small>` : ''}</div>`);
      grid.appendChild(cell);
    }
    body.appendChild(grid);
    if (k === 'catches') body.insertAdjacentHTML('afterbegin', '<p class="muted">생물은 모두 실제 동물이에요(반딧불오징어·덤보문어·초거대 옆새우는 물고기가 아니어서 "생물"이라 불러요). 총 40장.</p>');
    if (k === 'legends') body.insertAdjacentHTML('afterbegin', '<p class="muted">전설은 신화와 뱃사람들의 이야기 속 존재예요. 잡으려면 그 해역의 깊이와 줄 힘이 모두 필요해요.</p>');
  };
  root.addEventListener('click', (e) => {
    if (e.target.closest('[data-back]')) return onBack();
    const t = e.target.closest('[data-tab]'); if (t) return show(t.dataset.tab);
    const c = e.target.closest('.codex-cell');
    if (c) {
      const id = c.dataset.def;
      openModal({ html: bigCardHTML(id) + exampleFor(def(id)), cls: 'card-modal', buttons: [{ label: '원본 카드', value: 'o' }, { label: '닫기', value: null, cls: 'primary' }] })
        .then((r) => { if (r === 'o') openModal({ html: `<img class="orig-full" src="assets/full/${id}.webp" alt="원본 카드">`, cls: 'card-modal' }); });
    }
  });
  show('rules');
}

function exampleFor(d) {
  let ex = '';
  if (d.type === 'catch') ex = `예: 깊이 ${getData().zones[d.zone].depth}, 줄 힘 ${d.strength}을(를) 모으면 잡을 수 있어요. 팔면 코인 ${d.value}개${d.bait ? ', 또는 미끼로 보관해 앞으로 계속 보너스를 받을 수 있어요' : ''}.`;
  else if (d.type === 'legend') ex = `예: 손패 합계가 깊이 ${d.depth} 이상, 줄 힘 ${d.strength} 이상인 턴에 잡을 수 있어요.`;
  else if (d.id === 'net') ex = '예: 그물을 낸 턴에 자정 구역의 독사고기를 잡고, 그물로 햇빛 구역의 정어리도 한 번 더 잡을 수 있어요.';
  else if (d.id === 'ice_box') ex = '예: 아이스박스를 낸 턴에 가치 6짜리 초롱아귀를 팔면 7코인을 받아요(아이스박스 자체의 코인 +1은 별도).';
  else if (d.draw) ex = `예: 이 카드를 내면 카드 ${d.draw}장을 더 뽑아 이번 턴에 함께 냅니다.`;
  else if (d.type === 'zone') ex = '';
  else if (d.cost !== undefined) ex = `예: 코인 ${d.cost}개가 있는 구매 단계에 살 수 있어요.`;
  return ex ? `<p class="example">${ex}</p>` : '';
}
