export const TUNE = { normal: { thr: 0.15, minDeck: 8, coinEarly: 1.0, coinMid: 0.75, defW: 0.55 }, hard: { thr: 0.2, minDeck: 8, coinEarly: 0.4, coinMid: 0.3, defW: 0 } };
// THE DEEP — AI (사람과 같은 규칙, 엔진의 검사 함수로만 행동을 고름)
import { cardDef, catchCheck, legendCheck, buyCheck, scrapCheck, def, getData, legendsToEnd } from './engine.js';

// 내 덱 전체 통계 (자기 덱 구성은 실제 플레이어도 추적할 수 있는 정보)
function deckStats(s, pi) {
  const p = s.players[pi];
  const all = [...p.deck, ...p.hand, ...p.discard, ...p.play];
  const tot = { depth: 0, line: 0, coins: 0, draw: 0 };
  for (const u of all) {
    const d = cardDef(s, u);
    if (d.type === 'catch') { tot.depth += d.bait?.depth || 0; tot.line += d.bait?.line || 0; }
    else { tot.depth += d.depth || 0; tot.line += d.line || 0; tot.coins += d.coins || 0; tot.draw += d.draw || 0; }
  }
  return { tot, n: all.length };
}

// 노릴 전설과 가중치 계산
function weights(s, pi, level) {
  const P = TUNE[level] || TUNE.normal;
  const { tot, n } = deckStats(s, pi);
  const hand = 5;
  const exp = { depth: (tot.depth * hand) / n, line: (tot.line * hand) / n, coins: (tot.coins * hand) / n };
  const data = getData();
  const need = legendsToEnd(s.players.length);
  // 후보 전설: 공개된 전설
  let cands = s.legends.faceUp.filter(Boolean).map((u) => cardDef(s, u));
  if (!cands.length) cands = data.legends;
  // 고급: 상대가 거의 잡을 것 같은 전설은 피하고, 상대가 끝내기 직전이면 가까운 전설을 서두른다
  let best = null, bestGap = Infinity;
  for (const L of cands) {
    let gap = Math.max(0, L.depth - exp.depth) * 1.0 + Math.max(0, L.strength - exp.line) * 1.0;
    if (level === 'hard') gap += L.zone * 0.15; // 동률 시 더 깊은 전설이 유리하지만 어렵다 → 약하게 반영
    if (gap < bestGap) { bestGap = gap; best = L; }
  }
  const T = best || data.legends[0];
  const defD = Math.max(0, T.depth - exp.depth);
  const defL = Math.max(0, T.strength - exp.line);
  const myLegends = s.players[pi].legends.length;
  const oppMax = Math.max(0, ...s.players.filter((_, i) => i !== pi).map((p) => p.legends.length));
  // 시간 압박: 상대가 종료 직전이면 코인보다 즉시 깊이/줄 힘
  const late = s.endTriggered || oppMax >= need - 1 || myLegends >= need - 1;
  const w = {
    depth: 0.35 + defD * P.defW,
    line: 0.35 + defL * P.defW,
    coins: late ? 0.35 : (s.round <= 3 ? P.coinEarly : P.coinMid),
  };
  const avgCard = (tot.depth * w.depth + tot.line * w.line + tot.coins * w.coins) / n;
  w.draw = avgCard * 1.05;
  return { w, avg: avgCard, n, target: T, exp, late };
}

function cardValue(dfn, w, asBait = false) {
  if (dfn.type === 'catch' || asBait) {
    const b = dfn.bait || {};
    return (b.depth || 0) * w.depth + (b.line || 0) * w.line;
  }
  return (dfn.depth || 0) * w.depth + (dfn.line || 0) * w.line + (dfn.coins || 0) * w.coins + (dfn.draw || 0) * w.draw
    + (dfn.rule === 'icebox' ? 0.6 : 0) + (dfn.rule === 'net' ? 0.9 : 0);
}


