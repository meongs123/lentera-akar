/* Lentera Akar — level definitions (classic script, file:// safe).
   Grid chars: # wall, . floor, S start, E dawn gate (exit), C checkpoint,
   o resin pod, x live rail tile, G arc gate tile.
   arcs[] parallels the G tiles: dir 'h' = arc segment runs horizontally
   across the tile, 'v' = vertically. period/offset in seconds. */
var LA = (typeof window !== 'undefined')
  ? (window.LA = window.LA || {})
  : (globalThis.LA = globalThis.LA || {});

LA.LEVELS = [
  {
    name: 'Muara Akar', sub: 'Belajar meluncur, jangan sentuh rel kuningan', par: 22,
    grid: [
      '###################',
      '#S.........#......#',
      '#.....xxx.........#',
      '################..#',
      '#.........xx...C..#',
      '#o...#............#',
      '##..###############',
      '##.C..............#',
      '##....xx..........#',
      '################GG#',
      '#########........E#',
      '#########.........#',
      '###################'
    ],
    arcs: [
      { x: 16, y: 9, dir: 'h', period: 4.6, offset: 0 },
      { x: 17, y: 9, dir: 'h', period: 4.6, offset: 0 }
    ]
  },
  {
    name: 'Jalan Pintas Getah', sub: 'Pintasan berbusur, atau memutar dengan aman', par: 20,
    grid: [
      '#####################',
      '#S............xx....#',
      '#....xx.........#...#',
      '##########GG######..#',
      '##########..######..#',
      '##..#.....C.........#',
      '##.....xx...........#',
      '##..#################',
      '##..#################',
      '#..C........xxx.....#',
      '#o....xx.#..........#',
      '#####..###########GG#',
      '#####o.###.....C...E#',
      '##########..........#',
      '#####################'
    ],
    arcs: [
      { x: 10, y: 3, dir: 'h', period: 3.6, offset: 0.8 },
      { x: 11, y: 3, dir: 'h', period: 3.6, offset: 0.8 },
      { x: 18, y: 11, dir: 'h', period: 4.0, offset: 0 },
      { x: 19, y: 11, dir: 'h', period: 4.0, offset: 0 }
    ]
  },
  {
    name: 'Saluran Lumut', sub: 'Tiga gerbang busur, rel di setiap tikungan', par: 28,
    grid: [
      '#######################',
      '#....xxx.#............#',
      '#S..........xx........#',
      '####################GG#',
      '####################..#',
      '##.........xx.....C...#',
      '##..#.xx..............#',
      '##GG###################',
      '##..###################',
      '#..C.xx...........#...#',
      '#o............xxx.....#',
      '######..############GG#',
      '######o.....C.....x..E#',
      '########..#...........#',
      '#######################'
    ],
    arcs: [
      { x: 20, y: 3, dir: 'h', period: 4.2, offset: 0 },
      { x: 21, y: 3, dir: 'h', period: 4.2, offset: 0 },
      { x: 2, y: 7, dir: 'h', period: 3.8, offset: 1.4 },
      { x: 3, y: 7, dir: 'h', period: 3.8, offset: 1.4 },
      { x: 20, y: 11, dir: 'h', period: 3.6, offset: 0.6 },
      { x: 21, y: 11, dir: 'h', period: 3.6, offset: 0.6 }
    ]
  },
  {
    name: 'Rel di Bawah Akar', sub: 'Slalom rel rapat dan gerbang melintang', par: 33,
    grid: [
      '###########################',
      '#S.........#....xxx.......#',
      '#....xxx..................#',
      '########################GG#',
      '########################..#',
      '##..#.........xx....C.....#',
      '##.....xx.................#',
      '##GG#######################',
      '##..#######################',
      '#..C..xx..........C.......#',
      '#o..........xxx......#....#',
      '########..##############GG#',
      '########o.##############..#',
      '######....C.....G...xx...E#',
      '######...xx.....G.........#',
      '####################o.#####',
      '###########################'
    ],
    arcs: [
      { x: 24, y: 3, dir: 'h', period: 4.0, offset: 0 },
      { x: 25, y: 3, dir: 'h', period: 4.0, offset: 0 },
      { x: 2, y: 7, dir: 'h', period: 3.6, offset: 1.2 },
      { x: 3, y: 7, dir: 'h', period: 3.6, offset: 1.2 },
      { x: 24, y: 11, dir: 'h', period: 3.4, offset: 0.5 },
      { x: 25, y: 11, dir: 'h', period: 3.4, offset: 0.5 },
      { x: 16, y: 13, dir: 'v', period: 3.8, offset: 2.0 },
      { x: 16, y: 14, dir: 'v', period: 3.8, offset: 2.0 }
    ]
  },
  {
    name: 'Gerbang Fajar Terakhir', sub: 'Semua rel, semua busur, satu lentera', par: 55,
    grid: [
      '#############################',
      '#S.........#......xxx.......#',
      '#....xxx....................#',
      '##########################GG#',
      '##########################..#',
      '##..#...........xx....C.....#',
      '##....xx.............xx.....#',
      '##GG#########################',
      '##..#########################',
      '#..C..xx...............#....#',
      '#o...........xxx............#',
      '##########################GG#',
      '##########################..#',
      '##......xx..#......C........#',
      '##.............xx...........#',
      '##GG######o.############..###',
      '##...C......xx.......E.#o.###',
      '##................#....######',
      '#############################'
    ],
    arcs: [
      { x: 26, y: 3, dir: 'h', period: 3.8, offset: 0 },
      { x: 27, y: 3, dir: 'h', period: 3.8, offset: 0 },
      { x: 2, y: 7, dir: 'h', period: 3.4, offset: 1.1 },
      { x: 3, y: 7, dir: 'h', period: 3.4, offset: 1.1 },
      { x: 26, y: 11, dir: 'h', period: 3.4, offset: 0.4 },
      { x: 27, y: 11, dir: 'h', period: 3.4, offset: 0.4 },
      { x: 2, y: 15, dir: 'h', period: 3.2, offset: 1.8 },
      { x: 3, y: 15, dir: 'h', period: 3.2, offset: 1.8 }
    ]
  }
];

if (typeof module !== 'undefined' && module.exports) module.exports = LA;
