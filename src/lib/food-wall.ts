import { requireOptionalNativeModule } from 'expo';
import { useSyncExternalStore } from 'react';

import { ApiError } from '@/api/client';
import { checkFood } from '@/api/generated/endpoints';

import { cutOutTo, modelReady } from './cutouts';
import { repeats, type Print } from './same-food';
import { layOut, tossed, type WallShape } from './wall-layout';

/** Missing on iPhone, on the web, and in installs from before the food wall. */
const FoodFinder = requireOptionalNativeModule<{
  folder: string;
  foodModel?: number;
  /** What a cut-out looks like. Not in installs before 0.1.48. */
  print?(name: string): Promise<number[]>;
  /** A small JPEG of a cut-out, in base64. Not in installs before 0.1.45, which show everything they cut out. */
  smallCopy?(name: string): Promise<string>;
  readWall(): string | null;
  keepWall(wall: string): void;
  deleteCut(name: string): void;
  deleteAll(): void;
  photos(): Promise<{ ids: number[]; taken: number[]; screenshots: number; others?: number }>;
  check(ids: number[]): Promise<{ food: number[]; unreadable: number[]; openMs: number; lookMs: number }>;
  keepAwake(on: boolean): void;
  /** Each place is [x, y, longest side, degrees], from the top left, in pixels. Not in 0.1.39. */
  draw?(cuts: string[], places: number[][], width: number, height: number): Promise<string>;
}>('FoodFinder');

/** Whether this install can look through the gallery. */
export const canFindFood = FoodFinder !== null;

/** Whether the server checks what this install cuts out. */
const asksServer = !!FoodFinder?.smallCopy;

type Cut = { file: string; width: number; height: number };

type Food = {
  id: number;
  /** When the photo was taken. A photo is the same one only if this matches too. */
  taken: number;
  /** Null when nothing good could be cut out, missing until it's tried. */
  cut?: Cut | null;
  /** How many times cutting it out failed. */
  tries?: number;
  /** The person said it isn't food. */
  notFood?: boolean;
  /** What the server's AI said about the cut-out, missing until it's asked. */
  isFood?: boolean;
  /** What the cut-out looks like. */
  print?: Print;
  /** How many times asking about it alone failed. */
  asks?: number;
};

/** How long the last full look took, in milliseconds. */
export type Timings = {
  photos: number;
  screenshots: number;
  /** From start to the last photo checked. */
  findMs: number;
  /** Opening and checking, added up over every photo. Several go at once. */
  openMs: number;
  lookMs: number;
  /** From start to the last food cut out and checked. */
  allMs: number;
  /** Cutting, added up over every food. */
  cutMs: number;
  cuts: number;
};

type Kept = {
  /** The person knows cut-outs are sent to be checked, and said go ahead. */
  agreed?: boolean;
  foodModel?: number;
  gallery?: GalleryCounts;
  /** Photos that aren't food, by id and time. */
  checked: string[];
  foods: Food[];
  /** How many the gallery had. */
  photos?: number;
  timings?: Timings;
};

/** A food on the wall. */
export type WallFood = { id: number; taken: number; uri: string; width: number; height: number };

type Progress = Pick<Wall, 'step' | 'done' | 'total' | 'problem'>;

/** `others` are images that aren't from the camera. Installs before 0.1.46 leave out only screenshots. */
type GalleryCounts = { screenshots: number; others?: number; unchecked: number };

export type Wall = {
  /** Whether the person still has to say cut-outs may be sent to be checked. */
  mustAgree: boolean;
  /** Cut-outs that turned out not to be food. */
  notFood: number;
  /** Photos of food that's already on the wall. */
  again: number;
  /** Ones that couldn't be checked yet. They're not on the wall. */
  unasked: number;
  gallery?: GalleryCounts;
  /** Newest first. */
  foods: WallFood[];
  /** Food photos nothing good could be cut out of. */
  left: number;
  /** Photos in the gallery. */
  photos: number;
  step: 'resting' | 'finding' | 'waiting' | 'cutting' | 'asking';
  done: number;
  total: number;
  problem: 'finding' | 'cutting' | 'asking' | 'limit' | null;
  timings?: Timings;
};

/** The whole photo, in the gallery. */
export const photoUri = (food: { id: number }) => `content://media/external/images/media/${food.id}`;

