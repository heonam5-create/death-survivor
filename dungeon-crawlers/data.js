// ===== 해피 리틀 던전 크롤러 한글판 — 데이터 =====
'use strict';
const MANIFEST = {"art":{"t_cliff":[2,54,18,252,252,512,0],"t_start":[3,54,18,252,252,512,0],"t_boss":[3,306,270,252,252,512,0],"t_dark":[4,54,18,252,252,512,0],"t_collapse":[5,54,18,252,252,512,0],"t_hall":[5,306,270,252,252,512,0],"t_mud":[6,54,18,252,252,512,0],"t_L1":[7,54,18,252,252,512,0],"t_L2":[7,54,270,252,252,512,0],"t_T1":[7,54,522,252,252,512,0],"t_T2":[7,306,522,252,252,512,0],"t_trap":[8,54,18,252,252,512,0],"t_loot":[8,306,270,252,252,512,0],"t_spawn":[9,54,18,252,252,512,0],"t_S1":[10,54,18,252,252,512,0],"t_S2":[10,306,18,252,252,512,0],"t_S3":[10,54,270,252,252,512,0],"t_S4":[10,306,270,252,252,512,0],"t_T3":[10,54,522,252,252,512,0],"t_T4":[10,306,522,252,252,512,0],"t_water":[11,54,18,252,252,512,0],"c_pointy":[12,36,36,180,252,480,1],"c_sword":[12,216,288,180,252,480,1],"c_cane":[14,36,36,180,252,480,1],"c_kunai":[14,216,36,180,252,480,1],"c_boomstick":[14,396,36,180,252,480,1],"c_charm":[14,36,288,180,252,480,1],"c_supercharm":[16,216,36,180,252,480,1],"c_ultracharm":[16,36,288,180,252,480,1],"c_bag":[16,216,288,180,252,480,1],"c_dual":[16,396,288,180,252,480,1],"c_lightning":[18,36,36,180,252,480,1],"c_boombottle":[18,216,288,180,252,480,1],"c_mushroom":[18,396,288,180,252,480,1],"c_warp":[20,36,36,180,252,480,1],"c_omega":[20,396,36,180,252,480,1],"c_allywarp":[20,36,288,180,252,480,1],"c_teamwarp":[20,396,288,180,252,480,1],"c_pacifier":[22,36,36,180,252,480,1],"c_phaser":[22,396,36,180,252,480,1],"c_trekker":[22,36,288,180,252,480,1],"c_motherlode":[22,216,288,180,252,480,1],"c_radio":[22,396,288,180,252,480,1],"c_loaded":[24,36,36,180,252,480,1],"c_foresight":[24,216,288,180,252,480,1],"c_binoculars":[26,36,36,180,252,480,1],"c_freeze":[26,396,36,180,252,480,1],"c_e_cliff_":[26,216,288,180,252,480,1],"c_e_cliff_BA":[28,36,36,180,252,480,1],"c_e_cliff_AM":[28,216,36,180,252,480,1],"c_e_cliff_LO":[28,396,36,180,252,480,1],"c_e_dark_":[28,216,288,180,252,480,1],"c_e_dark_BA":[30,36,36,180,252,480,1],"c_e_dark_AM":[30,216,36,180,252,480,1],"c_e_dark_LO":[30,396,36,180,252,480,1],"c_e_water_":[30,216,288,180,252,480,1],"c_e_water_BA":[32,36,36,180,252,480,1],"c_e_water_AM":[32,216,36,180,252,480,1],"c_e_water_LO":[32,396,36,180,252,480,1],"c_e_mud_":[32,216,288,180,252,480,1],"c_e_mud_BA":[34,36,36,180,252,480,1],"c_e_mud_AM":[34,216,36,180,252,480,1],"c_e_mud_LO":[34,396,36,180,252,480,1],"c_e_loot_":[34,216,288,180,252,480,1],"c_e_loot_BA":[34,396,288,180,252,480,1],"c_e_loot_AM":[36,36,36,180,252,480,1],"c_e_collapse_":[36,216,36,180,252,480,1],"c_e_trap_":[36,36,288,180,252,480,1],"c_e_trap_BA":[36,216,288,180,252,480,1],"c_e_trap_AM":[36,396,288,180,252,480,1],"c_e_spawn_":[38,36,36,180,252,480,1],"c_e_L_":[38,216,36,180,252,480,1],"c_e_L_GI":[38,396,36,180,252,480,1],"c_e_L_BA":[38,36,288,180,252,480,1],"c_e_hall_":[38,216,288,180,252,480,1],"c_e_hall_GI":[38,396,288,180,252,480,1],"c_e_hall_BA":[40,36,36,180,252,480,1],"c_e_T_":[40,216,36,180,252,480,1],"c_e_T_BA":[40,36,288,180,252,480,1],"c_e_split_":[40,216,288,180,252,480,1],"c_e_split_GI":[40,396,288,180,252,480,1],"c_e_split_BA":[42,36,36,180,252,480,1],"c_ghosty":[42,216,36,180,252,480,1],"c_slime":[42,396,288,180,252,480,1],"c_ninja":[44,36,288,180,252,480,1],"c_coyote":[46,216,36,180,252,480,1],"c_octopus":[46,36,288,180,252,480,1],"c_rat":[48,216,36,180,252,480,1],"c_scorpion":[48,396,288,180,252,480,1],"c_sawfish":[50,36,288,180,252,480,1],"c_mimic":[50,396,288,180,252,480,1],"c_goat":[52,36,288,180,252,480,1],"c_minotaur":[52,396,288,180,252,480,1],"b_item":[13,36,36,180,252,480,1],"b_expl":[29,36,36,180,252,480,1],"b_mon":[45,36,36,180,252,480,1],"a_deer":[62,0,0,252,324,500,1],"a_platypus":[63,0,0,252,324,500,1],"a_hedgehog":[64,0,0,252,324,500,1],"a_kitty":[65,0,0,252,324,500,1],"a_panda":[66,0,0,252,324,500,1],"a_piggy":[67,0,0,252,324,500,1],"a_doggy":[68,0,0,252,324,500,1],"a_axolotl":[69,0,0,252,324,500,1],"whale":[60,324,434,270,328,500,1],"meter":[1,108,32,432,558,560,1],"cover":[56,0,0,612,792,900,1]},"deck":["pointy","pointy","pointy","pointy","sword","sword","cane","kunai","boomstick","charm","charm","charm","charm","supercharm","supercharm","ultracharm","bag","dual","lightning","lightning","lightning","lightning","boombottle","mushroom","warp","warp","omega","allywarp","allywarp","teamwarp","pacifier","pacifier","phaser","trekker","motherlode","radio","loaded","loaded","loaded","loaded","foresight","foresight","binoculars","binoculars","freeze","freeze","e_cliff_","e_cliff_","e_cliff_BA","e_cliff_AM","e_cliff_LO","e_cliff_","e_dark_","e_dark_","e_dark_BA","e_dark_AM","e_dark_LO","e_dark_","e_water_","e_water_","e_water_BA","e_water_AM","e_water_LO","e_water_","e_mud_","e_mud_","e_mud_BA","e_mud_AM","e_mud_LO","e_mud_","e_loot_","e_loot_BA","e_loot_AM","e_collapse_","e_collapse_","e_trap_","e_trap_BA","e_trap_AM","e_spawn_","e_L_","e_L_GI","e_L_BA","e_hall_","e_hall_GI","e_hall_BA","e_T_","e_T_","e_T_BA","e_split_","e_split_GI","e_split_BA","ghosty","ghosty","ghosty","ghosty","slime","slime","slime","slime","ninja","ninja","ninja","ninja","coyote","coyote","octopus","octopus","octopus","octopus","rat","rat","rat","rat","scorpion","scorpion","scorpion","scorpion","sawfish","sawfish","mimic","mimic","mimic","mimic","goat","goat","minotaur","minotaur"]};

