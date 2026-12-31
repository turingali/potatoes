import { requireOptionalNativeModule } from 'expo';
import { useSyncExternalStore } from 'react';

import { ApiError } from '@/api/client';
import { checkFood } from '@/api/generated/endpoints';

import { canCutPieces, cutOutTo, cutPiecesTo, modelReady } from './cutouts';
import { isSame, repeats, sittings, type Print } from './same-food';
import { canLook, isOpen, nextLook, type Look } from './monthly-look';
import { arrange, onTop, tossed, type Place, type WallShape } from './wall-layout';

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
  check(ids: number[]): Promise<{ food: number[]; unsure?: number[]; unreadable: number[]; openMs: number; lookMs: number }>;
  photoCopy?(id: number): Promise<string | null>;
  keepAwake(on: boolean): void;
  /** Each place is [x, y, longest side, degrees], from the top left, in pixels. Not in 0.1.39. */
  draw?(cuts: string[], places: number[][], width: number, height: number): Promise<string>;
}>('FoodFinder');

/** Whether this install can look through the gallery. */
export const canFindFood = FoodFinder !== null;
export const canAddSticker = !!FoodFinder?.print;

/** Whether the server checks what this install cuts out. */
const asksServer = !!FoodFinder?.smallCopy;

type Cut = { file: string; width: number; height: number };

export type Candidate = { id: number; taken: number };
export type Preview = Candidate & { jpeg: string };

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
  /** Which questions that answered. */
  questions?: number;
  /** The photo isn't in the gallery, or the app may not see it now. */
  missing?: boolean;
  /** Someone is in the cut-out with the food, so only the food's own part may go on the wall. */
  withPerson?: boolean;
  /** The cut-out is now just that part. */
  piece?: boolean;
  /** What the cut-out looks like. */
  print?: Print;
  /** The same for every photo of one food, missing until it's compared with what was photographed around it. */
  same?: string;
  /** Where the person put it on the pile. */
  place?: Place;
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
  manual?: Food[];
  draft?: string;
  /** The person knows cut-outs are sent to be checked, and said go ahead. */
  agreed?: boolean;
  foodModel?: number;
  /** This month's look, or the last one. */
  look?: Look;
  gallery?: GalleryCounts;
  /** Photos that aren't food, by id and time. */
  checked: string[];
  unsure?: Candidate[];
  foods: Food[];
  /** How many the gallery had. */
  photos?: number;
  timings?: Timings;
};

/** A food on the wall. */
export type WallFood = { id: number; taken: number; uri: string; width: number; height: number; place?: Place; manual?: boolean };

type Progress = Pick<Wall, 'step' | 'done' | 'total' | 'problem'>;

/** `others` are images that aren't from the camera. Installs before 0.1.46 leave out only screenshots. */
type GalleryCounts = { screenshots: number; others?: number; unchecked: number };

export type Wall = {
  unsure: Candidate[];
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
  problem: 'finding' | 'cutting' | 'asking' | 'limit' | 'review' | 'reviewLimit' | null;
  timings?: Timings;
  /** When it can look for food again, if this month's look is over. */
  nextLook?: number;
  /** Whether photos the person picks now are still looked at. */
  canAddPhotos: boolean;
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
/** Raised when the server says something new about each cut-out, so they're all asked about again. Until then the old answer counts. 2: people. */
const QUESTIONS = 2;
/** The parts of a photo that may be the food. Most have a person, the food and something else. */
const MOST_PIECES = 4;

const RESTING: Progress = { step: 'resting', done: 0, total: 0, problem: null };
const EMPTY: Wall = { ...RESTING, foods: [], unsure: [], mustAgree: asksServer, notFood: 0, again: 0, unasked: 0, left: 0, photos: 0, canAddPhotos: true };
const keyOf = (id: number, taken: number) => `${id}:${taken}`;

let kept: Kept | undefined;
let wall: Wall | undefined;
let progress = RESTING;
const listeners = new Set<() => void>();
/** Who the look going on is for. */
let looking: number | null = null;
/** Photos were picked during a look, so another one comes after it. */
let pickedMore = false;
let pendingReview: Preview[] = [];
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
    if (kept.draft) {
      deleteFile(kept.draft);
      delete kept.draft;
    }
    kept.manual = kept.manual?.filter(f => {
      if (f.notFood && f.cut) deleteFile(f.cut.file);
      return !f.notFood;
    });
  } catch (e) {
    console.warn('Could not read the food wall', e);
  }
  return kept;
}