/** Few enough that the count keeps moving. */
const BATCH = 32;
const CUTS_AT_ONCE = 2;
/** The wall moves everything over for new food, so not more often than this, and less once it's big. */
const SHOW_EVERY_MS = 700;
const BIG_WALL = 200;
/** After this many failed goes at cutting it out, a food is left out. */
const MOST_TRIES = 3;
/** And after this many whatever happened to the others. */
const GIVE_UP_TRIES = 10;
const KEEP_EVERY_MS = 4_000;
/** The server takes up to this many cut-outs at a time. */
const ASK_BATCH = 12;
const ASKS_AT_ONCE = 3;
const ASK_TIMEOUT_MS = 60_000;
/** One odd cut-out in a batch of 12 fails up to 5 times before it's alone. More in a row means nothing works. */
const MOST_FAILURES = 5;

const RESTING: Progress = { step: 'resting', done: 0, total: 0, problem: null };
const EMPTY: Wall = { ...RESTING, foods: [], mustAgree: asksServer, notFood: 0, again: 0, unasked: 0, left: 0, photos: 0 };
const keyOf = (id: number, taken: number) => `${id}:${taken}`;

let kept: Kept | undefined;
let wall: Wall | undefined;
let progress = RESTING;
const listeners = new Set<() => void>();
/** Who the look going on is for. */
let looking: number | null = null;
let shownAt = 0;
let keptAt = 0;
/** Raised on signing out, so a look started by the last person stops and keeps nothing. */
let person = 0;

function readKept(): Kept {
  if (kept) return kept;
  kept = { checked: [], foods: [] };
  try {
    const found = FoodFinder!.readWall();
    if (found) kept = JSON.parse(found) as Kept;
  } catch (e) {
    console.warn('Could not read the food wall', e);
  }
  return kept;
}

function keep() {
  keptAt = Date.now();
  try {
    FoodFinder!.keepWall(JSON.stringify(readKept()));
  } catch (e) {
    console.warn('Could not keep the food wall', e);
  }
}

/** The same object for a food every time, so only the ones that change are drawn again. */
const shown = new WeakMap<Cut, WallFood>();

const looksLikeFood = ({ isFood }: Food) => !asksServer || !!isFood;

function onWall(food: Food): WallFood[] {
  const { id, taken, cut, notFood } = food;
  if (!cut || notFood || !looksLikeFood(food)) return [];
  let onIt = shown.get(cut);
  if (!onIt) {
    onIt = { id, taken, uri: `${FoodFinder!.folder.replace(/\/$/, '')}/${cut.file}`, width: cut.width, height: cut.height };
    shown.set(cut, onIt);
  }
  return [onIt];
}

const needsRescan = (mine: Kept) => !!FoodFinder?.foodModel && mine.foodModel !== FoodFinder.foodModel;

function draw(): Wall {
  const mine = readKept();
  const mustAgree = asksServer && !mine.agreed;
  if (mustAgree || needsRescan(mine)) return { ...EMPTY, ...progress, mustAgree };
  const { foods, photos = 0, timings } = mine;
  const cuts = foods.filter((f) => f.cut && !f.notFood);
  // One marked Not food counts too, or its twin would take its place.
  const again = repeats(foods.filter((f) => f.cut && looksLikeFood(f)));
  return {
    ...progress,
    mustAgree,
    gallery: mine.gallery,
    photos,
    foods: foods.filter((f) => !again.has(f)).flatMap(onWall),
    again: cuts.filter((f) => again.has(f)).length,
    notFood: cuts.filter((f) => f.isFood === false).length,
    unasked: asksServer ? notAsked(mine).length : 0,
    left: foods.filter((f) => f.cut === null && !f.notFood).length,
    timings,
  };
}

function show(change?: Partial<Progress>, now = true) {
  if (change) progress = { ...progress, ...change };
  const every = (wall?.foods.length ?? 0) > BIG_WALL ? 3 * SHOW_EVERY_MS : SHOW_EVERY_MS;
  if (!now && Date.now() - shownAt < every) return;
  shownAt = Date.now();
  wall = draw();
  listeners.forEach((l) => l());
}

function listen(listener: () => void) {
  listeners.add(listener);
  return () => {
    listeners.delete(listener);
  };
}

export function useFoodWall(): Wall {
  return useSyncExternalStore(
    listen,
    () => (wall ??= FoodFinder ? draw() : EMPTY),
    () => EMPTY,
  );
}

/** Whether this install can make a picture of the wall. */
export const canDrawWall = !!FoodFinder?.draw;

