// 게임의 숫자는 거의 다 여기 있어요. 바꿔 보면서 난이도를 맞춰 보세요.

const M = 6;                 // 1미터가 몇 픽셀인지
const WORLD_W = 2800;        // 바다의 폭
const BOTTOM = 3000;         // 바닥 깊이 (미터)

// 업그레이드: cost는 다음 단계로 올리는 값, value는 단계별 성능
const UPGRADES = {
  glass: {
    name: '유리창',
    cost: [220, 750, 1900],
    value: [900, 1500, 2300, 3500],
    tell: (v) => `한계 깊이 ${v}m`,
  },
  tank: {
    name: '산소통',
    cost: [180, 600, 1500],
    value: [90, 140, 200, 290],
    tell: (v) => `${v}초`,
  },
  engine: {
    name: '엔진',
    cost: [160, 550, 1400],
    value: [250, 300, 355, 420],
    tell: (v) => `속도 ${v}`,
  },
};

// 보물: 깊이(미터) 범위, 값, 무게, 개수
const TREASURES = [
  { id: 'pearl', name: '진주조개', from: 50, to: 480, gold: 40, weight: 1, count: 16 },
  { id: 'vase', name: '낡은 도자기', from: 140, to: 800, gold: 75, weight: 2, count: 14 },
  { id: 'coins', name: '금화 주머니', from: 380, to: 1300, gold: 140, weight: 2, count: 14 },
  { id: 'bell', name: '난파선의 종', from: 650, to: 1700, gold: 240, weight: 4, count: 11 },
  { id: 'crystal', name: '수정', from: 1000, to: 2400, gold: 380, weight: 3, count: 12 },
  { id: 'box', name: '블랙박스', from: 1400, to: 2800, gold: 560, weight: 3, count: 10 },
  { id: 'idol', name: '고대 석상', from: 1900, to: 2950, gold: 900, weight: 6, count: 8 },
];
const HEART = { id: 'heart', name: '심해의 심장', gold: 3000, weight: 8 };

// 도감: 불빛이나 창에 잠깐 비추면 발견돼요.
const SPECIES = {
  sardine: { name: '정어리 떼', gold: 20 },
  whale: { name: '혹등고래', gold: 120 },
  jelly: { name: '해파리', gold: 40 },
  lantern: { name: '샛비늘치 떼', gold: 80 },
  angler: { name: '아귀', gold: 150 },
  siphon: { name: '관해파리', gold: 260 },
  it: { name: '그것', gold: 1000 },
};