function keep() {
  keptAt = Date.now();
  try {
    FoodFinder!.keepWall(JSON.stringify(readKept()));
    return true;
  } catch (e) {
    console.warn('Could not keep the food wall', e);
    return false;
  }
}

/** The same object for a food every time, so only the ones that change are drawn again. */
const shown = new WeakMap<Cut, WallFood>();

const looksLikeFood = ({ isFood }: Food) => !asksServer || !!isFood;

function onWall(food: Food): WallFood[] {
  const { id, taken, cut, notFood, missing } = food;
  if (!cut || notFood || missing || !looksLikeFood(food)) return [];
  let onIt = shown.get(cut);
  if (!onIt) {
    onIt = { id, taken, uri: pathOf(cut.file), width: cut.width, height: cut.height, place: food.place, manual: id < 0 };
    shown.set(cut, onIt);
  }
  return [onIt];
}

const needsRescan = (mine: Kept) => !!FoodFinder?.foodModel && mine.foodModel !== FoodFinder.foodModel;

function draw(): Wall {
  const mine = readKept();
  const mustAgree = asksServer && !mine.agreed;
  if (mustAgree || needsRescan(mine)) return { ...EMPTY, ...progress, mustAgree };
  const { photos = 0, timings } = mine;
  const foods = [...(mine.manual ?? []).filter(f => !f.notFood), ...mine.foods];
  const cuts = foods.filter((f) => f.cut && !f.notFood);
  // One marked Not food counts too, or its twin would take its place.
  const again = repeats(foods.filter((f) => f.cut && !f.missing && looksLikeFood(f)));
  return {
    ...progress,
    mustAgree,
    unsure: mine.unsure ?? [],
    gallery: mine.gallery,
    photos,
    foods: foods.filter((f) => !again.has(f)).flatMap(onWall),
    again: cuts.filter((f) => again.has(f)).length,
    notFood: cuts.filter((f) => f.isFood === false).length,
    unasked: asksServer ? notAsked(mine).length : 0,
    left: foods.filter((f) => f.cut === null && !f.notFood).length,
    timings,
    canAddPhotos: canLook(mine.look, Date.now(), true),
    nextLook: asksServer && !canLook(mine.look, Date.now()) ? nextLook(Date.now()) : undefined,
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
  const { spots, size } = arrange(foods, shape, width, height);
  const drawn = foods.map((food, i) => ({ food, spot: spots[i] }));
  if (shape === 'pile') drawn.sort((a, b) => onTop(a.food, b.food));
  const places = drawn.map(({ food, spot }) => {
    const { bigger, turn } = tossed(food.id);
    return [(spot.x + width / 2) * scale, (spot.y + height / 2) * scale, size * bigger * scale, turn];
  });
  return FoodFinder.draw(drawn.map(({ food }) => food.uri), places, width * scale, height * scale);
}

/** Takes a food off the wall for good, or puts it back. */
export function setNotFood(food: WallFood, notFood: boolean) {
  const found = findFood(food);
  if (!found) return;
  found.notFood = notFood;
  keep();
  show();
}

function findFood(food: WallFood) {
  const mine = readKept();
  return (food.manual ? mine.manual : mine.foods)?.find(f => f.id === food.id && f.taken === food.taken);
}

export function finishRemoval(food: WallFood) {
  if (!food.manual) return;
  const found = findFood(food);
  if (!found?.notFood) return;
  const mine = readKept();
  mine.manual = mine.manual?.filter(f => f !== found);
  if (found.cut) deleteFile(found.cut.file);
  keep();
}

export async function makeSticker(uri: string, cancelled: () => boolean) {
  const owner = person;
  const stopped = () => cancelled() || owner !== person;
  const taken = Date.now();
  const file = `manual-${taken}-${owner}.webp`;
  if (!await modelReady(stopped) || stopped()) throw new Error('The cutting tool isn’t ready yet. Try again in a moment.');
  const mine = readKept();
  mine.draft = file;
  if (!keep()) throw new Error('Unable to save sticker');
  const discard = () => {
    deleteFile(file);
    if (mine.draft === file) {
      delete mine.draft;
      if (owner === person) keep();
    }
  };
  try {
    const size = await cutOutTo(uri, pathOf(file));
    if (!size) throw new Error('Try cropping closer to the food.');
    const print = await printOf(file);
    if (!print || stopped()) throw new Error('Couldn’t check this sticker for duplicates.');
    const food: Food = { id: -taken, taken, cut: { file, ...size }, print, isFood: true };
    let saved = false;
    return {
      uri: pathOf(file),
      discard: () => { if (!saved) discard(); },
      add: () => {
        if (stopped() || saved || mine !== readKept()) return 'failed';
        const visible = new Set(draw().foods.map(f => f.id));
        if ([...mine.foods, ...(mine.manual ?? [])].some(f => visible.has(f.id) && isSame(f, food))) return 'duplicate';
        (mine.manual ??= []).unshift(food);
        delete mine.draft;
        if (!keep()) {
          mine.manual.shift();
          mine.draft = file;
          return 'failed';
        }
        saved = true;
        show();
        return 'added';
      },
    };
  } catch (e) {
    discard();
    throw e;
  }
}

/** Leaves a food where the person dropped it on the pile. */
export function moveFood(food: WallFood, x: number, y: number) {
  const found = findFood(food);
  if (found) place([found], { x, y, movedAt: Date.now() });
}

/** Puts every food that was moved back on the pile. */
export function tidyPile() {
  const mine = readKept();
  place([...mine.foods, ...(mine.manual ?? [])].filter((f) => f.place), undefined);
}

function place(foods: Food[], to: Place | undefined) {
  if (foods.length === 0) return;
  for (const food of foods) {
    food.place = to;
    if (food.cut) shown.delete(food.cut);
  }
  keep();
  // Only their places changed, and working out the whole wall again is slow when it's big.
  const moved = new Map(foods.flatMap(onWall).map((f) => [f.id, f]));
  wall &&= { ...wall, foods: wall.foods.map((f) => moved.get(f.id) ?? f) };
  listeners.forEach((l) => l());
}

/** The person said yes to sending cut-outs to be checked. */
export function agreeToChecks() {
  readKept().agreed = true;
  keep();
  show();
}

/**
 * Looks through photos it hasn't checked yet, newest first, and cuts the food out as it's found.
 * It carries on if the page is closed, and picks up where it stopped if the app is. Someone gets one
 * look a month. `more` adds photos they just picked to it.
 */
export async function lookForFood(more = false, selected: Preview[] = []) {
  if (looking === person && more) {
    pickedMore = true;
    if (selected.length) {
      const queue = [...pendingReview, ...selected];
      pendingReview = [...new Map(queue.map(p => [keyOf(p.id, p.taken), p])).values()];
    }
  }
  if (!FoodFinder || looking === person || (asksServer && !readKept().agreed)) return;
  const madeFor = person;
  looking = madeFor;
  const gone = () => madeFor !== person;
  const start = Date.now();
  const spent = { openMs: 0, lookMs: 0, cutMs: 0, cuts: 0 };
  try {
    FoodFinder.keepAwake(true);
    // A wall that's already there stays as it is unless there's something new for it.
    if (selected.length || draw().foods.length === 0) show({ step: 'finding', done: 0, total: 0, problem: null });
    const gallery = await FoodFinder.photos();
    if (gone()) return;
    let mine = readKept();
    const again = needsRescan(mine) || mine.foods.some((f) => !f.notFood && f.isFood !== undefined && f.questions !== QUESTIONS);
    if (needsRescan(mine)) {
      const removed = mine.foods.filter((food) => food.notFood);
      for (const food of mine.foods) {
        if (!food.notFood && food.cut) deleteFile(food.cut.file);
      }
      mine = { agreed: mine.agreed, foodModel: FoodFinder.foodModel, look: mine.look, checked: [], foods: removed, manual: mine.manual };
      kept = mine;
    }
    const there = new Set(gallery.ids.map((id, i) => keyOf(id, gallery.taken[i])));
    for (const food of mine.foods) food.missing = !there.has(keyOf(food.id, food.taken));
    const upgrade = !!FoodFinder.photoCopy && !mine.unsure;
    if (mine.unsure) mine.unsure = mine.unsure.filter(f => there.has(keyOf(f.id, f.taken)));
    // A new version of the app looks at everything again, whatever the month. Otherwise missing photos
    // are only hidden, because one that comes back couldn't be checked.
    if (asksServer && !again && !canLook(mine.look, Date.now(), more || upgrade)) return;
    if (upgrade) {
      mine.checked = [];
      mine.unsure = [];
    }
    dropMissing(mine, there);
    progress = { ...progress, problem: null };
    if (selected.length && mine.unsure) {
      const eligible = new Set(mine.unsure.map(f => keyOf(f.id, f.taken)));
      const approved = selected.filter(f => eligible.has(keyOf(f.id, f.taken)));
      if (!approved.length) return;
      await checkMissed(approved, gone);
      if (gone() || mine.look?.refused || (progress.problem && !mine.foods.some(f => f.cut === undefined && !f.notFood))) return;
    }
    if (mine.look) mine.look.done = false;
    const known = new Set([...mine.checked, ...mine.foods.map((f) => keyOf(f.id, f.taken))]);
    for (const f of mine.unsure ?? []) known.add(keyOf(f.id, f.taken));
    const taken = new Map(gallery.ids.map((id, i) => [id, gallery.taken[i]]));
    const fresh = gallery.ids.filter((id) => !known.has(keyOf(id, taken.get(id)!)));
    const uncut = mine.foods.filter((f) => f.cut === undefined && !f.notFood);
    await printAll(mine, gone);
    if (gone()) return;
    mine.photos = gallery.ids.length;
    mine.gallery = { screenshots: gallery.screenshots, others: gallery.others, unchecked: fresh.length };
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
        const { food, unsure, unreadable, openMs, lookMs } = await FoodFinder.check(batch);
        if (gone()) return;
        if (unsure) mine.unsure?.push(...unsure.map(id => ({ id, taken: taken.get(id)! })));
        spent.openMs += openMs;
        spent.lookMs += lookMs;
        const isFood = new Set(food);
        // One that can't be opened now is tried again next time.
        const skip = new Set([...unreadable, ...(unsure ?? [])]);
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
      if (pickedMore) {
        pickedMore = false;
        const next = pendingReview;
        pendingReview = [];
        void lookForFood(true, next);
      }
    }
  }
}