/** A see-through picture of the wall, `width` by `height` points at `scale` pixels each. */
export async function drawWall(foods: WallFood[], shape: WallShape, width: number, height: number, scale: number): Promise<string> {
  if (!FoodFinder?.draw) throw new Error('This install can’t draw the wall.');
  const { spots, size } = layOut(foods.length, shape, width, height);
  const places = foods.map(({ id }, i) => {
    const { bigger, turn } = tossed(id);
    return [(spots[i].x + width / 2) * scale, (spots[i].y + height / 2) * scale, size * bigger * scale, turn];
  });
  return FoodFinder.draw(foods.map((f) => f.uri), places, width * scale, height * scale);
}

/** Takes a food off the wall for good, or puts it back. */
export function setNotFood(food: WallFood, notFood: boolean) {
  const { foods } = readKept();
  const found = foods.find((f) => f.id === food.id && f.taken === food.taken);
  if (!found) return;
  found.notFood = notFood;
  keep();
  show();
}

/** The person said yes to sending cut-outs to be checked. */
export function agreeToChecks() {
  readKept().agreed = true;
  keep();
  show();
}

/**
 * Looks through photos it hasn't checked yet, newest first, and cuts the food out as it's found.
 * It carries on if the page is closed, and picks up where it stopped if the app is.
 */
export async function lookForFood() {
  if (!FoodFinder || looking === person || (asksServer && !readKept().agreed)) return;
  const madeFor = person;
  looking = madeFor;
  const gone = () => madeFor !== person;
  const start = Date.now();
  const spent = { openMs: 0, lookMs: 0, cutMs: 0, cuts: 0 };
  try {
    FoodFinder.keepAwake(true);
    // A wall that's already there stays as it is unless there's something new for it.
    if (draw().foods.length === 0) show({ step: 'finding', done: 0, total: 0, problem: null });
    const gallery = await FoodFinder.photos();
    if (gone()) return;
    let mine = readKept();
    if (needsRescan(mine)) {
      const removed = mine.foods.filter((food) => food.notFood);
      for (const food of mine.foods) {
        if (!food.notFood && food.cut) deleteFile(food.cut.file);
      }
      mine = { agreed: mine.agreed, foodModel: FoodFinder.foodModel, checked: [], foods: removed };
      kept = mine;
    }
    dropMissing(mine, new Set(gallery.ids.map((id, i) => keyOf(id, gallery.taken[i]))));
    const known = new Set([...mine.checked, ...mine.foods.map((f) => keyOf(f.id, f.taken))]);
    const taken = new Map(gallery.ids.map((id, i) => [id, gallery.taken[i]]));
    const fresh = gallery.ids.filter((id) => !known.has(keyOf(id, taken.get(id)!)));
    const uncut = mine.foods.filter((f) => f.cut === undefined && !f.notFood);
    await printAll(mine, gone);
    if (gone()) return;
    mine.photos = gallery.ids.length;
    mine.gallery = { screenshots: gallery.screenshots, others: gallery.others, unchecked: fresh.length };
    progress = { ...progress, problem: null };
    if (fresh.length === 0 && uncut.length === 0) {
      await askServer(gone);
      return;
    }
    show({ step: 'finding', done: 0, total: fresh.length });

    const line = new CutLine(gone, spent);
    line.add(uncut);
    const cutting = line.run();
    let findMs = 0;
    let unread = 0;
    try {
      for (let i = 0; i < fresh.length; i += BATCH) {
        const batch = fresh.slice(i, i + BATCH);
        const { food, unreadable, openMs, lookMs } = await FoodFinder.check(batch);
        if (gone()) return;
        spent.openMs += openMs;
        spent.lookMs += lookMs;
        const isFood = new Set(food);
        // One that can't be opened now is tried again next time.
        const skip = new Set(unreadable);
        unread += unreadable.length;
        mine.gallery.unchecked -= batch.length - unreadable.length;
        const found = batch.filter((id) => isFood.has(id)).map((id): Food => ({ id, taken: taken.get(id)! }));
        mine.checked.push(...batch.filter((id) => !isFood.has(id) && !skip.has(id)).map((id) => keyOf(id, taken.get(id)!)));
        mine.foods.push(...found);
        mine.foods.sort((a, b) => b.taken - a.taken);
        line.add(found);
        findMs = Date.now() - start;
        show({ done: Math.min(i + BATCH, fresh.length) }, false);
        if (Date.now() - keptAt > KEEP_EVERY_MS) keep();
      }
      // A few odd photos are fine, but not a whole gallery of them.
      if (unread === fresh.length && unread >= BATCH && mine.checked.length === 0) progress = { ...progress, problem: 'finding' };
    } catch (e) {
      console.warn('Could not look through the gallery', e);
      progress = { ...progress, problem: 'finding' };
    } finally {
      line.close();
    }
    // Fetching the cutting tool can take minutes, with nothing to watch.
    if (line.waiting) FoodFinder.keepAwake(false);
    show({ step: line.waiting ? 'waiting' : 'cutting', done: line.done, total: line.total });
    await cutting;
    if (gone()) return;
    await askServer(gone);
    if (gone()) return;
    const allMs = Date.now() - start;
    // A few new photos say little about speed, so a big look isn't replaced by a small one.
    if (!progress.problem && fresh.length > 0 && fresh.length >= (mine.timings?.photos ?? 0)) {
      mine.timings = { photos: fresh.length, screenshots: gallery.screenshots, findMs, allMs, ...spent };
    }
  } catch (e) {
    console.warn('Could not look for food', e);
    if (!gone()) progress = { ...progress, problem: 'finding' };
  } finally {
    if (!gone()) {
      looking = null;
      FoodFinder.keepAwake(false);
      keep();
      show({ step: 'resting' });
    }
  }
}

