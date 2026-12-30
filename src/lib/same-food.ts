/** 512 yes-or-no answers about how a cut-out looks, as 16 whole numbers. */
export type Print = readonly number[];

type Pictured = { taken: number; print?: Print };

/** Copies of one photo differ in up to 64 answers, even made small or sent through WhatsApp. Different dishes start at about 93. */
const COPY = 70;
/** Two shots of one plate differ in up to about 120. That's close to dishes that only look alike, so the time has to match too. */
const SAME_PLATE = 118;
const MOMENTS_MS = 10 * 60_000;

function isSame(a: Pictured, b: Pictured) {
  if (!a.print || !b.print) return false;
  const most = Math.abs(a.taken - b.taken) <= MOMENTS_MS ? SAME_PLATE : COPY;
  let differences = 0;
  // Most pairs are far apart, so a big wall is quick to go through when it stops early.
  for (let i = 0; i < a.print.length && differences <= most; i++) differences += ones(a.print[i] ^ b.print[i]);
  return differences <= most;
}

/** How many bits of a whole number are 1. */
function ones(n: number) {
  const pairs = n - ((n >>> 1) & 0x55555555);
  const fours = (pairs & 0x33333333) + ((pairs >>> 2) & 0x33333333);
  return Math.imul((fours + (fours >>> 4)) & 0x0f0f0f0f, 0x01010101) >>> 24;
}

/** The ones that show the same food as one before them. */
export function repeats<T extends Pictured>(foods: readonly T[]): Set<T> {
  const first: T[] = [];
  const again = new Set<T>();
  for (const food of foods) {
    if (first.some((f) => isSame(f, food))) again.add(food);
    else first.push(food);
  }
  return again;
}