const notAsked = (mine: Kept) => mine.foods.filter((f) => f.cut && !f.notFood && (f.isFood === undefined || f.questions !== QUESTIONS));

export async function previewCandidate(photo: Candidate): Promise<Preview | null> {
  const jpeg = await FoodFinder?.photoCopy?.(photo.id).catch(() => null);
  return jpeg ? { ...photo, jpeg } : null;
}

async function checkMissed(photos: Preview[], gone: () => boolean) {
  const mine = readKept();
  let done = 0;
  show({ step: 'asking', done, total: photos.length, problem: null });
  for (const batch of inBatches(photos)) {
    if (gone()) return;
    try {
      const said = await askLuna(batch.map(p => p.jpeg), true, gone);
      if (!said) return;
      const reviewed = new Set(batch.map(f => keyOf(f.id, f.taken)));
      mine.unsure = mine.unsure?.filter(f => !reviewed.has(keyOf(f.id, f.taken)));
      batch.forEach(({ id, taken }, i) => {
        if (said.food[i] || said.withPerson[i]) mine.foods.push({ id, taken });
        else mine.checked.push(keyOf(id, taken));
      });
      mine.foods.sort((a, b) => b.taken - a.taken);
      done += batch.length;
      keep();
      show({ done });
    } catch (e) {
      if (gone()) return;
      const status = e instanceof ApiError ? e.status : 0;
      if (status === 403) mine.look = { started: Date.now(), done: true, refused: true };
      else progress = { ...progress, problem: status === 429 ? 'reviewLimit' : 'review' };
      return;
    }
  }
}

