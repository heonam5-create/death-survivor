/* FISHING LEGEND — 게임 데이터 (로직과 분리된 순수 데이터) */
window.FL = window.FL || {};
FL.VERSION = '1.1.0';

FL.DATA = (function () {
  const RARITY = [
    { id: 0, name: '일반', color: '#c9c9c9', mult: 1.0, xp: 1 },
    { id: 1, name: '고급', color: '#62d36a', mult: 1.5, xp: 1.8 },
    { id: 2, name: '희귀', color: '#4aa8ff', mult: 2.4, xp: 3.2 },
    { id: 3, name: '영웅', color: '#b872ff', mult: 4.0, xp: 5.8 },
    { id: 4, name: '전설', color: '#ffb22e', mult: 7.0, xp: 10.5 },
    { id: 5, name: '신화', color: '#ff4f6a', mult: 12.0, xp: 19 },
  ];
  const SPAWN_W = [100, 45, 18, 7, 2.6, 0.9];

  const TIMES = [
    { id: 'morning', name: '아침', from: 5, to: 9 },
    { id: 'day', name: '낮', from: 9, to: 17 },
    { id: 'evening', name: '저녁', from: 17, to: 20 },
    { id: 'night', name: '밤', from: 20, to: 29 },
  ];
  // 날씨 12종. base: 어종 선호도(물고기 weather 표)를 찾을 때 대신 쓰는 기본 날씨
  // bite: 입질 배율, force: 물고기 힘 배율, rough: 낚시복 폭풍 저항 적용, rare: 희귀 유인 보너스
  // 장점과 단점이 함께 있도록 설계 (나쁜 날씨 = 무조건 좋은 물고기 X)
  const WEATHERS = {
    clear: { name: '맑음', icon: 'sun', force: 1.0, bite: 1.0, wind: [1, 3], desc: '기본 출현 · 빛이 깊이 들어와 시야가 좋다' },
    cloudy: { name: '흐림', icon: 'cloud', force: 1.0, bite: 1.1, wind: [3, 5], mid: 1.2, desc: '중형 어종(고급·희귀) 활동 증가' },
    rain: { name: '약한 비', icon: 'rain', force: 1.03, bite: 1.15, wind: [3, 6], desc: '비를 좋아하는 어종 증가 · 입질 약간 증가' },
    shower: { name: '소나기', icon: 'shower', base: 'rain', force: 1.08, bite: 1.25, wind: [5, 9], prefBoost: 1.25, desc: '입질 활발 · 물이 흐려지고 물고기 힘 증가' },
    wind: { name: '강풍', icon: 'wind', base: 'cloudy', force: 1.05, bite: 1.0, wind: [10, 15], surface: 1.35, deep: 0.85, desc: '표층(얕은 곳) 어종 증가 · 찌와 줄이 흔들린다' },
    storm: { name: '폭풍우', icon: 'storm', force: 1.2, bite: 1.0, wind: [15, 22], rough: 1, big: 1.45, small: 0.8, desc: '대형 어종 증가 · 물고기 힘↑ · 작은 어종 감소' },
    thunder: { name: '천둥번개', icon: 'thunder', base: 'storm', force: 1.22, bite: 0.85, wind: [12, 18], rough: 1, rare: 0.25, desc: '희귀 어종 이벤트 · 번개에 물고기가 놀라 입질 감소' },
    fog: { name: '안개', icon: 'fog', force: 1.0, bite: 1.05, wind: [0, 1], stealth: 1.6, desc: '은신성 어종(장어·메기·넙치류 등) 증가' },
    mist: { name: '새벽 안개', icon: 'mist', base: 'fog', force: 1.0, bite: 1.15, wind: [0, 1], dawn: 1.45, desc: '새벽 활동 어종 증가 · 해가 뜨면 걷힌다' },
    snow: { name: '눈', icon: 'snow', force: 1.0, bite: 0.9, wind: [2, 5], cold: 1.45, desc: '냉수성 어종 증가 · 전체 입질은 약간 감소' },
    blizzard: { name: '폭설', icon: 'blizzard', base: 'snow', force: 1.15, bite: 0.75, wind: [18, 26], rough: 1, cold: 1.3, coldRare: 1.9, desc: '희귀 겨울 어종 이벤트 · 입질 크게 감소 · 시야 제한' },
    rainbow: { name: '무지개', icon: 'rainbow', base: 'clear', force: 1.0, bite: 1.1, wind: [1, 3], rare: 0.3, desc: '비 갠 뒤 잠깐 · 희귀 어종 출현 보너스' },
  };
  // 은신성 어종(안개) · 새벽 활동 어종(새벽 안개) · 냉수성 어종(눈·폭설)
  const STEALTH = ['eel', 'catfish', 'snakehead', 'giantcat', 'mandarin', 'flounder', 'dodari', 'rockfish', 'halibut', 'angler', 'grouper', 'lenok'];
  const COLD = ['masu', 'trout', 'lenok', 'kkeokji', 'cod', 'salmon', 'kingcrab', 'arcticchar', 'halibut', 'sablefish', 'blackporgy', 'hairtail'];
  const SEASONS = ['봄', '여름', '가을', '겨울'];

  // 행동 패턴 키: run(좌우 도주) dive(급강하) circle(원형 회전) burst(순간 가속)
  // long(긴 저항) turn(방향 전환) rest(휴식) — 마지막 탈출(last)은 체력 저하 시 자동 발동
  // look: shape, c:[등, 옆, 배, 지느러미, 강조], pat: 무늬
  const F = [];
  function fish(id, name, region, rarity, len, wt, price, depth, opt) {
    F.push(Object.assign({
      id, name, region, rarity, len, wt, price, depth,
      times: {}, weather: {}, baits: ['worm'], force: 3, speed: 1, escape: 0.2,
      pat: { rest: 3, run: 2 }, look: {}, desc: '', sprite: 24,
    }, opt));
  }

  // ───── 초보자의 호수 ─────
  fish('crucian', '붕어', 'lake', 0, [12, 38], [0.1, 1.3], 24, [1, 9], {
    times: { morning: 1.4, evening: 1.3 }, baits: ['worm', 'paste'], force: 2.6, speed: 0.9, escape: 0.15,
    pat: { rest: 4, run: 2, turn: 1 }, sprite: 18,
    look: { shape: 'deep', c: ['#3e4a24', '#8f8a44', '#ddd49c', '#5b5230', '#b5a65a'], pat: 'scales' },
    desc: '어느 물가에서나 만날 수 있는 낚시의 시작.'
  });
  fish('carp', '잉어', 'lake', 1, [30, 95], [1, 13], 110, [2, 11], {
    baits: ['paste', 'worm'], force: 8, speed: 0.85, escape: 0.3,
    pat: { long: 3, run: 2, rest: 2, dive: 1 }, sprite: 34,
    look: { shape: 'deep', c: ['#56461f', '#b88f38', '#ead9a2', '#8b5a2a', '#d8a848'], pat: 'scales', whisk: 1 },
    desc: '묵직한 힘으로 오래 버티는 호수의 터줏대감.'
  });
  fish('catfish', '메기', 'lake', 1, [30, 100], [0.5, 9], 130, [5, 12], {
    times: { night: 2.2, evening: 1.3, day: 0.5 }, weather: { rain: 1.6, storm: 1.4 }, baits: ['worm', 'shrimp'],
    force: 9, speed: 0.8, escape: 0.25, pat: { dive: 3, long: 2, rest: 2 }, sprite: 34,
    look: { shape: 'cat', c: ['#2c281f', '#59513f', '#bab29b', '#3a3428', '#7a6c54'], pat: 'mottled', whisk: 2 },
    desc: '밤과 비를 좋아하는 바닥의 사냥꾼.'
  });
  fish('bass', '배스', 'lake', 1, [20, 62], [0.2, 4.5], 85, [1, 6], {
    times: { morning: 1.3, evening: 1.4 }, baits: ['lure', 'worm'], force: 6, speed: 1.4, escape: 0.35,
    pat: { run: 3, burst: 2, turn: 2, rest: 1 }, sprite: 24,
    look: { shape: 'fusi', c: ['#35552a', '#89a05e', '#e2e2ba', '#48683a', '#2a3a1c'], pat: 'blotch' },
    desc: '루어에 공격적으로 달려드는 포식자.'
  });
  fish('bluegill', '블루길', 'lake', 0, [10, 25], [0.05, 0.4], 14, [1, 5], {
    baits: ['worm', 'paste'], force: 1.8, speed: 1.2, escape: 0.15, pat: { run: 2, turn: 2, rest: 3 }, sprite: 16,
    look: { shape: 'deep', c: ['#2b4858', '#6b8b6b', '#e9b04f', '#3a5a5a', '#1a2430'], pat: 'bars', ear: 1 },
    desc: '작지만 입질이 활발한 호수의 단골.'
  });
  fish('eel', '장어', 'lake', 2, [40, 105], [0.3, 2.6], 380, [6, 12], {
    times: { night: 3, evening: 1.2, day: 0.2, morning: 0.4 }, weather: { rain: 1.5 }, baits: ['worm', 'shrimp'],
    force: 7, speed: 1.1, escape: 0.4, pat: { circle: 3, dive: 2, long: 2, rest: 1 }, sprite: 40,
    look: { shape: 'eel', c: ['#283020', '#5a6030', '#c8c08e', '#3a4224', '#80884a'], pat: 'none' },
    desc: '밤에만 모습을 드러내는 미끄러운 몸부림.'
  });
  fish('snakehead', '가물치', 'lake', 2, [40, 92], [1, 8], 330, [1, 5], {
    times: { day: 1.3, evening: 1.2 }, baits: ['lure', 'worm'], force: 12, speed: 1.3, escape: 0.45,
    pat: { burst: 3, run: 2, turn: 2, rest: 1 }, sprite: 32,
    look: { shape: 'long', c: ['#29291d', '#6a6a48', '#c9c9a8', '#3a3a28', '#151510'], pat: 'snake' },
    desc: '수초 사이에서 폭발적으로 튀어나오는 맹수.'
  });

  // ───── 산속 계곡 ─────
  fish('masu', '산천어', 'valley', 0, [15, 36], [0.1, 0.6], 55, [0.5, 4], {
    times: { morning: 1.6 }, baits: ['worm', 'lure'], force: 3.5, speed: 1.5, escape: 0.25,
    pat: { run: 3, turn: 2, rest: 2 }, sprite: 20,
    look: { shape: 'fusi', c: ['#38483a', '#b2baa8', '#f1f1e8', '#5a6a58', '#4a5a7a'], pat: 'parr' },
    desc: '차가운 계곡물에 사는 은빛 송어.'
  });
  fish('trout', '송어', 'valley', 1, [25, 72], [0.3, 5.5], 150, [1, 6], {
    baits: ['lure', 'shrimp', 'worm'], force: 7, speed: 1.4, escape: 0.35,
    pat: { burst: 2, turn: 2, run: 2, rest: 2 }, sprite: 26,
    look: { shape: 'fusi', c: ['#485a38', '#c8b0a4', '#f1e9e0', '#6a7a54', '#d86a7a'], pat: 'rainbow' },
    desc: '무지갯빛 옆줄을 가진 계곡의 인기 어종.'
  });
  fish('lenok', '열목어', 'valley', 2, [30, 82], [0.5, 5], 460, [2, 7], {
    times: { morning: 1.5, evening: 1.5, day: 0.7 }, weather: { fog: 1.6, cloudy: 1.3 }, baits: ['lure', 'shrimp'],
    force: 10, speed: 1.3, escape: 0.4, pat: { run: 3, long: 2, turn: 1, rest: 1 }, sprite: 30,
    look: { shape: 'fusi', c: ['#4a3826', '#a87a58', '#e9d8c8', '#6a4a34', '#c03030'], pat: 'spots', redEye: 1 },
    desc: '눈이 붉게 빛나는 천연기념 냉수어.'
  });
  fish('kkeokji', '꺽지', 'valley', 0, [10, 26], [0.05, 0.35], 38, [1, 5], {
    baits: ['worm', 'shrimp'], force: 2.8, speed: 1.1, escape: 0.2, pat: { rest: 3, run: 2, dive: 1 }, sprite: 17,
    look: { shape: 'deep', c: ['#363626', '#7a7456', '#c9c198', '#4a4a34', '#2a70b0'], pat: 'bars', ear: 2 },
    desc: '아가미 뚜껑의 푸른 반점이 특징인 토종어.'
  });
  fish('zacco', '피라미', 'valley', 0, [8, 18], [0.01, 0.08], 11, [0.3, 2.5], {
    baits: ['worm', 'paste'], force: 1.2, speed: 1.6, escape: 0.15, pat: { run: 3, turn: 3, rest: 1 }, sprite: 14,
    look: { shape: 'fusi', c: ['#485868', '#a8c0c8', '#f1f1f1', '#6a8090', '#d07080'], pat: 'bars' },
    desc: '계곡 여울을 떼지어 누비는 작은 물고기.'
  });
  fish('giantcat', '대형 메기', 'valley', 3, [80, 185], [8, 48], 2200, [4, 8], {
    times: { night: 2.5, evening: 1.3, day: 0.3 }, weather: { rain: 1.8, storm: 2.6 }, baits: ['shrimp', 'worm'],
    force: 24, speed: 0.9, escape: 0.5, pat: { dive: 3, long: 3, run: 1, rest: 1 }, sprite: 64,
    look: { shape: 'cat', c: ['#211e18', '#4a4436', '#a8a08a', '#2a2620', '#6a5c48'], pat: 'mottled', whisk: 3 },
    desc: '폭풍우 치는 밤, 계곡 소(沼)의 주인.'
  });
  fish('mandarin', '쏘가리', 'valley', 2, [20, 56], [0.2, 2.6], 500, [2, 7], {
    times: { night: 1.6, evening: 1.3 }, baits: ['lure', 'shrimp'], force: 8, speed: 1.3, escape: 0.4,
    pat: { burst: 2, turn: 2, run: 2, rest: 2 }, sprite: 26,
    look: { shape: 'fusi', c: ['#86763a', '#c8b060', '#f1e1b0', '#9a8040', '#3a2a14'], pat: 'leopard' },
    desc: '표범 무늬를 두른 강의 귀족.'
  });

  // ───── 해안 항구 ─────
  fish('seabass', '농어', 'harbor', 1, [40, 102], [1, 9], 210, [1, 12], {
    times: { evening: 1.5, night: 1.3 }, weather: { storm: 1.4, rain: 1.2 }, baits: ['lure', 'shrimp'],
    force: 11, speed: 1.5, escape: 0.4, pat: { run: 3, burst: 2, turn: 2, rest: 1 }, sprite: 36,
    look: { shape: 'fusi', c: ['#485866', '#b8c4cc', '#f1f5f5', '#5a6a78', '#2a3440'], pat: 'dots' },
    desc: '파도가 거칠수록 활발해지는 은빛 사냥꾼.'
  });
  fish('flounder', '광어', 'harbor', 1, [30, 92], [0.5, 8.5], 290, [8, 30], {
    baits: ['shrimp', 'sardine'], force: 10, speed: 0.9, escape: 0.3, pat: { dive: 3, long: 2, rest: 3 }, sprite: 32,
    look: { shape: 'flat', c: ['#584830', '#8a7a58', '#e9e1d0', '#6a5a40', '#3a2e1c'], pat: 'mottled' },
    desc: '모래 바닥에 숨어 먹이를 기다리는 납작한 물고기.'
  });
  fish('rockfish', '우럭', 'harbor', 0, [15, 46], [0.2, 2.2], 85, [6, 26], {
    baits: ['shrimp', 'worm', 'squid'], force: 6, speed: 0.9, escape: 0.25, pat: { dive: 3, rest: 3, run: 1 }, sprite: 22,
    look: { shape: 'deep', c: ['#383430', '#6a645a', '#a9a190', '#4a4440', '#1e1c1a'], pat: 'mottled', spiny: 1 },
    desc: '바위 틈에 사는 항구 낚시의 단골손님.'
  });
  fish('blackporgy', '감성돔', 'harbor', 2, [25, 62], [0.3, 3.8], 580, [4, 18], {
    times: { morning: 1.4, evening: 1.4 }, weather: { cloudy: 1.3 }, baits: ['shrimp', 'paste'],
    force: 11, speed: 1.2, escape: 0.45, pat: { burst: 2, turn: 2, dive: 2, rest: 2 }, sprite: 28,
    look: { shape: 'deep', c: ['#283038', '#6a7480', '#c9cdd1', '#3a4048', '#1a1e22'], pat: 'faintbars', spiny: 1 },
    desc: '갯바위 낚시인의 영원한 로망.'
  });
  fish('dodari', '도다리', 'harbor', 0, [15, 42], [0.1, 1.2], 66, [10, 30], {
    baits: ['worm', 'shrimp'], force: 3.5, speed: 0.8, escape: 0.2, pat: { rest: 4, dive: 2 }, sprite: 20,
    look: { shape: 'flat', c: ['#685840', '#9a8a6a', '#e9e1d0', '#7a6a50', '#4a3a28'], pat: 'spots' },
    desc: '봄 바다의 별미, 바닥에 붙어사는 가자미류.'
  });
  fish('mullet', '숭어', 'harbor', 0, [30, 72], [0.4, 4.2], 58, [1, 6], {
    times: { day: 1.3 }, baits: ['paste', 'worm'], force: 6.5, speed: 1.5, escape: 0.3, pat: { burst: 3, run: 2, rest: 2 }, sprite: 26,
    look: { shape: 'fusi', c: ['#485666', '#a8b4c0', '#e9edf1', '#5a6878', '#7a8898'], pat: 'lines' },
    desc: '수면 위로 힘차게 뛰어오르는 물고기.'
  });
  fish('hairtail', '갈치', 'harbor', 1, [60, 155], [0.3, 3], 270, [14, 30], {
    times: { night: 3, evening: 1.4, day: 0.2 }, baits: ['squid', 'sardine'], force: 7, speed: 1.4, escape: 0.35,
    pat: { turn: 3, run: 2, circle: 1, rest: 1 }, sprite: 44,
    look: { shape: 'ribbon', c: ['#a9bacb', '#dde7f1', '#f8f8ff', '#c8d4e0', '#ffffff'], pat: 'none' },
    desc: '밤바다에 은빛 칼처럼 빛나는 물고기.'
  });
  fish('redbream', '참돔', 'harbor', 2, [30, 92], [0.5, 9.5], 880, [10, 30], {
    times: { morning: 1.5 }, baits: ['shrimp', 'squid'], force: 13, speed: 1.3, escape: 0.4,
    pat: { dive: 2, run: 2, long: 2, rest: 1 }, sprite: 36,
    look: { shape: 'deep', c: ['#c44646', '#e8898a', '#f8d9d1', '#d06060', '#4ab0e8'], pat: 'bluedots', spiny: 1 },
    desc: '붉은 몸에 푸른 점이 박힌 바다의 여왕.'
  });

  // ───── 열대 바다 ─────
  fish('tuna', '참치', 'tropical', 2, [100, 260], [30, 360], 3000, [10, 60], {
    times: { day: 1.3, morning: 1.2 }, baits: ['sardine', 'squid', 'lure'], force: 62, speed: 2.0, escape: 0.45,
    pat: { run: 3, long: 3, dive: 2, rest: 1 }, sprite: 72,
    look: { shape: 'torp', c: ['#18285a', '#a8b8c8', '#e9f1f8', '#d8b030', '#3a5aa8'], pat: 'none', finlets: 1 },
    desc: '빠른 속도로 헤엄치는 바다의 제왕.'
  });
  fish('swordfish', '황새치', 'tropical', 3, [150, 360], [50, 420], 5000, [20, 60], {
    times: { night: 2, evening: 1.3 }, weather: { storm: 1.8 }, baits: ['squid', 'sardine'], force: 82, speed: 2.0, escape: 0.55,
    pat: { burst: 3, dive: 3, turn: 2, rest: 1 }, sprite: 86,
    look: { shape: 'bill', c: ['#282838', '#6a6a80', '#c9c9d9', '#3a3a4a', '#8a8aa0'], pat: 'none' },
    desc: '칼 같은 주둥이로 심해를 가르는 검객.'
  });
  fish('sailfish', '돛새치', 'tropical', 3, [150, 310], [20, 95], 4600, [2, 25], {
    times: { day: 1.4 }, baits: ['sardine', 'lure'], force: 56, speed: 2.6, escape: 0.55,
    pat: { burst: 3, turn: 3, run: 2, rest: 1 }, sprite: 82,
    look: { shape: 'bill', c: ['#183a78', '#6a8ab8', '#e1e9f1', '#2a4a9a', '#68c0f0'], pat: 'faintbars', sail: 1 },
    desc: '거대한 돛 지느러미를 펼치는 바다의 최고 속도.'
  });
  fish('barracuda', '바라쿠다', 'tropical', 1, [60, 175], [2, 26], 620, [3, 30], {
    baits: ['lure', 'sardine'], force: 22, speed: 2.2, escape: 0.4, pat: { burst: 4, run: 2, rest: 2 }, sprite: 42,
    look: { shape: 'long', c: ['#485858', '#b8c0c0', '#f1f1f1', '#5a6a6a', '#2a3434'], pat: 'bars' },
    desc: '날카로운 이빨의 열대 암살자.'
  });
  fish('mahimahi', '만새기', 'tropical', 1, [60, 155], [3, 30], 760, [1, 20], {
    times: { day: 1.3 }, baits: ['lure', 'sardine'], force: 21, speed: 1.9, escape: 0.4,
    pat: { run: 3, burst: 2, turn: 2, rest: 1 }, sprite: 40,
    look: { shape: 'dorado', c: ['#22885a', '#c8c83a', '#f8f0a0', '#2a7ab0', '#3a90e0'], pat: 'bluedots' },
    desc: '황록색으로 번쩍이는 열대의 보석.'
  });
  fish('grouper', '대형 그루퍼', 'tropical', 2, [80, 240], [10, 260], 2600, [20, 60], {
    baits: ['squid', 'sardine'], force: 58, speed: 0.9, escape: 0.4, pat: { dive: 4, long: 3, rest: 2 }, sprite: 66,
    look: { shape: 'deep', c: ['#483e2e', '#7a6848', '#b9a988', '#5a4a34', '#2a2218'], pat: 'mottled', big: 1 },
    desc: '산호초 동굴로 파고드는 거구.'
  });
  fish('bluemarlin', '청새치', 'tropical', 4, [200, 460], [100, 620], 15000, [10, 60], {
    times: { day: 1.4 }, baits: ['lure', 'sardine'], force: 110, speed: 2.4, escape: 0.6,
    pat: { burst: 3, run: 3, turn: 2, long: 2, rest: 1 }, sprite: 112,
    look: { shape: 'bill', c: ['#0e2050', '#4a6aa8', '#e1e9f1', '#1a3070', '#7ac0f0'], pat: 'faintbars', sail: 2 },
    desc: '모든 바다 낚시꾼이 꿈꾸는 푸른 전설.'
  });

  // ───── 북쪽 빙하 ─────
  fish('cod', '대구', 'glacier', 1, [40, 125], [1, 22], 620, [10, 50], {
    baits: ['squid', 'shrimp'], force: 18, speed: 1.0, escape: 0.3, pat: { dive: 3, long: 2, rest: 2 }, sprite: 36,
    look: { shape: 'cod', c: ['#6a5e3e', '#a89870', '#e9e1c8', '#7a6a48', '#4a3e28'], pat: 'spots', barbel: 1 },
    desc: '차가운 바다의 대표 어종, 큰 입의 탐식가.'
  });
  fish('salmon', '연어', 'glacier', 2, [50, 112], [2, 16], 1400, [2, 20], {
    times: { morning: 1.5, evening: 1.4 }, baits: ['lure', 'shrimp'], force: 25, speed: 1.8, escape: 0.45,
    pat: { burst: 3, run: 3, turn: 1, rest: 1 }, sprite: 38,
    look: { shape: 'fusi', c: ['#384e66', '#c0c8d0', '#f1f1f1', '#4a5a6a', '#1a1a1a'], pat: 'dots' },
    desc: '고향을 향해 거슬러 오르는 강인한 은빛.'
  });
  fish('kingcrab', '킹크랩', 'glacier', 3, [60, 185], [2, 13], 2800, [30, 50], {
    baits: ['squid', 'sardine'], force: 32, speed: 0.5, escape: 0.35, pat: { long: 4, dive: 2, rest: 3 }, sprite: 54,
    look: { shape: 'crab', c: ['#8a2a1e', '#c4482e', '#e8a078', '#6a1e14', '#f0d0a0'], pat: 'none' },
    desc: '얼음 바다 바닥을 걷는 거대한 왕게.'
  });
  fish('arcticchar', '북극송어', 'glacier', 1, [30, 82], [0.5, 8.5], 850, [3, 25], {
    weather: { fog: 1.4 }, baits: ['lure', 'shrimp'], force: 16, speed: 1.5, escape: 0.4,
    pat: { run: 3, turn: 2, rest: 2 }, sprite: 30,
    look: { shape: 'fusi', c: ['#384858', '#c87a48', '#e98a48', '#c86a3a', '#f0c0c0'], pat: 'paledots' },
    desc: '붉은 배를 가진 극지방의 송어.'
  });
  fish('halibut', '거대 넙치', 'glacier', 4, [100, 290], [20, 260], 8600, [30, 50], {
    baits: ['squid', 'sardine'], force: 92, speed: 1.0, escape: 0.55, pat: { dive: 4, long: 4, rest: 2, run: 1 }, sprite: 92,
    look: { shape: 'flat', c: ['#48483a', '#6a6a58', '#e1e1d0', '#5a5a48', '#2a2a20'], pat: 'mottled', big: 1 },
    desc: '문짝만 한 몸으로 해저를 덮는 괴물 넙치.'
  });
  fish('sablefish', '은대구', 'glacier', 2, [50, 112], [2, 16], 1700, [25, 50], {
    times: { night: 1.8 }, baits: ['squid'], force: 24, speed: 1.1, escape: 0.35, pat: { dive: 3, long: 2, run: 1, rest: 2 }, sprite: 36,
    look: { shape: 'fusi', c: ['#283038', '#6a7078', '#c1c9d1', '#3a4048', '#8a9098'], pat: 'none' },
    desc: '버터처럼 부드러운 살의 심층 어종.'
  });

  // ───── 심해 협곡 ─────
  fish('angler', '아귀', 'canyon', 2, [40, 125], [3, 42], 3200, [60, 200], {
    baits: ['glow', 'squid'], force: 40, speed: 0.7, escape: 0.35, pat: { long: 4, dive: 2, rest: 3 }, sprite: 36,
    look: { shape: 'angler', c: ['#382822', '#5a4232', '#8a7262', '#3a2a22', '#80ffd0'], pat: 'mottled' },
    desc: '빛나는 미끼로 어둠 속 먹이를 유혹한다.'
  });
  fish('deepshark', '심해상어', 'canyon', 3, [150, 460], [50, 720], 8600, [80, 200], {
    baits: ['glow', 'sardine'], force: 128, speed: 1.5, escape: 0.55, pat: { run: 3, circle: 3, burst: 2, rest: 1 }, sprite: 112,
    look: { shape: 'shark', c: ['#282832', '#484858', '#8a8a98', '#323240', '#70ff90'], pat: 'none' },
    desc: '빛 없는 협곡을 순찰하는 고대의 포식자.'
  });
  fish('giantsquid', '대왕오징어', 'canyon', 4, [300, 1300], [80, 460], 21000, [120, 200], {
    times: { night: 1.6 }, baits: ['glow', 'sardine'], force: 155, speed: 1.4, escape: 0.6,
    pat: { circle: 4, long: 3, dive: 2, rest: 1 }, sprite: 132,
    look: { shape: 'squid', c: ['#902e2e', '#c04848', '#e8a0a0', '#701e1e', '#f8e0d0'], pat: 'none' },
    desc: '전설 속 크라켄의 정체, 심해의 거인.'
  });
  fish('blobfish', '블롭피시', 'canyon', 1, [15, 36], [0.5, 3], 1800, [90, 200], {
    baits: ['glow', 'shrimp'], force: 5, speed: 0.4, escape: 0.1, pat: { rest: 5, long: 1 }, sprite: 24,
    look: { shape: 'blob', c: ['#c88888', '#e8aaa8', '#f8d0d0', '#b87878', '#a06060'], pat: 'none' },
    desc: '수압이 사라지면 녹아내리는 심해의 슬픈 얼굴.'
  });
  fish('lanternfish', '랜턴피시', 'canyon', 0, [5, 15], [0.01, 0.05], 900, [40, 200], {
    times: { night: 1.8 }, baits: ['glow', 'shrimp'], force: 1.6, speed: 1.8, escape: 0.15, pat: { run: 3, turn: 3, rest: 1 }, sprite: 16,
    look: { shape: 'lantern', c: ['#18283a', '#4a5a6a', '#8a9aaa', '#2a3a4a', '#60f8ff'], pat: 'none' },
    desc: '몸의 발광기로 심해를 수놓는 작은 별.'
  });
  fish('deepgiant', '심해거대어', 'canyon', 4, [150, 260], [100, 520], 25000, [150, 200], {
    baits: ['glow', 'squid'], force: 175, speed: 1.0, escape: 0.6, pat: { long: 4, dive: 3, turn: 2, rest: 1 }, sprite: 98,
    look: { shape: 'coel', c: ['#182848', '#3a4a7a', '#6a7aa0', '#283a68', '#e8f0ff'], pat: 'whitespots' },
    desc: '4억 년 전부터 변하지 않은 살아있는 화석.'
  });
  fish('oarfish', '산갈치', 'canyon', 3, [300, 820], [30, 210], 11500, [60, 200], {
    weather: { storm: 2.4, rain: 1.3 }, baits: ['glow', 'squid'], force: 100, speed: 1.2, escape: 0.5,
    pat: { circle: 3, turn: 3, long: 2, rest: 1 }, sprite: 132,
    look: { shape: 'ribbon', c: ['#a8b8c8', '#dce4ee', '#f8f8ff', '#e03838', '#ff6060'], pat: 'faintbars', crest: 1 },
    desc: '폭풍 전에 떠오른다는 바다의 용.'
  });

  // ───── 황금 바다 ─────
  fish('goldcarp', '황금잉어', 'golden', 3, [50, 125], [3, 26], 5600, [2, 20], {
    baits: ['golden', 'paste'], force: 60, speed: 1.2, escape: 0.4, pat: { long: 3, run: 2, turn: 2, rest: 2 }, sprite: 38,
    look: { shape: 'deep', c: ['#a06a10', '#f0c040', '#fff0a8', '#d89a20', '#ffffff'], pat: 'scales', whisk: 1, gold: 1 },
    desc: '행운을 부른다는 황금빛 잉어.'
  });
  fish('goldtuna', '황금참치', 'golden', 4, [150, 310], [100, 520], 28000, [20, 80], {
    baits: ['golden', 'sardine'], force: 200, speed: 2.2, escape: 0.55, pat: { run: 3, long: 3, dive: 2, burst: 1, rest: 1 }, sprite: 104,
    look: { shape: 'torp', c: ['#8a5a08', '#f0c040', '#fff0b0', '#ffd860', '#ffffff'], pat: 'none', finlets: 1, gold: 1 },
    desc: '황금으로 빚은 듯한 바다의 왕.'
  });
  fish('goldsail', '황금돛새치', 'golden', 4, [200, 390], [60, 210], 36000, [5, 40], {
    times: { day: 1.3 }, baits: ['golden', 'lure'], force: 185, speed: 2.8, escape: 0.6,
    pat: { burst: 4, turn: 3, run: 2, rest: 1 }, sprite: 112,
    look: { shape: 'bill', c: ['#8a5a08', '#f0c040', '#fff0b0', '#e0a020', '#ffffff'], pat: 'faintbars', sail: 1, gold: 1 },
    desc: '황금 돛을 펼치면 바다가 불타오른다.'
  });
  fish('goldsquid', '황금대왕오징어', 'golden', 5, [600, 1500], [200, 720], 58000, [60, 100], {
    times: { night: 1.8 }, baits: ['golden', 'glow'], force: 265, speed: 1.5, escape: 0.65,
    pat: { circle: 4, long: 3, dive: 2, rest: 1 }, sprite: 150,
    look: { shape: 'squid', c: ['#8a5a08', '#e8b030', '#fff0b0', '#a06a10', '#ffffff'], pat: 'none', gold: 1 },
    desc: '황금 바다 심연에 잠든 거대한 그림자.'
  });
  fish('golddragon', '전설의 황금용어', 'golden', 5, [500, 920], [300, 900], 150000, [60, 100], {
    times: { night: 1.5 }, weather: { storm: 2.5 }, baits: ['golden'], force: 330, speed: 1.8, escape: 0.7,
    pat: { circle: 3, burst: 3, dive: 3, long: 3, turn: 2, rest: 1 }, sprite: 172, legendRate: 0.2,
    look: { shape: 'dragon', c: ['#8a5a08', '#f0c040', '#fff4c0', '#e04020', '#ffffff'], pat: 'scales', gold: 1 },
    desc: '모든 낚시꾼의 끝에 기다리는 황금의 용.'
  });

  const FISH = {}; F.forEach(f => { FISH[f.id] = f; });

  // ───── 미끼(소모품) ─────
  const BAITS = [
    { id: 'worm', name: '지렁이', price: 0, pack: 99, rare: 0, desc: '기본 미끼. 민물·근해 어종이 좋아합니다. (무제한)' },
    { id: 'paste', name: '떡밥', price: 60, pack: 20, rare: 0.05, desc: '붕어·잉어·숭어류가 반응합니다.' },
    { id: 'shrimp', name: '생새우', price: 180, pack: 20, rare: 0.08, desc: '감성돔·메기·우럭 등 폭넓게 통합니다.' },
    { id: 'lure', name: '스푼 루어', price: 420, pack: 15, rare: 0.1, desc: '배스·송어·회유어를 자극하는 금속 루어.' },
    { id: 'squid', name: '오징어살', price: 900, pack: 15, rare: 0.12, desc: '갈치·대구·심층 어종의 특효 미끼.' },
    { id: 'sardine', name: '생정어리', price: 2400, pack: 12, rare: 0.15, desc: '참치·새치류 대물 전용 미끼.' },
    { id: 'glow', name: '발광 미끼', price: 6500, pack: 10, rare: 0.22, desc: '빛이 닿지 않는 심해에서 빛을 냅니다.' },
    { id: 'golden', name: '황금 미끼', price: 24000, pack: 6, rare: 0.35, desc: '황금 바다의 전설을 깨우는 미끼.' },
  ];

  // ───── 장비 ─────
  const GRADE_NAMES = ['일반', '고급', '희귀', '영웅', '전설'];
  const EQUIP = {
    rod: { name: '낚싯대', base: 120, names: ['대나무 낚싯대', '카본 낚싯대', '그라파이트 로드', '용골 로드', '전설의 낚싯대'],
      stats: l => ({ absorb: 1 + 0.11 * (l - 1), resist: 1 + 0.09 * (l - 1) }),
      text: s => `최대 장력 +${Math.round((s.absorb - 1) * 100)}% · 저항력 +${Math.round((s.resist - 1) * 100)}%` },
    reel: { name: '릴', base: 140, names: ['스피닝 릴', '정밀 베이트 릴', '해수 강화 릴', '전동 트롤링 릴', '전설의 릴'],
      stats: l => ({ speed: 1.3 + 0.32 * (l - 1), power: 6 * Math.pow(1.42, l - 1) }),
      text: s => `회수 속도 ${s.speed.toFixed(1)}m/s · 회수력 ${Math.round(s.power)}` },
    line: { name: '낚싯줄', base: 110, names: ['나일론 줄', '카본 줄', 'PE 합사', '케블라 와이어', '전설의 줄'],
      stats: l => ({ limit: 10 * Math.pow(1.42, l - 1), grace: 0.25 + 0.06 * (l - 1), length: 60 + 30 * (l - 1) }),
      text: s => `파손 한계 ${Math.round(s.limit)} · 길이 ${s.length}m` },
    hook: { name: '낚싯바늘', base: 90, names: ['철 바늘', '강철 바늘', '미늘 바늘', '티타늄 바늘', '전설의 바늘'],
      stats: l => ({ hold: 1 + 0.12 * (l - 1), slack: 2.2 + 0.25 * (l - 1) }),
      text: s => `포획 안정성 +${Math.round((s.hold - 1) * 100)}% · 이탈 저항 ${s.slack.toFixed(1)}초` },
    bait: { name: '미끼 연구', base: 100, names: ['초보 미끼 연구', '숙련 미끼 연구', '고급 미끼 배합', '명인의 비법', '전설의 집어제'],
      stats: l => ({ rare: 0.06 * (l - 1), bite: 1 + 0.06 * (l - 1) }),
      text: s => `희귀 어종 유인 +${Math.round(s.rare * 100)}% · 입질 +${Math.round((s.bite - 1) * 100)}%` },
    suit: { name: '낚시복', base: 100, names: ['면 작업복', '방수 재킷', '방한 낚시복', '심해 잠수복', '전설의 어부복'],
      stats: l => ({ focus: 1 + 0.08 * (l - 1), fatigue: 0.06 * (l - 1), storm: l >= 5 ? 0.15 : 0, cold: l >= 5, night: l >= 7 ? 0.2 : 0 }),
      text: s => `타이밍 판정 +${Math.round((s.focus - 1) * 100)}% · 피로 감소 ${Math.round(s.fatigue * 100)}%` + (s.cold ? ' · 방한' : '') + (s.night ? ' · 야간 시야' : '') },
  };
  const EQUIP_MAX = 10;

  // ───── 낚싯배 ─────
  const BOATS = [
    { lvl: 0, name: '없음 (연안 낚시)', price: 0, cap: 0, desc: '물가에서만 낚시할 수 있습니다.' },
    { lvl: 1, name: '나무 보트', price: 800, cap: 10, desc: '호수·계곡의 깊은 포인트 해금. 보관함 +10.' },
    { lvl: 2, name: '소형 어선', price: 6000, cap: 20, desc: '항구 먼바다 포인트, 열대 바다 출항.' },
    { lvl: 3, name: '원양 어선', price: 30000, cap: 30, desc: '열대·빙하 먼바다 포인트, 북쪽 빙하 출항.' },
    { lvl: 4, name: '심해 탐사선', price: 120000, cap: 45, desc: '심해 협곡 출항. 심해 포인트 해금.' },
    { lvl: 5, name: '황금 범선', price: 400000, cap: 60, desc: '전설의 황금 바다로 향하는 유일한 배.' },
  ];

  // ───── 지역 ─────
  const REGIONS = [
    { id: 'lake', name: '초보자의 호수', lvl: 1, req: {}, diff: 1, tier: 0, music: 'lake',
      weather: { clear: 5, cloudy: 3, rain: 2.5, shower: 1.2, wind: 1.5, storm: 0.6, thunder: 0.6, fog: 1.5, mist: 2, snow: 2.5 },
      points: [{ name: '나무 선착장', boat: 0, depth: 8, rare: 0 }, { name: '호수 한가운데', boat: 1, depth: 12, rare: 0.1 }],
      desc: '잔잔한 물결과 숲으로 둘러싸인 호수.', tagline: '모든 전설은 붕어 한 마리에서 시작된다', boss: 'snakehead' },
    { id: 'valley', name: '산속 계곡', lvl: 4, req: { rod: 2, quest: 'q_lake3' }, diff: 2, tier: 1, music: 'valley',
      weather: { clear: 4, cloudy: 3, rain: 3, shower: 1.5, wind: 1.2, storm: 1, thunder: 0.8, fog: 2.5, mist: 3, snow: 3, blizzard: 0.4 },
      points: [{ name: '여울 바위', boat: 0, depth: 5, rare: 0 }, { name: '폭포 아래 소', boat: 1, depth: 8, rare: 0.12 }],
      desc: '폭포 소리가 울리는 차가운 계곡.', tagline: '번개처럼 빠른 계곡어, 타이밍이 전부다', boss: 'giantcat' },
    { id: 'harbor', name: '해안 항구', lvl: 8, req: { line: 3, quest: 'q_val3' }, diff: 3, tier: 2, music: 'harbor',
      weather: { clear: 4, cloudy: 3, rain: 2, shower: 1.2, wind: 2.5, storm: 1.5, thunder: 0.7, fog: 2, mist: 0.8, snow: 1.5 },
      points: [{ name: '방파제', boat: 0, depth: 18, rare: 0 }, { name: '먼바다 어초', boat: 2, depth: 30, rare: 0.12 }],
      desc: '등대가 지키는 활기찬 항구.', tagline: '파도와 함께 오는 바다의 힘을 느껴라', boss: 'redbream' },
    { id: 'tropical', name: '열대 바다', lvl: 13, req: { boat: 2, reel: 5, quest: 'q_har4' }, diff: 4, tier: 3, music: 'tropical',
      weather: { clear: 6, cloudy: 2, rain: 1.5, shower: 2.5, wind: 1.5, storm: 1.2, thunder: 1.2, fog: 0.2 },
      points: [{ name: '산호 해안', boat: 2, depth: 30, rare: 0 }, { name: '대양 심층', boat: 3, depth: 60, rare: 0.12 }],
      desc: '에메랄드빛 산호초와 거대 회유어의 바다.', tagline: '수백 킬로그램의 회유어와 벌이는 끈기의 승부', boss: 'bluemarlin' },
    { id: 'glacier', name: '북쪽 빙하', lvl: 19, req: { boat: 3, suit: 5, quest: 'q_tro4' }, diff: 5, tier: 4, music: 'glacier',
      weather: { clear: 3, cloudy: 4, rain: 0.5, wind: 2, storm: 1, fog: 2.5, mist: 1, snow: 4, blizzard: 1.5 },
      points: [{ name: '유빙 가장자리', boat: 3, depth: 35, rare: 0 }, { name: '빙붕 아래', boat: 3, depth: 50, rare: 0.12 }],
      desc: '오로라가 춤추는 얼음의 바다.', tagline: '얼음 아래 문짝만 한 그림자가 움직인다', boss: 'halibut' },
    { id: 'canyon', name: '심해 협곡', lvl: 25, req: { boat: 4, line: 8, quest: 'q_gla4' }, diff: 6, tier: 5, music: 'canyon',
      weather: { clear: 3, cloudy: 3, rain: 2, shower: 1, wind: 2, storm: 2.5, thunder: 1.5, fog: 2 },
      points: [{ name: '협곡 입구', boat: 4, depth: 120, rare: 0 }, { name: '해구 최심부', boat: 4, depth: 200, rare: 0.15 }],
      desc: '빛조차 닿지 않는 거대한 해저 협곡.', tagline: '발광 미끼 하나에 기대는 어둠 속 거인 사냥', boss: 'giantsquid' },
    { id: 'golden', name: '황금 바다', lvl: 31, req: { boat: 5, rod: 10, quest: 'q_can4' }, diff: 7, tier: 6, music: 'golden',
      weather: { clear: 5, cloudy: 2, rain: 1, shower: 0.8, wind: 1, storm: 1.5, thunder: 1.2, fog: 1.5, mist: 1.5 },
      points: [{ name: '황금 수면', boat: 5, depth: 60, rare: 0 }, { name: '용의 심연', boat: 5, depth: 100, rare: 0.15 }],
      desc: '전설로만 전해지던 황금빛 바다.', tagline: '모든 낚시꾼의 끝, 황금용이 잠든 바다', boss: 'golddragon' },
  ];

  // ───── 퀘스트 (낚시터별 단계 목표) ─────
  // region: 소속 낚시터(그 낚시터가 해금되면 열림) · core: 다음 낚시터 해금에 필요한 핵심 퀘스트
  // t: catch(조건 필터로 N마리) / distinct(서로 다른 어종 N종) / upgrade / boat / species(도감 N종)
  // 필터: fish, fishIn, minR, minKg, maxT(최대 장력 이하로 포획), perfect, slot, weather, bait, minActs(타이밍 액션 성공), minTime(전투 시간)
  // reward: gold, xp, bait {미끼:개수}
  const QUESTS = [
    // 초보자의 호수 — 손맛과 기본기
    { id: 'l_first', region: 'lake', name: '첫 손맛', desc: '호수에서 아무 물고기나 1마리 낚기', t: 'catch', n: 1, gold: 150, xp: 30, rb: { paste: 10 } },
    { id: 'l_soft', region: 'lake', name: '부드러운 손놀림', desc: '장력을 위험(75%) 아래로 유지하며 2마리 낚기', t: 'catch', maxT: 0.75, n: 2, gold: 300, xp: 50, tip: '장력이 노란 구간에 닿기 전에 버튼을 눌러 줄을 풀어 주세요.' },
    { id: 'l_strike', region: 'lake', name: '정확한 챔질', desc: '완벽한 챔질로 3마리 낚기', t: 'catch', perfect: true, n: 3, gold: 400, xp: 60, rb: { shrimp: 8 }, tip: '찌가 쏙 잠기는 순간 바로 「챔질!」' },
    { id: 'l_gear', region: 'lake', name: '장비 점검', desc: '낚싯대를 Lv.2로 강화', t: 'upgrade', slot: 'rod', lvl: 2, gold: 250, xp: 40 },
    { id: 'q_lake3', region: 'lake', core: 1, name: '호수의 터줏대감', desc: '잉어 1마리 낚기 (떡밥·수심 2m 이상)', t: 'catch', fish: 'carp', n: 1, gold: 700, xp: 140 },
    { id: 'l_eel', region: 'lake', name: '밤의 장어', desc: '밤에 장어 1마리 낚기', t: 'catch', fish: 'eel', slot: ['night'], n: 1, gold: 1200, xp: 160, rb: { lure: 5 } },
    // 산속 계곡 — 빠른 회유어와 타이밍
    { id: 'v_silver', region: 'valley', name: '계곡의 은빛', desc: '산천어 또는 송어 3마리 낚기', t: 'catch', fishIn: ['masu', 'trout'], n: 3, gold: 700, xp: 110 },
    { id: 'v_timing', region: 'valley', name: '타이밍의 달인', desc: '한 번의 전투에서 타이밍 액션 2회 이상 성공하고 낚기', t: 'catch', minActs: 2, n: 1, gold: 1100, xp: 150, tip: '물고기 위에 느낌표가 뜨고 액션 버튼이 빛나면 바로 누르세요.' },
    { id: 'v_line', region: 'valley', name: '튼튼한 줄', desc: '낚싯줄을 Lv.3으로 강화', t: 'upgrade', slot: 'line', lvl: 3, gold: 600, xp: 80 },
    { id: 'q_val3', region: 'valley', core: 1, name: '붉은 눈', desc: '열목어 1마리 낚기 (아침·저녁, 안개 낀 날 잘 나옴)', t: 'catch', fish: 'lenok', n: 1, gold: 2200, xp: 300, rb: { lure: 6 } },
    { id: 'v_boss', region: 'valley', name: '소의 주인', desc: '대형 메기 1마리 낚기 (비·폭풍 치는 밤)', t: 'catch', fish: 'giantcat', n: 1, gold: 6000, xp: 600, rb: { squid: 8 } },
    // 해안 항구 — 바다의 힘
    { id: 'h_variety', region: 'harbor', name: '방파제 데뷔', desc: '항구에서 서로 다른 어종 3종 낚기', t: 'distinct', n: 3, gold: 1800, xp: 260 },
    { id: 'h_hairtail', region: 'harbor', name: '은빛 칼', desc: '밤에 갈치 1마리 낚기', t: 'catch', fish: 'hairtail', slot: ['night', 'evening'], n: 1, gold: 2600, xp: 320, rb: { squid: 10 } },
    { id: 'h_storm', region: 'harbor', name: '파도 속 농어', desc: '비 또는 폭풍 속에서 농어 1마리 낚기', t: 'catch', fish: 'seabass', weather: ['rain', 'shower', 'storm', 'thunder'], n: 1, gold: 3200, xp: 360 },
    { id: 'h_boat', region: 'harbor', name: '먼바다로', desc: '소형 어선 구매', t: 'boat', lvl: 2, gold: 2500, xp: 300 },
    { id: 'q_har4', region: 'harbor', core: 1, name: '바다의 여왕', desc: '참돔 1마리 낚기 (먼바다 어초·아침)', t: 'catch', fish: 'redbream', n: 1, gold: 6000, xp: 650, rb: { sardine: 6 } },
    // 열대 바다 — 회유 대물과 끈기
    { id: 't_rare', region: 'tropical', name: '열대의 첫 대물', desc: '열대 바다에서 희귀 이상 물고기 낚기', t: 'catch', minR: 2, n: 1, gold: 8000, xp: 900, rb: { sardine: 6 } },
    { id: 't_endure', region: 'tropical', name: '끈기의 승부', desc: '30초 이상 힘겨루기 끝에 낚기', t: 'catch', minTime: 30, n: 1, gold: 9000, xp: 950, tip: '체력 바가 줄어들 때까지 장력을 관리하며 버티세요.' },
    { id: 't_tuna', region: 'tropical', name: '바다의 제왕', desc: '50kg 이상 참치 낚기', t: 'catch', fish: 'tuna', minKg: 50, n: 1, gold: 14000, xp: 1300 },
    { id: 'q_tro4', region: 'tropical', core: 1, name: '돛을 펼친 자', desc: '돛새치 1마리 낚기 (낮·루어/정어리)', t: 'catch', fish: 'sailfish', n: 1, gold: 20000, xp: 1800 },
    { id: 't_marlin', region: 'tropical', name: '푸른 전설', desc: '청새치 1마리 낚기', t: 'catch', fish: 'bluemarlin', n: 1, gold: 50000, xp: 4000 },
    // 북쪽 빙하 — 섬세함과 무거운 바닥고기
    { id: 'g_salmon', region: 'glacier', name: '연어의 귀향', desc: '아침·저녁에 연어 2마리 낚기', t: 'catch', fish: 'salmon', slot: ['morning', 'evening'], n: 2, gold: 15000, xp: 1700 },
    { id: 'g_fine', region: 'glacier', name: '얼음 위의 섬세함', desc: '장력 80% 이하로 희귀 이상 물고기 낚기', t: 'catch', minR: 2, maxT: 0.8, n: 1, gold: 18000, xp: 1900 },
    { id: 'g_crab', region: 'glacier', name: '왕게 사냥', desc: '킹크랩 1마리 낚기', t: 'catch', fish: 'kingcrab', n: 1, gold: 24000, xp: 2300, rb: { glow: 5 } },
    { id: 'q_gla4', region: 'glacier', core: 1, name: '해저의 문짝', desc: '거대 넙치 1마리 낚기 (빙붕 아래)', t: 'catch', fish: 'halibut', n: 1, gold: 50000, xp: 4500 },
    // 심해 협곡 — 어둠 속 거인
    { id: 'c_lamp', region: 'canyon', name: '어둠의 등불', desc: '발광 미끼로 아귀 1마리 낚기', t: 'catch', fish: 'angler', bait: 'glow', n: 1, gold: 45000, xp: 4500 },
    { id: 'c_shark', region: 'canyon', name: '심해의 포식자', desc: '심해상어 1마리 낚기', t: 'catch', fish: 'deepshark', n: 1, gold: 80000, xp: 7000 },
    { id: 'c_fossil', region: 'canyon', name: '살아있는 화석', desc: '심해거대어 1마리 낚기', t: 'catch', fish: 'deepgiant', n: 1, gold: 110000, xp: 9000 },
    { id: 'q_can4', region: 'canyon', core: 1, name: '크라켄', desc: '대왕오징어 1마리 낚기 (해구 최심부)', t: 'catch', fish: 'giantsquid', n: 1, gold: 150000, xp: 11000, rb: { golden: 6 } },
    // 황금 바다 — 전설의 끝
    { id: 'o_carp', region: 'golden', name: '황금빛 행운', desc: '황금잉어 1마리 낚기', t: 'catch', fish: 'goldcarp', n: 1, gold: 120000, xp: 10000 },
    { id: 'o_big', region: 'golden', name: '황금 대물', desc: '황금 바다에서 200kg 이상 물고기 낚기', t: 'catch', minKg: 200, n: 1, gold: 250000, xp: 16000 },
    { id: 'o_myth', region: 'golden', name: '신화의 시작', desc: '신화 등급 물고기 낚기', t: 'catch', minR: 5, n: 1, gold: 300000, xp: 20000 },
    { id: 'q_final', region: 'golden', core: 1, name: '전설의 황금용어', desc: '전설의 황금용어 낚기 (폭풍 치는 밤, 용의 심연)', t: 'catch', fish: 'golddragon', n: 1, gold: 1000000, xp: 50000 },
    // 공통 — 수집
    { id: 'x_dex12', region: 'common', name: '수집가의 길', desc: '도감 12종 등록', t: 'species', n: 12, gold: 5000, xp: 600 },
    { id: 'x_dex25', region: 'common', name: '어류 박사', desc: '도감 25종 등록', t: 'species', n: 25, gold: 40000, xp: 4000 },
    { id: 'x_dex40', region: 'common', name: '바다의 백과사전', desc: '도감 40종 등록', t: 'species', n: 40, gold: 300000, xp: 20000 },
  ];

  // ───── 업적 ─────
  const ACHIEVEMENTS = [
    { id: 'a_first', name: '최초 포획', desc: '첫 물고기를 낚았다', check: s => s.stats.caught >= 1, gold: 50 },
    { id: 'a_c100', name: '백 마리의 손맛', desc: '물고기 100마리 포획', check: s => s.stats.caught >= 100, gold: 3000 },
    { id: 'a_c500', name: '어부의 경지', desc: '물고기 500마리 포획', check: s => s.stats.caught >= 500, gold: 30000 },
    { id: 'a_dex10', name: '10종 수집', desc: '도감 10종 등록', check: s => FL.Coll.discoveredCount() >= 10, gold: 1000 },
    { id: 'a_dex25', name: '25종 수집', desc: '도감 25종 등록', check: s => FL.Coll.discoveredCount() >= 25, gold: 10000 },
    { id: 'a_dexall', name: '도감 완성', desc: '모든 물고기 도감 등록', check: s => FL.Coll.discoveredCount() >= F.length, gold: 500000 },
    { id: 'a_legend', name: '전설 어종 발견', desc: '전설 등급 물고기 포획', check: s => s.stats.maxRarity >= 4, gold: 20000 },
    { id: 'a_myth', name: '신화의 증인', desc: '신화 등급 물고기 포획', check: s => s.stats.maxRarity >= 5, gold: 100000 },
    { id: 'a_kg10', name: '10kg 이상 포획', desc: '10kg 이상 물고기 포획', check: s => s.stats.maxWeight >= 10, gold: 1500 },
    { id: 'a_kg100', name: '100kg 이상 포획', desc: '100kg 이상 물고기 포획', check: s => s.stats.maxWeight >= 100, gold: 15000 },
    { id: 'a_kg500', name: '반 톤의 괴물', desc: '500kg 이상 물고기 포획', check: s => s.stats.maxWeight >= 500, gold: 120000 },
    { id: 'a_perfect', name: '완벽한 챔질', desc: '완벽한 챔질 10회', check: s => s.stats.perfect >= 10, gold: 2000 },
    { id: 'a_variant', name: '특별한 개체', desc: '변종(황금·알비노·거대·발광) 포획', check: s => s.stats.variants >= 1, gold: 2000 },
    { id: 'a_allreg', name: '모든 지역 탐험', desc: '7개 지역 모두 방문', check: s => Object.keys(s.visited).length >= REGIONS.length, gold: 100000 },
    { id: 'a_rich', name: '백만장자', desc: '누적 수입 1,000,000 골드', check: s => s.stats.earned >= 1000000, gold: 50000 },
    { id: 'a_maxeq', name: '전설의 장비', desc: '장비 하나를 Lv.10으로', check: s => Object.values(s.equip).some(v => v >= 10), gold: 50000 },
    { id: 'a_tour', name: '대회 우승', desc: '낚시 대회 1위', check: s => s.stats.tourWins >= 1, gold: 10000 },
    { id: 'a_storm', name: '폭풍 속의 낚시꾼', desc: '폭풍 속에서 영웅 이상 포획', check: s => s.stats.stormEpic >= 1, gold: 15000 },
    { id: 'a_dragon', name: '황금용을 낚은 자', desc: '전설의 황금용어 포획', check: s => !!(s.dex.golddragon && s.dex.golddragon.count), gold: 0 },
  ];

  const VARIANTS = {
    giant: { name: '거대종', rate: 0.008, rarity: 1, price: 1.6 },
    albino: { name: '알비노', rate: 0.004, rarity: 1, price: 2.2 },
    glow: { name: '빛나는 변종', rate: 0.003, rarity: 2, price: 3.0 },
    golden: { name: '황금종', rate: 0.0015, rarity: 2, price: 5.0 },
  };

  return { STEALTH, COLD, SEASONS, RARITY, SPAWN_W, TIMES, WEATHERS, FISH, FISH_LIST: F, BAITS, EQUIP, EQUIP_MAX, GRADE_NAMES, BOATS, REGIONS, QUESTS, ACHIEVEMENTS, VARIANTS };
})();
