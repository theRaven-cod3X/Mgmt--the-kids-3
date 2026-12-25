// The shapes of the testing grounds. '#' is alive, and '/' begins the next row. They are the ones of the desktop app
// (apps/dukat/src/lib/patterns.ts) and of the website's game (public/world-rules.js), and test/testing-grounds.test.js compares them.
export const ANIMALS = [
  { name: 'Rat', does: '18 squares', rows: '.....##./....####/#..####./.#####../..#..#..' },
  { name: 'Ox', does: '26 squares', rows: '#......#/.#....#./.######./.#.##.#./.######./..#..#../..####..' },
  { name: 'Tiger', does: '28 squares', rows: '##....#./###....#/########/#.#.#.#./#######./.#...#..' },
  { name: 'Rabbit', does: '24 squares', rows: '.#..#./.#..#./.#..#./.####./#.##.#/######/.####.' },
  { name: 'Dragon', does: '28 squares', rows: '..#.#.../..####../.##.####/########/.....###/..#.#.../.#.#.#..' },
  { name: 'Snake', does: '17 squares', rows: '.....###/....#.##/.##.#.../#..#..../#......./.#####..' },
  { name: 'Horse', does: '22 squares', rows: '.....##./....####/....#..#/#####.../#####.../.#..#.../.#..#...' },
  { name: 'Goat', does: '24 squares', rows: '..##..../.#..#.../....###./....####/#####.#./#####.../.#..#...' },
  { name: 'Monkey', does: '24 squares', rows: '..####../##....##/#.#..#.#/##....##/.#.##.#./..#..#../...##...' },
  { name: 'Rooster', does: '25 squares', rows: '....#.#./....###./#...#.##/##.####./.#####../..###.../..#.#...' },
  { name: 'Dog', does: '21 squares', rows: '#....##./#....###/.#####../.#####../.#...#../.#...#..' },
  { name: 'Pig', does: '32 squares', rows: '#......#/.######./#.####.#/##....##/##.##.##/.##..##./..####..' },
];
export const KNOWN = [
  { name: 'Glider', does: 'Walks across the board', rows: '.#./..#/###' },
  { name: 'Spaceship', does: 'Flies straight ahead', rows: '.#..#/#..../#...#/####.' },
  { name: 'Big spaceship', does: 'Flies straight ahead', rows: '...##../.#....#/#....../#.....#/######.' },
  { name: 'Blinker', does: 'Turns back and forth', rows: '###' },
  { name: 'Toad', does: 'Turns back and forth', rows: '.###/###.' },
  { name: 'Beacon', does: 'Turns back and forth', rows: '##../##../..##/..##' },
  { name: 'Pulsar', does: 'Beats in three steps', rows: '..###...###../............./#....#.#....#/#....#.#....#/#....#.#....#/..###...###../............./..###...###../#....#.#....#/#....#.#....#/#....#.#....#/............./..###...###..' },
  { name: 'Block', does: 'Never changes', rows: '##/##' },
  { name: 'R-pentomino', does: 'Five squares, much chaos', rows: '.##/##./.#.' },
  { name: 'Acorn', does: 'Grows for thousands of steps', rows: '.#...../...#.../##..###' },
  { name: 'Glider gun', does: 'Fires a glider every 30 steps', rows: '........................#.........../......................#.#.........../............##......##............##/...........#...#....##............##/##........#.....#...##............../##........#...#.##....#.#.........../..........#.....#.......#.........../...........#...#..................../............##......................' },
];
/** Small beginnings from which much grows. The number is how many generations they take on an endless board. */
export const SEEDS = [
  { name: 'R-pentomino', does: '1,103', rows: '.##/##./.#.' },
  { name: 'Acorn', does: '5,206', rows: '.#...../...#.../##..###' },
  { name: 'Rabbits', does: '17,331', rows: '#...###/###..#./.#.....' },
  { name: 'Pi', does: '173', rows: '###/#.#/#.#' },
  { name: 'Thunderbird', does: '243', rows: '###/.../.#./.#./.#.' },
  { name: 'Diehard', does: '130', rows: '......#./##....../.#...###' },
];
