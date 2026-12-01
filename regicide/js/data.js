// ===== 카드 데이터 (첨부 카드 이미지 54장 기준) =====
'use strict';
var SUITS = ['S', 'H', 'D', 'C'];
var SUIT = {
  S: { ko: '스페이드', sym: '♠', pow: '방패', color: '#4f86b5', desc: '방패: 이번 적의 공격력을 공격 수치만큼 줄여요. 적을 쓰러뜨릴 때까지 계속 쌓여요.' },
  H: { ko: '하트', sym: '♥', pow: '치유', color: '#d4485e', desc: '치유: 버린 카드 더미를 섞어 공격 수치만큼 선술집 덱 맨 아래로 되돌려요.' },
  D: { ko: '다이아', sym: '♦', pow: '보급', color: '#e3a034', desc: '보급: 공격 수치만큼 카드를 뽑아요. 지금 플레이어부터 시계 방향으로 한 장씩, 손패가 가득 찬 사람은 건너뛰어요.' },
  C: { ko: '클럽', sym: '♣', pow: '2배', color: '#5fa451', desc: '2배 피해: 이번 공격의 피해가 2배가 돼요.' }
};
var RANKS = ['A', '2', '3', '4', '5', '6', '7', '8', '9', '10', 'J', 'Q', 'K'];
var NAMES = {
  AS: ['천산갑', 'Pangolin'], '2S': ['딩키', 'Dinky'], '3S': ['풀라드', 'Fulrad'], '4S': ['도나티르', 'Dhonatir'], '5S': ['토타라', 'Totara'],
  '6S': ['리', 'Lee'], '7S': ['타나실', 'Tanathil'], '8S': ['바이트', 'Bite'], '9S': ['벨로스', 'Belroth'], '10S': ['베가리안', 'Vegarian'],
  JS: ['노부타다', 'Nobutada'], QS: ['릴리스', 'Lilith'], KS: ['벡스', 'Vexx'],
  AH: ['사막여우', 'Fennec'], '2H': ['스프링클', 'Sprinkle'], '3H': ['아라벨라', 'Arabella'], '4H': ['크로주룸', 'Krozzurum'], '5H': ['푸리리', 'Puriri'],
  '6H': ['제임스', 'James'], '7H': ['엘라쇼르', 'Elashor'], '8H': ['브론즈', 'Bronze'], '9H': ['에라가르', 'Eragar'], '10H': ['카자간', 'Kazaghan'],
  JH: ['레톨두스', 'Letholdus'], QH: ['캐서린', 'Catherine'], KH: ['에드워드', 'Edward'],
  AD: ['올빼미', 'Owl'], '2D': ['피넛', 'Peanut'], '3D': ['메르위그', 'Merwig'], '4D': ['핀도이르', 'Findoir'], '5D': ['카히카테아', 'Kahikatea'],
  '6D': ['베아트리체', 'Beatrice'], '7D': ['리에린', 'Lierin'], '8D': ['플레임', 'Flame'], '9D': ['타즈보르', 'Tazbor'], '10D': ['니니', 'Nini'],
  JD: ['칼란나르', 'Kalannar'], QD: ['말리스', 'Malice'], KD: ['타스제어', 'Tathzaer'],
  AC: ['오소리', 'Badger'], '2C': ['위켓', 'Wicket'], '3C': ['테오도릭', 'Theodoric'], '4C': ['헤르보드', 'Herbod'], '5C': ['카우리', 'Kauri'],
  '6C': ['에즈미', 'Esme'], '7C': ['이르네하', 'Yrneha'], '8C': ['섀도', 'Shadow'], '9C': ['켈그락스', 'Qelgrax'], '10C': ['오네리아', 'Oneria'],
  JC: ['테즈푸르', 'Tezfur'], QC: ['호스틀라', 'Hostla'], KC: ['피르노드', 'Fyrnod'],
  JK1: ['광대', 'Jester'], JK2: ['광대', 'Jester']
};
var ROYAL = { J: { ko: '잭', atk: 10, hp: 20, val: 10 }, Q: { ko: '퀸', atk: 15, hp: 30, val: 15 }, K: { ko: '킹', atk: 20, hp: 40, val: 20 } };

function cRank(id) { return id.indexOf('JK') === 0 ? 'JK' : id.slice(0, -1); }
function cSuit(id) { return id.indexOf('JK') === 0 ? '' : id.slice(-1); }
function cVal(id) {
  var r = cRank(id);
  if (r === 'JK') return 0; if (r === 'A') return 1;
  if (ROYAL[r]) return ROYAL[r].val;
  return +r;
}
function isAce(id) { return cRank(id) === 'A'; }
function isJester(id) { return id.indexOf('JK') === 0; }
function isRoyal(id) { return !!ROYAL[cRank(id)]; }
function cName(id) { return NAMES[id] ? NAMES[id][0] : id; }
function cTitle(id) {
  if (isJester(id)) return '광대 ' + id.slice(2);
  var r = cRank(id), s = SUIT[cSuit(id)];
  var rk = r === 'A' ? '에이스' : ROYAL[r] ? ROYAL[r].ko : r;
  return s.ko + ' ' + rk;
}
function cImg(id) { return 'img/cards/' + id + '.webp'; }
function cEffect(id) {
  if (isJester(id)) return '값 0. 혼자서만 낼 수 있어요. 이번 적의 무늬 면역을 없애고, 피해를 주지 않으며, 적의 반격도 건너뛰어요. 그리고 다음에 행동할 사람을 직접 골라요. (1인 게임에서는 "손패를 모두 버리고 8장 새로 받기" 능력으로 2번 쓸 수 있어요.)';
  var r = cRank(id), s = SUIT[cSuit(id)];
  if (ROYAL[r]) return '적일 때: 공격력 ' + ROYAL[r].atk + ' · 체력 ' + ROYAL[r].hp + ', ' + s.ko + ' 능력에 면역. 쓰러뜨려 손패로 들어오면 값 ' + ROYAL[r].val + '짜리 공격 카드로 쓰고 ' + s.ko + ' 능력을 써요. 광대로 면역을 없앨 수 있어요.';
  var head = r === 'A' ? '동물 동료 · 값 1. 다른 카드 1장(광대 제외)과 함께 낼 수 있어요. ' : '공격 값 ' + r + '. ';
  return head + s.desc;
}
// 전체 54장
var ALL_CARDS = (function () { var a = []; SUITS.forEach(function (s) { RANKS.forEach(function (r) { a.push(r + s); }); }); a.push('JK1', 'JK2'); return a; })();
var HAND_SIZE = { 1: 8, 2: 7, 3: 6, 4: 5 };
var JESTERS = { 1: 0, 2: 0, 3: 1, 4: 2 };
