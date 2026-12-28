// 그림 파일 없이 글자로 찍은 픽셀 그림이에요. 글자 하나가 점 하나, 16x16칸.
// PALETTE에서 글자의 색을 바꾸면 그림 색이 바뀌어요.

const PALETTE = {
  o: '#1c1440', // 외곽선
  w: '#ffffff',
  g: '#b9c2dc', // 쇠
  G: '#7d88b0', // 어두운 쇠
  r: '#e5303f',
  R: '#a81c33',
  b: '#2f6bff', // 용사 옷
  B: '#1f49bd',
  y: '#ffe27a',
  n: '#9a5a2e', // 나무
  N: '#6d3b1f',
  t: '#1fb58f', // 몬스터
  T: '#128068',
  c: '#5fe0ff', // 열쇠
  C: '#22a7d6',
};

const ART = {
  hero1: [
    '................',
    '...rr...........',
    '..rrrrooooo.....',
    '..rrrogwwwwo....',
    '..rr.ogwwwwwo...',
    '..r..ogwwooooo..',
    '.....oggwoyoyo..',
    '.....oggwooooo..',
    '......oggwwwo...',
    '.....oobbbboo...',
    '....ogobbbbogo..',
    '....ogoBbbbogo..',
    '.....ooBbbbbo...',
    '......oBBbbo....',
    '.....oGGooGGo...',
    '.....oooo.oooo..',
  ],
  hero2: [
    '...rr...........',
    '..rrrrooooo.....',
    '.rrrrogwwwwo....',
    '.rr..ogwwwwwo...',
    '.....ogwwooooo..',
    '.....oggwoyoyo..',
    '.....oggwooooo..',
    '......oggwwwo...',
    '.....oobbbboo...',
    '....ogobbbbogo..',
    '....ogoBbbbogo..',
    '.....ooBbbbbo...',
    '......oBBbbo....',
    '....oGGooGGGo...',
    '...oGGo..oooo...',
    '....oo..........',
  ],
  sword: [
    '................',
    '............ooo.',
    '...........owwo.',
    '..........owgwo.',
    '.........owgwo..',
    '........owgwo...',
    '.......owgwo....',
    '......owgwo.....',
    '..oo.owgwo......',
    '..oroowwo.......',
    '...orroo........',
    '....orro........',
    '...onorro.......',
    '..ono.ooo.......',
    '..oo............',
    '................',
  ],
  key: [
    '................',
    '................',
    '....oooo........',
    '...occcco.......',
    '..occooCco......',
    '..oco..oCo......',
    '..oco..oCooooo..',
    '..occooCcccccco.',
    '...occcCoCoCoCo.',
    '....oooo.o.oCo..',
    '............o...',
    '................',
    '................',
    '................',
    '................',
    '................',
  ],
  monster1: [
    '................',
    '................',
    '..oo........oo..',
    '..owo.oooo.owo..',
    '...ooottttooo...',
    '...ottttttttto..',
    '..otttttttttto..',
    '..otoottttooto..',
    '.ottwoottoowtto.',
    '.ottwwottowwtto.',
    '.otttttttttttTo.',
    '.ottowowowowtTo.',
    '.ottoooooooottTo',
    '.oTttttttttttTTo',
    '..oTTTTTTTTTTTo.',
    '...ooooooooooo..',
  ],
  door: [
    '.oooooooooooooo.',
    '.onnnnNnnnnNnno.',
    '.onnnnNnnnnNnno.',
    '.oGGGGGGGGGGGGo.',
    '.onnnnNnnnnNnno.',
    '.onnnnNnnnnNnno.',
    '.onnnoooonnNnno.',
    '.onnoccccoNNnno.',
    '.onnococcoNNnno.',
    '.onnoccccoNNnno.',
    '.onnnoooonnNnno.',
    '.onnnnNnnnnNnno.',
    '.oGGGGGGGGGGGGo.',
    '.onnnnNnnnnNnno.',
    '.onnnnNnnnnNnno.',
    '.oooooooooooooo.',
  ],
  spike: [
    '................',
    '................',
    '................',
    '................',
    '...o.......o....',
    '..owo.....owo...',
    '..owo.....owo...',
    '..owgo....owgo..',
    '.owwgo...owwgo..',
    '.owwGo.o.owwGo..',
    '.owwGoowoowwGoo.',
    'owwwgGowgowwgGwo',
    'owwwgGowgGwwgGwg',
    'owwggGowgGwwgGwg',
    'owwggGwwgGwggGwG',
    'oooooooooooooooo',
  ],
  goal: [
    '.....oooooo.....',
    '...oowwwwwwoo...',
    '..owwwbbbbwwwo..',
    '..owbbbbbbbbwo..',
    '.owwbbbyybbbwwo.',
    '.owbbbbyybbbbwo.',
    '.owbyyyyyyyybwo.',
    '.owbbyyyyyybbwo.',
    '.owbbbyyyybbbwo.',
    '.owbbyyyyyybbwo.',
    '.owbbyybbyybbwo.',
    '.owbbbbbbbbbbwo.',
    '.owBBBBBBBBBBwo.',
    '.owBBBBBBBBBBwo.',
    '.owBBBBBBBBBBwo.',
    '.oooooooooooooo.',
  ],
  switchA: [
    '................',
    '................',
    '................',
    '................',
    '................',
    '..orro..........',
    '..orrro.........',
    '...orro.........',
    '....oGo.........',
    '....oGGo........',
    '.....oGo........',
    '.....oGGo.......',
    '...oooooooooo...',
    '..owwggggggGGo..',
    '..oggggGGGGGGo..',
    '..oooooooooooo..',
  ],
  disk: [
    '................',
    '................',
    '..oooooooooooo..',
    '..obwwwwwwwwbo..',
    '..obwrrrrrrwbo..',
    '..obwwwwwwwwbo..',
    '..obwggggggwbo..',
    '..obwwwwwwwwbo..',
    '..obbbbbbbbbbo..',
    '..obbggggggbbo..',
    '..obbgggoogbbo..',
    '..obbgggoogbbo..',
    '..obbggggggbbo..',
    '..oooooooooooo..',
    '................',
    '................',
  ],
};

const Sprites = (() => {
  function bake(rows, flip) {
    const c = document.createElement('canvas');
    c.width = c.height = 16;
    const g = c.getContext('2d');
    rows.forEach((row, y) => {
      [...row].forEach((ch, x) => {
        if (!PALETTE[ch]) return;
        g.fillStyle = PALETTE[ch];
        g.fillRect(flip ? 15 - x : x, y, 1, 1);
      });
    });
    return c;
  }
  const out = {};
  for (const [name, rows] of Object.entries(ART)) {
    out[name] = bake(rows, false);
    out[name + 'Flip'] = bake(rows, true);
  }
  return out;
})();
