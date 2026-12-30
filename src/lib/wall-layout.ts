/** What the food on the wall is laid out as. */
export type WallShape = 'pile' | keyof typeof SHAPES;

/** The pixel pictures' outlines, 24 across. */
const SHAPES = {
  banana: [
    '.....................##.',
    '....................###.',
    '...................####.',
    '###...............#####.',
    '####.............#######',
    '#####...........########',
    '######.........#########',
    '.########...############',
    '.########...############',
    '.######################.',
    '..#####################.',
    '...####################.',
    '...####################.',
    '....###################.',
    '....###################.',
    '......###############...',
    '......###############...',
    '.........#########......',
  ],
  heart: [
    '...######......######...',
    '...######......######...',
    '...######......######...',
    '########################',
    '########################',
    '########################',
    '########################',
    '########################',
    '########################',
    '########################',
    '########################',
    '########################',
    '...##################...',
    '...##################...',
    '...##################...',
    '......############......',
    '......############......',
    '......############......',
    '.........######.........',
    '.........######.........',
    '.........######.........',
  ],
  mug: [
    '...#############........',
    '...#############........',
    '..##############........',
    '###################.....',
    '###################.....',
    '###################.....',
    '###################.....',
    '###################.....',
    '########################',
    '########################',
    '########################',
    '###################..###',
    '###################..###',
    '###################..###',
    '###################..###',
    '###################..###',
    '########################',
    '########################',
    '########################',
    '###################.....',
    '###################.....',
    '..##############........',
    '...#############........',
    '...#############........',
  ],
} as const;

/** With fewer foods than this, a shape can't be made out. */
export const ENOUGH_FOR_SHAPES = 24;

const BIGGEST = 110;
/** Foods are turned a little and some are bigger, so each needs this many times its size. */
const ROOM = 1.25;
/** How far around each next food goes, so a pile fills evenly from the middle out. */
const TURN = Math.PI * (3 - Math.sqrt(5));

export type Layout = {
  /** How far each food's middle is from the wall's. */
  spots: { x: number; y: number }[];
  /** Longest side of a food. */
  size: number;
};

const chance = (id: number, salt: number) => {
  const n = Math.sin(id * 12.9898 + salt * 78.233) * 43758.5453;
  return n - Math.floor(n);
};

/** A food's own size and turn in degrees, the same every time, so a wall looks thrown together but stays put. */
export const tossed = (id: number) => ({ bigger: 0.85 + chance(id, 1) * 0.35, turn: (chance(id, 2) - 0.5) * 28 });

/** Where `count` foods go, to fill `width` by `height`. The first is in the middle of a pile, or the top of a shape. */
export function layOut(count: number, shape: WallShape, width: number, height: number): Layout {
  if (count === 0 || width <= 0 || height <= 0) return { spots: [], size: 0 };
  return shape === 'pile' ? pile(count, width, height) : fill(SHAPES[shape], count, width, height);
}

function pile(count: number, width: number, height: number): Layout {
  const size = Math.min(BIGGEST, Math.sqrt((width * height * 0.8) / Math.max(count, 6)) * 1.05);
  const spots = Array.from({ length: count }, (_, i) => {
    const out = count === 1 ? 0 : Math.sqrt((i + 0.5) / count);
    // The ones at the edge stay whole.
    return {
      x: (Math.cos(i * TURN) * out * (width - ROOM * size)) / 2,
      y: (Math.sin(i * TURN) * out * (height - ROOM * size)) / 2,
    };
  });
  return { spots, size };
}

function fill(rows: readonly string[], count: number, width: number, height: number): Layout {
  const across = rows[0].length;
  const down = rows.length;
  // Closer and closer rows, until every food has a place.
  let gap = Math.sqrt((across * down) / count) * 1.25;
  let places = placesIn(rows, gap);
  while (places.length < count) {
    gap *= 0.96;
    places = placesIn(rows, gap);
  }
  const scale = Math.min(width / (across + gap * ROOM), height / (down + gap * ROOM));
  const spots = Array.from({ length: count }, (_, i) => {
    const [x, y] = places[Math.floor((i * places.length) / count)];
    return { x: (x - across / 2) * scale, y: (y - down / 2) * scale };
  });
  return { spots, size: Math.min(BIGGEST, gap * scale * 1.12) };
}

/** Every place `gap` apart that's inside the shape, row by row, each row shifted by half. */
function placesIn(rows: readonly string[], gap: number): [number, number][] {
  const places: [number, number][] = [];
  for (let y = gap / 2, row = 0; y < rows.length; y += gap * 0.9, row++) {
    for (let x = row % 2 ? gap : gap / 2; x < rows[0].length; x += gap) {
      if (rows[Math.floor(y)][Math.floor(x)] === '#') places.push([x, y]);
    }
  }
  return places;
}
