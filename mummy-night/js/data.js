// 미라의 밤 — 손님(캐릭터) 데이터 (룰북 v4 기준 한글판)
export const GUESTS = {
  mummy:   { name: '미라',           adv: false, hide: 'always', short: '얼굴 가림 · 질문엔 항상 "아니요" · 수수께끼 손님 불가',
             desc: '모든 게임에 반드시 들어갑니다. 수수께끼 손님이 될 수 없습니다.\n춤출 때 얼굴을 가립니다.\n모든 질문에 "아니요"라고 속삭입니다. (고발에는 정직하게 답합니다.)' },
  arch:    { name: '고고학자',       adv: false, hide: 'never',  short: '춤 신청 무조건 수락 · 첫 고발은 미라만 맞히면 승리',
             desc: '모든 춤 신청을 받아야 합니다.\n처음 고발할 때는 미라 고발 카드 1장만 사용합니다. 그 사람이 미라가 맞으면 승리합니다.' },
  cat:     { name: '고양이 도둑',    adv: false, hide: 'never',  short: '얼굴 가린 상대와 춤춘 뒤 그 사람만 고발 가능',
             desc: '춤추는 내내 얼굴을 가린 사람과 춤을 춘 뒤, 정체를 밝히고 그 사람 한 명만 고발할 수 있습니다. 맞히면 승리합니다.' },
  garg:    { name: '가고일',         adv: false, hide: 'never',  short: '다른 사람들의 춤에 끼어들 수 있음',
             desc: '자신이 끼어 있지 않은 어떤 춤에든, 춤추는 사람들에게 정체를 보여 주고 끼어들 수 있습니다.' },
  sarc:    { name: '석관',           adv: false, hide: 'always', short: '얼굴 가림 · 춤 신청 무조건 수락 · 질문엔 항상 "네"',
             desc: '춤출 때 얼굴을 가립니다.\n모든 춤 신청을 받아야 합니다.\n모든 질문에 "네"라고 속삭입니다. (고발에는 정직하게 답합니다.)' },
  sasq:    { name: '사스콰치',       adv: false, hide: 'sasq',   short: '이웃과 춤출 때만 얼굴 공개 · 그때 수수께끼 손님 엿보기',
             desc: '이웃(양옆 자리)이 춤에 있거나 끼어들면 얼굴을 보여 주고, 아니면 얼굴을 가립니다.\n얼굴을 보여 준 춤에서는 수수께끼 손님 1장을 몰래 볼 수 있습니다.' },
  anubis:  { name: '아누비스 석상',  adv: false, hide: 'always', short: '얼굴 가림 · 춤 거절당하면 수수께끼 공개 후 고발해야 함',
             desc: '춤출 때 얼굴을 가립니다.\n춤 신청을 거절당하면, 수수께끼 손님 1장을 공개한 뒤 반드시 고발해야 합니다.' },
  mirror:  { name: '마법 거울',      adv: true,  hide: 'never',  short: '함께 춤추는 모두 얼굴 공개 · 춤 신청 불가',
             desc: '마법 거울과 함께하는 춤에서는 얼굴을 가리는 손님도 얼굴을 보여야 합니다.\n춤을 신청할 수 없습니다.' },
  phantom: { name: '박물관의 유령',  adv: true,  hide: 'always', short: '얼굴 가림 · "아니요" 답한 뒤 질문자만 고발 가능',
             desc: '춤출 때 얼굴을 가립니다.\n질문에 "아니요"라고 속삭인 뒤, 정체를 밝히고 질문한 사람 한 명만 고발할 수 있습니다. 맞히면 승리합니다.' },
  dorian:  { name: '도리언 그레이의 초상', adv: true, hide: 'always', short: '얼굴 가림 · 춤 신청 불가 · 춤 중 수수께끼와 카드 교체',
             desc: '춤출 때 얼굴을 가립니다. 춤을 신청할 수 없습니다.\n춤추는 중에 얼굴을 보여 주고 뒷면인 수수께끼 손님 카드를 가져올 수 있습니다. 그 자리엔 도리언 카드를 뒷면으로 놓고, 남은 게임은 새 손님으로 플레이합니다.' },
};
export const ORDER = ['mummy', 'arch', 'cat', 'garg', 'sarc', 'sasq', 'anubis', 'mirror', 'phantom', 'dorian'];
export const BASIC = ORDER.filter(k => !GUESTS[k].adv);
export const ADV = ORDER.filter(k => GUESTS[k].adv);
export const HIDERS = ['mummy', 'sarc', 'anubis', 'phantom', 'dorian', 'sasq'];
export const guestCount = n => ({ 4: 6, 5: 7, 6: 7, 7: 8, 8: 9 })[n];
export const mysteryCount = n => (n <= 5 ? 2 : 1);
export const gname = k => (GUESTS[k] ? GUESTS[k].name : '?');
export const img = { guest: k => `assets/cards/g_${k}.webp`, acc: k => `assets/cards/acc_${k}.webp`, back: 'assets/cards/back.webp', yes: 'assets/cards/w_yes.webp?v=4', no: 'assets/cards/w_no.webp?v=4' };

// 룰북 "조합 규칙"을 지키는지 검사
export function validSet(set, n) {
  if (set.length !== guestCount(n)) return '손님 수가 맞지 않습니다 (' + guestCount(n) + '명 필요).';
  if (!set.includes('mummy')) return '미라는 반드시 포함해야 합니다.';
  const hiders = set.filter(k => HIDERS.includes(k)).length;
  if (hiders < 2) return '얼굴을 가리는 손님이 미라 말고 1명 이상 더 있어야 합니다.';
  if ((set.includes('cat') || set.includes('mirror')) && hiders < 3) return '고양이 도둑·마법 거울이 있으면 얼굴 가리는 손님이 3명 이상 필요합니다.';
  return null;
}
export function randomSet(n, useAdv) {
  const need = guestCount(n);
  for (let tries = 0; tries < 500; tries++) {
    let pool = (useAdv ? ORDER : BASIC).filter(k => k !== 'mummy');
    const pick = ['mummy'];
    shuffle(pool);
    // 기본 손님만으로 모자라면(7~8인) 고급 손님을 보충
    if (!useAdv && pool.length < need - 1) { const extra = shuffle(ADV.slice()); pool = pool.concat(extra); }
    for (const k of pool) { if (pick.length >= need) break; pick.push(k); }
    if (!validSet(pick, n)) return ORDER.filter(k => pick.includes(k));
  }
  return ORDER.slice(0, need);
}
export function shuffle(a) { for (let i = a.length - 1; i > 0; i--) { const j = Math.floor(Math.random() * (i + 1)); [a[i], a[j]] = [a[j], a[i]]; } return a; }
export const BOT_NAMES = ['클레오', '하워드', '네페르', '빅토르', '루시', '아멘', '에블린', '오스카', '세티', '마거릿', '라미스', '앨버트'];