function answer(food: Food, isFood: boolean) {
  food.isFood = isFood;
  food.questions = QUESTIONS;
}

/** Has the server check the cut-outs it hasn't. Ones without an answer are tried again on the next look. */
async function askServer(gone: () => boolean) {
  if (!asksServer) return;
  const fresh = notAsked(readKept()).filter((f) => !f.withPerson);
  if (fresh.length > 0) {
    show({ step: 'asking', done: 0, total: fresh.length });
    await ask(fresh, gone, (done) => show({ done }));
  }
  // The server says this month's look is over.
  const over = () => gone() || !!readKept().look?.done;
  if (!over()) await takePeopleOut(gone);
  if (over()) return;
  const compared = await findSame(gone);
  const { look } = readKept();
  if (!gone() && look && compared && !progress.problem && notAsked(readKept()).every((f) => f.withPerson && !canCutPieces)) look.done = true;
}

/** The small copies the server gets, and its answer about each. Foods whose cut-out can't be read are left out. */
async function check(foods: Food[], gone: () => boolean) {
  const copies = await Promise.all(foods.map(smallCopy));
  const sent = foods.filter((_, i) => copies[i] !== null);
  if (gone() || sent.length === 0) return null;
  const said = await askLuna(copies.filter(c => c !== null), false, gone);
  return said && { sent, ...said };
}