const notAsked = (mine: Kept) => mine.foods.filter((f) => f.cut && !f.notFood && f.isFood === undefined);

/** Sends the cut-outs it hasn't checked to the server. Ones without an answer are tried again on the next look. */
async function askServer(gone: () => boolean) {
  if (!asksServer) return;
  const foods = notAsked(readKept());
  if (foods.length === 0) return;
  show({ step: 'asking', done: 0, total: foods.length });
  const batches = Array.from({ length: Math.ceil(foods.length / ASK_BATCH) }, (_, i) => foods.slice(i * ASK_BATCH, (i + 1) * ASK_BATCH));
  let done = 0;
  let failedInARow = 0;
  let problem: Progress['problem'] = null;
  let stopped = false;
  const worker = async () => {
    for (let batch = batches.shift(); batch && !stopped && !gone(); batch = batches.shift()) {
      const stop = new AbortController();
      const timer = setTimeout(() => stop.abort(), ASK_TIMEOUT_MS);
      try {
        const copies = await Promise.all(batch.map(smallCopy));
        if (gone()) return;
        batch = batch.filter((_, i) => copies[i] !== null);
        if (batch.length === 0) continue;
        const { food } = await checkFood({ cutouts: copies.filter((c) => c !== null) }, { signal: stop.signal });
        if (gone()) return;
        batch.forEach((f, i) => {
          f.isFood = food[i];
        });
        done += batch.length;
        failedInARow = 0;
        keep();
        show({ done });
      } catch (e) {
        if (gone()) return;
        console.warn('Could not check some cut-outs', e);
        const status = e instanceof ApiError ? e.status : 0;
        failedInARow += 1;
        problem = status === 429 ? 'limit' : 'asking';
        // One odd cut-out can fail its whole batch, so the rest are asked about without it. When nothing works, it stops.
        if (status !== 503 || failedInARow > MOST_FAILURES) {
          stopped = true;
        } else if (batch.length > 1) {
          const half = Math.ceil(batch.length / 2);
          batches.push(batch.slice(0, half), batch.slice(half));
        } else if (done > 0) {
          // Only when others were answered, so no food is given up on while the server is down.
          const [odd] = batch;
          odd.asks = (odd.asks ?? 0) + 1;
          if (odd.asks >= MOST_TRIES) odd.isFood = false;
        }
      } finally {
        clearTimeout(timer);
      }
    }
  };
  await Promise.all(Array.from({ length: ASKS_AT_ONCE }, worker));
  if (problem && !gone() && notAsked(readKept()).length > 0) progress = { ...progress, problem: progress.problem ?? problem };
}

/** Null if the file can't be read. Then it's cut out again on the next look. */
async function smallCopy(food: Food) {
  try {
    return await FoodFinder!.smallCopy!(food.cut!.file);
  } catch (e) {
    console.warn('Could not read a cut-out', e);
    food.cut = undefined;
    return null;
  }
}

