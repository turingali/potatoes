import { requireOptionalNativeModule } from 'expo';
import { Directory, File } from 'expo-file-system';
import { useSyncExternalStore } from 'react';

import { cutOutTo, modelReady } from './cutouts';

/** Missing on iPhone, on the web, and in installs from before the food wall. */
const FoodFinder = requireOptionalNativeModule<{
  folder: string;
  atOnce: number;
  photos(): Promise<{ ids: number[]; taken: number[]; screenshots: number }>;
  check(ids: number[]): Promise<{ food: number[]; unreadable: number[]; openMs: number; lookMs: number }>;
  keepAwake(on: boolean): void;
}>('FoodFinder');

/** Whether this install can look through the gallery. */
export const canFindFood = FoodFinder !== null;

type Cut = { file: string; width: number; height: number };

type Food = {
  id: number;
  /** When the photo was taken. A photo is the same one only if this matches too. */
  taken: number;
  /** Null when nothing good could be cut out, missing until it's tried. */
  cut?: Cut | null;
  /** The person said it isn't food. */
  notFood?: boolean;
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
  /** From start to the last food cut out. */
  allMs: number;
  /** Cutting, added up over every food. */
  cutMs: number;
  cuts: number;
};

type Kept = { checked: string[]; foods: Food[]; timings?: Timings };

/** A food on the wall. */
export type WallFood = { id: number; taken: number; uri: string; width: number; height: number };

export type Wall = {
  /** Newest first. */
  foods: WallFood[];
  /** Food photos nothing good could be cut out of. */
  left: number;
  /** Photos in the gallery. */
  photos: number;
  step: 'resting' | 'finding' | 'waiting' | 'cutting';
  done: number;
  total: number;
  problem: 'finding' | 'cutting' | null;
  timings?: Timings;
};

/** The whole photo, in the gallery. */
export const photoUri = (food: { id: number }) => `content://media/external/images/media/${food.id}`;

/** Few enough that the count keeps moving. */
const BATCH = 32;
const CUTS_AT_ONCE = 2;
/** The wall moves everything over for new food, so not more often than this. */
const SHOW_EVERY_MS = 500;
const KEEP_EVERY_MS = 4_000;

const EMPTY: Wall = { foods: [], left: 0, photos: 0, step: 'resting', done: 0, total: 0, problem: null };
const keyOf = (id: number, taken: number) => `${id}:${taken}`;

let kept: Kept | undefined;
let wall: Wall | undefined;
let progress = EMPTY;
const listeners = new Set<() => void>();
let looking = false;
let shownAt = 0;
let keptAt = 0;
/** Raised on signing out, so a look started by the last person stops and keeps nothing. */
let person = 0;

const folder = () => new Directory(FoodFinder!.folder);

function readKept(): Kept {
  if (kept) return kept;
  kept = { checked: [], foods: [] };
  try {
    const file = new File(folder(), 'wall.json');
    if (file.exists) kept = JSON.parse(file.textSync()) as Kept;
  } catch (e) {
    console.warn('Could not read the food wall', e);
  }
  return kept;
}

function keep() {
  keptAt = Date.now();
  try {
    // Written under another name first, so it's never half there.
    const file = new File(folder(), 'wall.new');
    file.create({ overwrite: true, intermediates: true });
    file.writeSync(JSON.stringify(readKept()));
    file.moveSync(new File(folder(), 'wall.json'), { overwrite: true });
  } catch (e) {
    console.warn('Could not keep the food wall', e);
  }
}

function draw(): Wall {
  const { foods, timings } = readKept();
  const dir = FoodFinder!.folder.replace(/\/$/, '');
  return {
    ...progress,
    foods: foods.flatMap(({ id, taken, cut, notFood }) =>
      cut && !notFood ? [{ id, taken, uri: `${dir}/${cut.file}`, width: cut.width, height: cut.height }] : [],
    ),
    left: foods.filter((f) => f.cut === null && !f.notFood).length,
    timings,
  };
}