async function askLuna(cutouts: string[], wholePhoto: boolean, gone: () => boolean) {
  const stop = new AbortController();
  const timer = setTimeout(() => stop.abort(), ASK_TIMEOUT_MS);
  try {
    const said = await checkFood({ cutouts, ...(wholePhoto && { wholePhoto }) }, { signal: stop.signal });
    if (gone()) return null;
    const mine = readKept();
    if (!mine.look || mine.look.refused || !isOpen(mine.look, Date.now())) mine.look = { started: Date.now() };
    if (wholePhoto) mine.look.done = false;
    return said;
  } finally {
    clearTimeout(timer);
  }
}

function inBatches<T>(all: T[]): T[][] {
  return Array.from({ length: Math.ceil(all.length / ASK_BATCH) }, (_, i) => all.slice(i * ASK_BATCH, (i + 1) * ASK_BATCH));
}

/** Asks whether each cut-out is food, and whether someone is in it. */
async function ask(foods: Food[], gone: () => boolean, tell?: (done: number) => void) {
  const batches = inBatches(foods);
  let done = 0;
  let failedInARow = 0;
  let problem: Progress['problem'] = null;
  let stopped = false;
  const worker = async () => {
    for (let batch = batches.shift(); batch && !stopped && !gone(); batch = batches.shift()) {
      try {
        const checked = await check(batch, gone);
        if (gone()) return;
        if (!checked) continue;
        checked.sent.forEach((f, i) => {
          if (checked.withPerson[i]) {
            f.withPerson = true;
            f.isFood = undefined;
          } else answer(f, checked.food[i]);
        });
        done += checked.sent.length;
        failedInARow = 0;
        keep();
        tell?.(done);
      } catch (e) {
        if (gone()) return;
        console.warn('Could not check some cut-outs', e);
        const status = e instanceof ApiError ? e.status : 0;
        if (status === 403) {
          // Looked already this month, on another phone or before signing out.
          readKept().look = { started: Date.now(), done: true, refused: true };
          return;
        }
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
          if (odd.asks >= MOST_TRIES) answer(odd, false);
        }
      }
    }
  };
  await Promise.all(Array.from({ length: ASKS_AT_ONCE }, worker));
  if (problem && !gone() && notAsked(readKept()).length > 0) progress = { ...progress, problem: progress.problem ?? problem };
}

const pathOf = (file: string) => `${FoodFinder!.folder.replace(/\/$/, '')}/${file}`;