/** Photos that left the gallery, or that the app may no longer see, leave the wall too. */
function dropMissing(mine: Kept, gallery: ReadonlySet<string>) {
  mine.foods = mine.foods.filter((food) => {
    if (gallery.has(keyOf(food.id, food.taken))) return true;
    if (food.cut) deleteFile(food.cut.file);
    // Still remembered, in case the photo comes back.
    if (food.notFood) mine.checked.push(keyOf(food.id, food.taken));
    return false;
  });
}

function deleteFile(name: string) {
  try {
    FoodFinder!.deleteCut(name);
  } catch (e) {
    console.warn('Could not delete a cut-out', e);
  }
}

const everCut = () => readKept().foods.some((f) => f.cut);

/** Without one, a food is never taken for another. */
async function printOf(file: string): Promise<Print | undefined> {
  try {
    return await FoodFinder!.print?.(file);
  } catch (e) {
    console.warn('Could not tell what a cut-out looks like', e);
    return undefined;
  }
}

/** For cut-outs made before installs could do this. */
async function printAll(mine: Kept, gone: () => boolean) {
  if (!FoodFinder!.print) return;
  for (const food of mine.foods) {
    if (!food.cut || food.print) continue;
    food.print = await printOf(food.cut.file);
    if (gone()) return;
  }
}

/** Food waiting to be cut out, while more is still being found. */
class CutLine {
  waiting = true;
  done = 0;
  total = 0;
  private failed = 0;
  private foods: Food[] = [];
  private closed = false;
  private wake: (() => void)[] = [];

  constructor(
    private gone: () => boolean,
    private spent: { cutMs: number; cuts: number },
  ) {}

  add(foods: Food[]) {
    this.foods.push(...foods);
    this.total += foods.length;
    this.wakeUp();
  }

  close() {
    this.closed = true;
    this.wakeUp();
  }

  async run() {
    try {
      const ready = await modelReady(this.gone);
      this.waiting = false;
      if (this.gone()) return;
      FoodFinder!.keepAwake(true);
      if (!ready) {
        progress = { ...progress, problem: 'cutting' };
        return;
      }
      if (this.closed) show({ step: 'cutting' });
      await Promise.all(Array.from({ length: CUTS_AT_ONCE }, () => this.worker()));
      // A few that never work are left out, but none working at all is worth saying.
      if (this.failed > 0 && this.spent.cuts === 0 && !everCut()) progress = { ...progress, problem: 'cutting' };
    } catch (e) {
      console.warn('Could not cut out gallery photos', e);
      progress = { ...progress, problem: 'cutting' };
    }
  }

  private wakeUp() {
    this.wake.splice(0).forEach((go) => go());
  }

  private async worker() {
    while (!this.gone()) {
      const food = this.foods.shift();
      if (food) await this.cut(food);
      else if (this.closed) return;
      else await new Promise<void>((go) => this.wake.push(go));
    }
  }

  private async cut(food: Food) {
    const start = Date.now();
    // Never the same name for two people, so one's leftovers can't touch the other's.
    const file = `${food.id}-${food.taken}-${person}.webp`;
    try {
      const size = await cutOutTo(photoUri(food), `${FoodFinder!.folder.replace(/\/$/, '')}/${file}`);
      const print = size && !this.gone() ? await printOf(file) : undefined;
      if (this.gone()) {
        deleteFile(file);
        return;
      }
      food.print = print;
      food.cut = size ? { file, ...size } : null;
      this.spent.cutMs += Date.now() - start;
      this.spent.cuts += 1;
    } catch (e) {
      deleteFile(file);
      console.warn('Could not cut out a gallery photo', e);
      if (this.gone()) return;
      this.failed += 1;
      food.tries = (food.tries ?? 0) + 1;
      // It's tried again next time. If nothing else was cut either, it may be the tool that fails, not the photo.
      if (food.tries >= (this.spent.cuts > 0 ? MOST_TRIES : GIVE_UP_TRIES)) food.cut = null;
    }
    this.done += 1;
    show(this.closed ? { done: this.done, total: this.total } : undefined, false);
    if (Date.now() - keptAt > KEEP_EVERY_MS) keep();
  }
}

/** On signing out, so the next person doesn't find it here. */
export function deleteFoodWall() {
  if (!FoodFinder) return;
  person += 1;
  kept = undefined;
  progress = RESTING;
  try {
    FoodFinder.keepAwake(false);
    FoodFinder.deleteAll();
  } catch (e) {
    console.warn('Could not delete the food wall', e);
  }
  show();
}