export function aiAction(s, pi, level = 'normal', rnd = Math.random) {
  const p = s.players[pi];
  if (s.phase === 'play') {
    if (p.hand.length) return { type: 'play', uid: p.hand[0], p: pi };
    return { type: 'dive', p: pi };
  }
  if (s.phase === 'catch') {
    // 1) 전설을 잡을 수 있으면 잡는다 (가장 깊은 해역의 전설 우선 — 동점 규칙에 유리)
    let bestL = -1, bestZ = -1;
    s.legends.faceUp.forEach((u, slot) => {
      if (u && legendCheck(s, slot).ok) { const z = cardDef(s, u).zone; if (z > bestZ) { bestZ = z; bestL = slot; } }
    });
    if (bestL >= 0) return { type: 'legend', slot: bestL, p: pi };
    // 2) 생물
    const W = level === 'easy' ? null : weights(s, pi, level);
    let best = null;
    for (let z = 0; z < 5; z++) {
      const chk = catchCheck(s, z);
      if (!chk.ok) continue;
      const d = cardDef(s, s.zones[z].deck[0]);
      const sell = d.value + s.turn.icebox;
      const sellScore = level === 'easy' ? sell : sell * (W.late ? 0.5 : 0.62);
      const opts = [{ mode: 'sell', score: sellScore }];
      if (d.bait && level !== 'easy') {
        // 미끼 가치: 덱 평균보다 얼마나 좋은가 × 앞으로 뽑힐 횟수(대략)
        const gain = cardValue(d, W.w, true) - W.avg;
        const futureDraws = W.late ? 0.6 : Math.max(1, 5 - s.round * 0.35);
        opts.push({ mode: 'bait', score: gain * futureDraws });
      }
      for (const o of opts) if (!best || o.score > best.score) best = { zone: z, mode: o.mode, score: o.score };
    }
    if (best) return { type: 'catch', zone: best.zone, mode: best.mode, p: pi };
    return { type: 'endCatch', p: pi };
  }
  if (s.phase === 'buy') {
    const coins = s.turn.coins;
    // 구매 후보
    const opts = [];
    for (const id of Object.keys(s.basic)) { const c = buyCheck(s, 'basic', id); if (c.ok) opts.push({ source: 'basic', id, d: def(id) }); }
    s.market.forEach((u, i) => { if (u) { const c = buyCheck(s, 'market', i); if (c.ok) opts.push({ source: 'market', index: i, d: cardDef(s, u) }); } });
    if (opts.length && coins > 0) {
      let pick = null;
      if (level === 'easy') {
        // 초보: 살 수 있는 것 중 가장 비싼 장비(무작위 동률)
        opts.sort((a, b) => b.d.cost - a.d.cost || rnd() - 0.5);
        if (rnd() < 0.85) pick = opts[0];
      } else {
        const W = weights(s, pi, level);
        const gain = (o) => cardValue(o.d, W.w) - W.avg;
        {
          let bg = (TUNE[level] || TUNE.normal).thr;
          for (const o of opts) { const g = gain(o) + o.d.cost * 0.01; if (g > bg) { bg = g; pick = o; } }
        }
      }
      if (pick) return pick.source === 'basic' ? { type: 'buy', source: 'basic', id: pick.id, p: pi } : { type: 'buy', source: 'market', index: pick.index, p: pi };
    }
    // 시작 카드 제거
    if (s.turn.bought.length && !s.turn.scrapped) {
      const starters = p.play.filter((u) => scrapCheck(s, u).ok);
      if (starters.length) {
        if (level === 'easy') {
          if (rnd() < 0.6) return { type: 'scrap', uid: starters[Math.floor(rnd() * starters.length)], p: pi };
        } else {
          const W = weights(s, pi, level);
          let worst = null, wv = Infinity;
          for (const u of starters) { const v = cardValue(cardDef(s, u), W.w); if (v < wv) { wv = v; worst = u; } }
          // 덱이 너무 얇아지지 않게 (8장 이하이면 제거하지 않음)
          if (worst && W.n > (TUNE[level] || TUNE.normal).minDeck) return { type: 'scrap', uid: worst, p: pi };
        }
      }
    }
    return { type: 'endTurn', p: pi };
  }
  return null;
}