/** Cuts photos with someone in them into parts, and keeps the part that's just food. Without one, the photo is left out. */
async function takePeopleOut(gone: () => boolean) {
  const foods = notAsked(readKept()).filter((f) => f.withPerson);
  if (foods.length === 0 || !canCutPieces) return;
  const parts = new Map<Food, Food[]>();
  const line = [...foods];
  const worker = async () => {
    for (let food = line.shift(); food && !gone(); food = line.shift()) {
      const { id, taken } = food;
      const files = Array.from({ length: MOST_PIECES }, (_, i) => `${id}-${taken}-${person}-part${i}.webp`);
      try {
        const sizes = await cutPiecesTo(photoUri(food), files.map(pathOf));
        parts.set(food, sizes.map((size, i) => ({ id, taken, cut: { file: files[i], ...size } })));
      } catch (e) {
        console.warn('Could not cut a photo into parts', e);
        files.forEach(deleteFile);
        failed(food);
      }
    }
  };
  await Promise.all(Array.from({ length: CUTS_AT_ONCE }, worker));
  if (!gone()) await ask([...parts.values()].flat(), gone);
  for (const [food, pieces] of parts) {
    const size = ({ cut }: Food) => cut!.width * cut!.height;
    const [best] = pieces.filter((p) => p.cut && p.isFood).sort((a, b) => size(b) - size(a));
    if (!gone()) {
      const unanswered = pieces.some((p) => p.isFood === undefined && !p.withPerson);
      if (best) {
        const print = await printOf(best.cut!.file);
        if (!gone()) {
          deleteFile(food.cut!.file);
          Object.assign(food, { cut: best.cut, print, piece: true });
          answer(food, true);
        }
      } else if (unanswered) failed(food);
      else answer(food, false);
    }
    for (const p of pieces) if (p.cut && (gone() || p !== best)) deleteFile(p.cut.file);
  }
  if (gone()) return;
  keep();
  show();
}

/** Tried again on the next look, up to a point. */
function failed(food: Food) {
  if (progress.problem) return;
  food.asks = (food.asks ?? 0) + 1;
  if (food.asks >= MOST_TRIES) answer(food, false);
}

/** Finds photos of one food among those taken around the same time. False if it couldn't, and they all stay until the next look. */
async function findSame(gone: () => boolean) {
  const mine = readKept();
  const ready = mine.foods.filter((f) => f.cut && !f.notFood && f.isFood);
  const again = repeats(ready);
  const groups = sittings(ready.filter((f) => !again.has(f))).filter((s) => s.some((f) => !f.same));
  // A sitting too big for one go starts from what's left of it, until it fits or nothing more is the same.
  const compare = async (sitting: Food[]) => {
    let left = sitting;
    for (let size = 0; left.length > 1 && left.length !== size && !gone(); ) {
      size = left.length;
      const kept: Food[] = [];
      for (const batch of inBatches(left)) {
        const checked = await check(batch, gone);
        if (!checked) return;
        checked.sent.forEach((food, i) => {
          const first = checked.sent[checked.sameAs[i]];
          if (first === food) kept.push(food);
          else join(mine, first, food);
        });
      }
      left = kept;
      if (size <= ASK_BATCH) break;
    }
    for (const food of sitting) food.same ??= keyOf(food.id, food.taken);
    keep();
    show();
  };
  try {
    const worker = async () => {
      for (let sitting = groups.shift(); sitting && !gone(); sitting = groups.shift()) await compare(sitting);
    };
    await Promise.all(Array.from({ length: ASKS_AT_ONCE }, worker));
    return true;
  } catch (e) {
    console.warn('Could not compare foods', e);
    return false;
  }
}

/** Gives two foods, and everything that's the same as either, one name. */
function join(mine: Kept, first: Food, again: Food) {
  const name = (first.same ??= keyOf(first.id, first.taken));
  const old = again.same;
  again.same = name;
  if (old) for (const food of mine.foods) if (food.same === old) food.same = name;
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
      const size = await cutOutTo(photoUri(food), pathOf(file));
      const print = size && !this.gone() ? await printOf(file) : undefined;
      if (this.gone()) {
        deleteFile(file);
        return;
      }
      food.print = print;
      food.isFood = food.withPerson = food.piece = food.same = undefined;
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
  pickedMore = false;
  pendingReview = [];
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