const ANIMALS = {
 deer:{n:'아기 사슴',type:'거친 땅',hp:2,atk:1,mv:2,ab:'헤드라이트 앞 사슴',tx:'라운드마다 1번, 전투가 시작될 때 D6을 굴려 5 이상이면 전투에서 빠져나와 옆 방으로 도망친다.'},
 platypus:{n:'오리너구리',type:'물',hp:2,atk:1,mv:2,ab:'오리너구리 눈',tx:'물 지형에서 싸우면 몬스터의 지형 보너스가 사라진다 (상급 몬스터·보스 제외).',nul:'WATER'},
 hedgehog:{n:'고슴도치',type:'어둠',hp:2,atk:2,mv:2,ab:'가시투성이',tx:'적의 인원 보너스를 계산할 때 추가 인원으로 세지 않는다.'},
 kitty:{n:'고양이',type:'어둠',hp:2,atk:2,mv:2,ab:'밤의 사냥꾼',tx:'어둠 지형에서 싸우면 몬스터의 지형 보너스가 사라진다 (상급 몬스터·보스 제외).',nul:'DARK'},
 panda:{n:'판다',type:'거친 땅',hp:2,atk:2,mv:2,ab:'대나무 달인',tx:'게임을 시작할 때 아이템 카드를 1장 더 뽑는다.'},
 piggy:{n:'꼬마 돼지',type:'진흙',hp:2,atk:1,mv:2,ab:'완전 깔끔',tx:'진흙 지형에서 싸우면 몬스터의 지형 보너스가 사라진다 (상급 몬스터·보스 제외).',nul:'MUDDY'},
 doggy:{n:'강아지',type:'진흙',hp:2,atk:1,mv:2,ab:'사람의 가장 친한 친구',tx:'아이템을 4개까지 들 수 있고, 전투에 참가하면 이기든 지든 아이템 1개를 꼭 얻는다.'},
 axolotl:{n:'아홀로틀',type:'물',hp:2,atk:1,mv:2,ab:'너무 귀여워서 못 노려',tx:'추적형 몬스터의 목표가 되지 않는다.'},
};
const TERR_KO={CLIFF:'절벽',DARK:'어둠',WATER:'물',MUDDY:'진흙'};
const MONS = {
 ghosty:{n:'유령',tier:'L',ty:['DARK'],tb:5,atk:1,dice:[4],loot:[1,2],tx:''},
 slime:{n:'슬라임',tier:'L',ty:['DARK'],tb:3,atk:2,dice:[6],loot:[1,2],tx:'슬라임과 싸울 때는 아이템을 쓸 수 없다.'},
 ninja:{n:'닌자 펭귄',tier:'L',ty:['DARK','WATER'],tb:2,atk:1,dice:[6],loot:[1,2],tx:'다른 몬스터와 함께 싸우면 공격력 +5.'},
 coyote:{n:'코요테',tier:'L',ty:['CLIFF'],tb:5,atk:2,dice:[6],loot:[2,2],ch:1,tx:'추적형.'},
 octopus:{n:'문어',tier:'M',ty:['WATER'],tb:4,atk:2,dice:[6],loot:[2,3],ch:1,nomove:1,tx:'추적형. 아이템이나 능력으로 옮길 수 없다.'},
 rat:{n:'쥐 해적',tier:'M',ty:['MUDDY','WATER'],tb:4,atk:2,dice:[4],loot:[2,3],ch:1,tx:'추적형. 1회용 아이템을 3개 이상 가진 상대 1명마다 공격력 +5.'},
 scorpion:{n:'전갈',tier:'M',ty:['MUDDY','CLIFF'],tb:5,atk:3,dice:[10],loot:[1,3],ch:1,tx:'추적형.'},
 sawfish:{n:'톱상어',tier:'M',ty:['WATER'],tb:1,atk:0,dice:[20],loot:[1,3],tx:''},
 mimic:{n:'미믹',tier:'M',ty:[],tb:0,atk:0,dice:[6],loot:[2,2],tx:'싸우는 상대들이 가진 무기·부적·아이템 1개마다 공격력 +1. 보스 미터 5부터 보상 3, 6부터 D10.'},
 goat:{n:'비명 염소',tier:'H',ty:['CLIFF','DARK'],tb:2,atk:5,dice:[4],loot:[3,4],tx:'이 몬스터와 싸울 때는 주사위를 더 굴리거나 다시 굴릴 수 없다.'},
 minotaur:{n:'미노타우로스',tier:'H',ty:['MUDDY'],tb:1,atk:5,dice:[6,6],loot:[4,5],tx:'굴린 방향으로 갈 수 있는 끝까지 돌진한다. 돌진해서 내 방에 들어오면 3D6을 굴린다.'},
};
const BOSS={n:'우주 고래',hp:1,atk:5,dice:[6],tx:'싸우는 인원 1명마다 공격력 +10. 보스 미터 8부터 매 라운드 방 하나를 부숴 지나갈 수 없게 만든다. 부순 방 1개마다 공격력 +1.'};