function show(change?: Partial<Wall>, now = true) {
  if (change) progress = { ...progress, ...change };
  if (!now && Date.now() - shownAt < SHOW_EVERY_MS) return;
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

/** Takes a food off the wall for good, or puts it back. */
export function setNotFood(food: WallFood, notFood: boolean) {
  const { foods } = readKept();
  const found = foods.find((f) => f.id === food.id && f.taken === food.taken);
  if (!found) return;
  found.notFood = notFood;
  keep();
  show();
}

/**
 * Looks through photos it hasn't checked yet, newest first, and cuts the food out as it's found.
 * It carries on if the page is closed, and picks up where it stopped if the app is.
 */
export async function lookForFood() {
  if (!FoodFinder || looking) return;
  looking = true;
  const madeFor = person;
  const gone = () => madeFor !== person;
  const start = Date.now();
  const spent = { openMs: 0, lookMs: 0, cutMs: 0, cuts: 0 };
  try {
    FoodFinder.keepAwake(true);
    const gallery = await FoodFinder.photos();
    if (gone()) return;
    const mine = readKept();
    dropMissing(mine, new Set(gallery.ids.map((id, i) => keyOf(id, gallery.taken[i]))));
    const known = new Set([...mine.checked, ...mine.foods.map((f) => keyOf(f.id, f.taken))]);
    const taken = new Map(gallery.ids.map((id, i) => [id, gallery.taken[i]]));
    const fresh = gallery.ids.filter((id) => !known.has(keyOf(id, taken.get(id)!)));
    show({ step: 'finding', photos: gallery.ids.length, done: 0, total: fresh.length, problem: null });

    const line = new CutLine(gone, spent);
    line.add(mine.foods.filter((f) => f.cut === undefined && !f.notFood));
    const cutting = line.run();
    let findMs = 0;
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
        const found = batch.filter((id) => isFood.has(id)).map((id): Food => ({ id, taken: taken.get(id)! }));
        mine.checked.push(...batch.filter((id) => !isFood.has(id) && !skip.has(id)).map((id) => keyOf(id, taken.get(id)!)));
        mine.foods.push(...found);
        mine.foods.sort((a, b) => b.taken - a.taken);
        line.add(found);
        findMs = Date.now() - start;
        show({ done: Math.min(i + BATCH, fresh.length) }, false);
        if (Date.now() - keptAt > KEEP_EVERY_MS) keep();
      }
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
    // A few new photos say little about speed, so a big look isn't replaced by a small one.
    if (!progress.problem && fresh.length > 0 && fresh.length >= (mine.timings?.photos ?? 0)) {
      mine.timings = { photos: fresh.length, screenshots: gallery.screenshots, findMs, allMs: Date.now() - start, ...spent };
    }
  } catch (e) {
    console.warn('Could not look for food', e);
    if (!gone()) progress = { ...progress, problem: 'finding' };
  } finally {
    looking = false;
    FoodFinder.keepAwake(false);
    if (!gone()) {
      keep();
      show({ step: 'resting' });
    }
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
    const file = new File(folder(), name);
    if (file.exists) file.delete();
  } catch (e) {
    console.warn('Could not delete a cut-out', e);
  }
}

/** Food waiting to be cut out, while more is still being found. */
class CutLine {
  waiting = true;
  done = 0;
  total = 0;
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
      const ready = await modelReady();
      this.waiting = false;
      if (this.gone()) return;
      if (!ready) {
        progress = { ...progress, problem: 'cutting' };
        return;
      }
      if (this.closed) show({ step: 'cutting' });
      await Promise.all(Array.from({ length: CUTS_AT_ONCE }, () => this.worker()));
      if (this.spent.cuts === 0 && this.total > 0) progress = { ...progress, problem: 'cutting' };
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
    const file = `${food.id}-${food.taken}.webp`;
    try {
      const dir = folder();
      if (!dir.exists) dir.create({ intermediates: true });
      const size = await cutOutTo(photoUri(food), new File(dir, file).uri);
      if (this.gone()) {
        deleteFile(file);
        return;
      }
      food.cut = size && { file, ...size };
      this.spent.cutMs += Date.now() - start;
      this.spent.cuts += 1;
    } catch (e) {
      // It's tried again next time.
      console.warn('Could not cut out a gallery photo', e);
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
  progress = EMPTY;
  try {
    if (folder().exists) folder().delete();
  } catch (e) {
    console.warn('Could not delete the food wall', e);
  }
  show();
}
