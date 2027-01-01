/** 512 yes-or-no answers about how a cut-out looks, as 16 whole numbers. */
export type Print = readonly number[];

type Pictured = {
  taken: number;
  print?: Print;
  /** The AI gives pictures of one food the same name here. */
  same?: string;
  /** It was cut out from beside someone, so it's smaller than a photo of just the food. */
  piece?: boolean;
};

/** Copies of one photo differ in up to 64 answers, even made small or sent through WhatsApp. Different dishes start at about 93. */
const COPY = 70;
/** The same food is only photographed again this soon. Later it's another helping. */
export const SITTING_MS = 3 * 60 * 60_000;

export function isSame(a: Pictured, b: Pictured) {
  if (a.same && a.same === b.same) return true;
  if (!a.print || !b.print) return false;
  let differences = 0;
  // Most pairs are far apart, so a big wall is quick to go through when it stops early.
  for (let i = 0; i < a.print.length && differences <= COPY; i++) differences += ones(a.print[i] ^ b.print[i]);
  return differences <= COPY;
}

/** How many bits of a whole number are 1. */
function ones(n: number) {
  const pairs = n - ((n >>> 1) & 0x55555555);
  const fours = (pairs & 0x33333333) + ((pairs >>> 2) & 0x33333333);
  return Math.imul((fours + (fours >>> 4)) & 0x0f0f0f0f, 0x01010101) >>> 24;
}

/** The ones that show the same food as another. The first one stays, or the first that isn't a piece. */
export function repeats<T extends Pictured>(foods: readonly T[]): Set<T> {
  const first: T[] = [];
  const again = new Set<T>();
  for (const food of [...foods.filter((f) => !f.piece), ...foods.filter((f) => f.piece)]) {
    if (first.some((f) => isSame(f, food))) again.add(food);
    else first.push(food);
  }
  return again;
}

/** Foods photographed close enough together to be the same one, when there's more than one. They come in order of time. */
export function sittings<T extends Pictured>(foods: readonly T[]): T[][] {
  const all: T[][] = [];
  for (const food of foods) {
    const last = all.at(-1);
    if (last && Math.abs(last[0].taken - food.taken) <= SITTING_MS) last.push(food);
    else all.push([food]);
  }
  return all.filter((s) => s.length > 1);
}