const ITEMS = {
 pointy:{n:'뾰족 막대기',c:'w',atk:1,tx:'공격력 +1'},
 sword:{n:'철검',c:'w',atk:2,tx:'공격력 +2'},
 cane:{n:'주사위 지팡이',c:'w',atk:0,tx:'라운드마다 1번, 나나 동료의 주사위 하나를 최고 숫자로 바꾼다.'},
 kunai:{n:'쿠나이 사슬',c:'w',atk:1,tx:'공격력 +1. 라운드마다 1번, 내 차례에 옆 방의 적을 내 방으로 끌어온다.'},
 boomstick:{n:'빅붐 막대',c:'w',atk:3,tx:'공격력 +3'},
 charm:{n:'기본 부적',c:'c',die:[6],tx:'주사위가 D6이 된다.'},
 supercharm:{n:'슈퍼 부적',c:'c',die:[10],tx:'주사위가 D10이 된다.'},
 ultracharm:{n:'울트라 부적',c:'c',die:[6,6],tx:'주사위가 D6 2개가 된다.'},
 bag:{n:'무한 가방',c:'c',die:[6],tx:'아이템을 6개까지 든다. 라운드마다 1번, 멀리 있는 동료에게 아이템을 보낸다. 주사위 D6.'},
 dual:{n:'쌍검 부적',c:'c',die:[6],tx:'무기를 2개 장착할 수 있다. 주사위 D6.'},
 lightning:{n:'병 속의 번개',c:'o',fight:'add',die:4,tx:'전투 굴림에 D4를 더한다.'},
 boombottle:{n:'빅붐 병',c:'o',fight:'add',die:10,tx:'전투 굴림에 D10을 더한다.'},
 mushroom:{n:'버섯 폭탄',c:'o',fight:'kill',tx:'체력 1을 잃고 적 하나를 즉시 처치한다. 보상 없음. 보스에게는 안 통한다. 체력이 1이면 내가 쓰러진다.'},
 warp:{n:'워프오매틱',c:'o',field:'warp',tx:'D4를 굴려 몬스터 하나를 그 번호 방향으로 옮긴다. (보스 불가)'},
 omega:{n:'오메가 워프오매틱',c:'o',field:'omega',tx:'적 하나를 원하는 방으로 옮긴다. (갈 수 있는 방만)'},
 allywarp:{n:'동료 워프',c:'o',field:'allywarp',tx:'동료 한 명을 내 방으로 데려온다. (전투 중 불가)'},
 teamwarp:{n:'팀 워프',c:'o',field:'teamwarp',tx:'동료 모두를 내 방으로 데려온다. (전투 중 불가)'},
 pacifier:{n:'쪽쪽이',c:'o',fight:'flee',tx:'싸우지 않고 전투를 끝내고 옆 방으로 빠져나간다. (전투 중에만)'},
 phaser:{n:'벽 통과기',c:'o',field:'phaser',tx:'이번 차례 동안 탐험한 방을 이동력 없이 지나간다. 몬스터가 있어도 멈추지 않는다.'},
 trekker:{n:'지형 탐험가',c:'o',field:'trekker',tx:'지형 방에서 같은 지형의 다른 방으로 이동한다.'},
 motherlode:{n:'대박 주사위',c:'o',fight:'mother',die:20,tx:'체력 1을 잃고 D20을 굴려 더한다. 체력이 1이면 못 쓴다.'},
 radio:{n:'원격 지원 무전기',c:'o',fight:'radio',tx:'다른 동료가 싸울 때 그 전투에 추가 인원으로 참가한다. (내가 전투 중이면 불가)'},
 loaded:{n:'조작된 주사위',c:'o',fight:'reroll',tx:'원하는 주사위 하나를 다시 굴린다.'},
 foresight:{n:'예지력',c:'o',field:'foresight',tx:'새 방에 들어가기 전에 탐험 카드 4장을 보고 1장을 골라 놓는다.'},
 binoculars:{n:'쌍안경',c:'o',field:'binoculars',tx:'내 방 옆 빈 곳에 새 방을 놓는다. 보스 경보는 일어나지 않는다.'},
 freeze:{n:'얼음 가루',c:'o',field:'freeze',tx:'몬스터 하나가 다음 몬스터 이동 단계에 움직이지 못한다.'},
};
// 탐험 카드 종류 → 방
const ROOMK = {
 cliff:{n:'절벽',terr:'CLIFF',tiles:['t_cliff']},
 dark:{n:'연기 방',terr:'DARK',tiles:['t_dark']},
 water:{n:'물 방',terr:'WATER',tiles:['t_water']},
 mud:{n:'진흙 방',terr:'MUDDY',tiles:['t_mud']},
 loot:{n:'보물 방',tiles:['t_loot'],tx:'놓일 때 아이템 3개가 생긴다.'},
 collapse:{n:'무너지는 방',tiles:['t_collapse'],tx:'놓일 때 아이템 1개. 3번 지나가면 무너져 지나갈 수 없게 된다. 그 안의 동물은 체력 1을 잃고 시작 방으로, 보스가 아닌 몬스터는 죽는다.'},
 trap:{n:'슬라임 함정 방',tiles:['t_trap'],tx:'동물이 들어오면 한 차례 동안 갇힌다.'},
 spawn:{n:'몬스터 소환 방',tiles:['t_spawn'],tx:'몬스터 소환 단계에 아무도 없으면 동전을 던져 앞면이면 몬스터가 나온다.'},
 L:{n:'L자 방',tiles:['t_L1','t_L2']},
 hall:{n:'복도',tiles:['t_hall']},
 T:{n:'T자 방',tiles:['t_T1','t_T2','t_T3','t_T4']},
 split:{n:'갈림 방',tiles:['t_S1','t_S2','t_S3','t_S4'],tx:'점선 대각선 벽으로 나뉜 두 칸짜리 방. 두 칸은 서로 다른 방이라 벽 너머 몬스터와는 싸우지 않아요.'},
 start:{n:'시작 방',tiles:['t_start']},
 boss:{n:'보스 방',tiles:['t_boss']},
};
const MOD_KO={BA:'!! 보스 경보 !!',AM:'기습!',LO:'방 털기',GI:'낯선 이의 선물'};
const MOD_TX={BA:'보스 미터가 1 올라간다.',AM:'몬스터 1마리가 이 방에 나타난다.',LO:'이 방에 아이템 1개를 놓는다.',GI:'시작 방에 아이템 1개를 놓는다.'};
// 타일 출구 (그림 기준 방향 → 주사위 번호)
const C1={N:[1],E:[2],W:[3],S:[4]}, C2={N:[1],E:[2],W:[4],S:[3]};
const TILES = {
 t_start:[{N:[],E:[],S:[],W:[]}], t_boss:[{N:[]}],
 t_cliff:[C1],t_dark:[C1],t_mud:[C1],t_trap:[C1],t_loot:[C1],t_spawn:[C1],t_water:[C2],t_collapse:[C2],
 t_hall:[{N:[1,2],S:[3,4]}],
 t_L1:[{N:[3,4],W:[1,2]}],t_L2:[{N:[1,2],W:[3,4]}],
 t_T1:[{N:[3],W:[2,4],S:[1]}],t_T2:[{N:[1],W:[2,4],S:[3]}],t_T3:[{N:[4],W:[1,3],S:[2]}],t_T4:[{N:[2],W:[1,3],S:[4]}],
 t_S1:[{N:[3,4],W:[1,2]},{E:[3,4],S:[1,2]}],t_S2:[{N:[3,4],W:[1,2]},{E:[1,2],S:[3,4]}],
 t_S3:[{N:[1,2],W:[3,4]},{E:[1,2],S:[3,4]}],t_S4:[{N:[1,2],W:[3,4]},{E:[3,4],S:[1,2]}],
};
const METER_KO=['','1. 아무 일 없음','2. 몬스터 소환 방 추가','3. 중급 몬스터 추가','4. 몬스터 소환 방 추가','5. 상급 몬스터 추가','6. 보스 방 등장','7. 몬스터 소환 방 추가','8. 보스가 움직이기 시작'];
