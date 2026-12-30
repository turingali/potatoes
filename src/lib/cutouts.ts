import { requireOptionalNativeModule } from 'expo';
import { Image } from 'expo-image';
import { Directory, File, Paths } from 'expo-file-system';
import { useSyncExternalStore } from 'react';

import type { Photo } from '@/api/generated/model';

/** Missing on iPhone, on the web, and in installs from before cut-outs. Photos stay whole there. */
const PhotoCutout = requireOptionalNativeModule<{
  /** Longest side of a cut-out. Not in 0.1.36 and 0.1.37, which made them 384. */
  longest?: number;
  prepare(): Promise<boolean>;
  cutOut(from: string, to: string): Promise<{ width: number; height: number } | null>;
  /** Not in installs before 0.1.49. */
  cutPieces?(from: string, to: string[]): Promise<{ width: number; height: number }[]>;
}>('PhotoCutout');

/** The food cut out of a photo, with nothing around it. */
export type Cutout = { uri: string; width: number; height: number };

/** Raise the first number to cut every photo again, after changing how it's done. */
const folder = () => new Directory(Paths.cache, `cutouts-1${PhotoCutout?.longest ? `-${PhotoCutout.longest}` : ''}`);

/** "<photo>_<width>x<height>.webp", or "<photo>_none" for a photo with nothing good to cut out. */
const NAME = /^(.+)_(?:(\d+)x(\d+)\.webp|none)$/;

/** Google Play services fetches the model the first time, which can take a few minutes. */
const MODEL_CHECK_MS = 5_000;
const MODEL_CHECKS = 60;
/** After this many goes, a photo stays whole until the app is opened again. */
const MOST_TRIES = 3;

let known: Map<string, Cutout | null> | undefined;
const listeners = new Set<() => void>();
const waiting = new Map<string, Photo>();
const tries = new Map<string, number>();
let working = false;
/** What the phone is doing about cut-outs, for when they don't show up. */
let step = 'Nothing asked for yet';
let problem: string | null = null;
/** Raised each time a run of cutting ends with something new. */
let runs = 0;
/** Raised on signing out, so a cut-out being made for the last person isn't kept. */
let person = 0;

function cutouts(): Map<string, Cutout | null> {
  if (known) return known;
  known = new Map();
  if (!PhotoCutout) return known;
  try {
    const dir = folder();
    for (const file of dir.exists ? dir.list() : []) {
      const [, id, width, height] = NAME.exec(file.name) ?? [];
      if (id) known.set(id, width ? { uri: file.uri, width: Number(width), height: Number(height) } : null);
    }
  } catch (e) {
    console.warn('Could not read cut-outs', e);
  }
  return known;
}

function listen(listener: () => void) {
  listeners.add(listener);
  return () => {
    listeners.delete(listener);
  };
}

/** The photo's cut-out, if it's still on this phone. Android may clear it to make room. */
export function cutoutOf(photo: Photo): Cutout | null {
  const cutout = cutouts().get(photo.id) ?? null;
  if (!cutout || new File(cutout.uri).exists) return cutout;
  forgetCutout(photo);
  return null;
}

/** For a cut-out that can't be shown: the whole photo comes back, and it's cut again later. */
export function forgetCutout(photo: Photo) {
  if (cutouts().delete(photo.id)) listeners.forEach((l) => l());
}

/** The photo's cut-out, once there is one. */
export function useCutout(photo: Photo | undefined): Cutout | null {
  return useSyncExternalStore(listen, () => (photo && cutouts().get(photo.id)) ?? null, () => null);
}

/** Changes once new cut-outs are all made, for a drawing too slow to redo after each one. */
export function useCutoutRuns(): number {
  return useSyncExternalStore(listen, () => runs, () => 0);
}

/** Cuts the photo out in the background, one at a time. Call it once the photo is on the screen, so it's downloaded once. */
export function cutOutLater(photo: Photo) {
  if (!PhotoCutout || cutouts().has(photo.id) || waiting.has(photo.id) || (tries.get(photo.id) ?? 0) >= MOST_TRIES) return;
  waiting.set(photo.id, photo);
  if (!working) void work();
}

async function work() {
  working = true;
  let made = false;
  try {
    step = 'Getting ready';
    if (!(await modelReady())) {
      step = 'Stopped: Google Play hasn’t downloaded the cutting tool yet';
      return;
    }
    step = 'Cutting';
    for (const photo of waiting.values()) {
      tries.set(photo.id, (tries.get(photo.id) ?? 0) + 1);
      try {
        if (await make(photo)) made = true;
        problem = null;
      } catch (e) {
        // It's tried again the next time the photo is shown.
        problem = String(e);
        console.warn('Could not cut out a photo', e);
      }
      waiting.delete(photo.id);
    }
  } catch (e) {
    step = 'Stopped: the cutting tool couldn’t start';
    problem = String(e);
    console.warn('Could not get ready to cut out photos', e);
  } finally {
    waiting.clear();
    working = false;
    if (step === 'Cutting') step = 'Done';
    if (made) {
      runs += 1;
      listeners.forEach((l) => l());
    }
  }
}

/** Waits for the cutting tool, up to five minutes. False if this phone can't have it, not yet, or `stop` says to give up. */
export async function modelReady(stop = () => false): Promise<boolean> {
  if (!PhotoCutout) return false;
  for (let i = 0; i < MODEL_CHECKS && !stop(); i++) {
    if (await PhotoCutout.prepare()) return true;
    step = 'Waiting for Google Play to download the cutting tool';
    await new Promise((done) => setTimeout(done, MODEL_CHECK_MS));
  }
  return false;
}

/** Cuts a photo in the gallery (content://) out into a file. Null when there's nothing good to cut out. */
export async function cutOutTo(from: string, to: string): Promise<{ width: number; height: number } | null> {
  return PhotoCutout ? PhotoCutout.cutOut(from, to) : null;
}

/** Whether this install can cut a photo out in separate parts. */
export const canCutPieces = !!PhotoCutout?.cutPieces;

/** Cuts a photo out in its separate parts, biggest first, into as many files as it needs. None when it's all one part. */
export async function cutPiecesTo(from: string, to: string[]): Promise<{ width: number; height: number }[]> {
  return (await PhotoCutout?.cutPieces?.(from, to)) ?? [];
}

/** Whether there's a new cut-out to show. */
async function make(photo: Photo): Promise<boolean> {
  const madeFor = person;
  const dir = folder();
  if (!dir.exists) dir.create({ intermediates: true });

  const shown = await Image.getCachePathAsync(photo.id).catch(() => null);
  const downloaded = shown ? null : await File.downloadFileAsync(photo.url, new File(dir, `${photo.id}-full.jpg`), { idempotent: true });
  // A file that's moved points at its new place, so the leftover is looked up again below.
  const drawn = () => new File(dir, `${photo.id}-new.webp`);
  try {
    const size = await PhotoCutout!.cutOut(shown ?? downloaded!.uri, drawn().uri);
    if (madeFor !== person) return false;
    if (!size) {
      new File(dir, `${photo.id}_none`).create({ overwrite: true });
      cutouts().set(photo.id, null);
      return false;
    }
    const kept = new File(dir, `${photo.id}_${size.width}x${size.height}.webp`);
    drawn().moveSync(kept, { overwrite: true });
    cutouts().set(photo.id, { uri: kept.uri, ...size });
    listeners.forEach((l) => l());
    return true;
  } finally {
    if (downloaded?.exists) downloaded.delete();
    if (drawn().exists) drawn().delete();
  }
}

/** In words, how cutting is going on this phone. */
export function cutoutReport(): string {
  if (!PhotoCutout) return 'This install can’t cut out photos.';
  const all = [...cutouts().values()];
  const cut = all.filter(Boolean).length;
  return [`${step}.`, `Cut out: ${cut}. Left whole: ${all.length - cut}. Waiting: ${waiting.size}.`, problem && `Last problem: ${problem}`]
    .filter(Boolean)
    .join('\n\n');
}

/** On signing out, so the next person doesn't find them here. */
export function deleteCutouts() {
  person += 1;
  waiting.clear();
  tries.clear();
  known = undefined;
  try {
    // Older installs kept them under other names.
    for (const dir of Paths.cache.list()) if (dir instanceof Directory && dir.name.startsWith('cutouts-')) dir.delete();
  } catch (e) {
    console.warn('Could not delete cut-outs', e);
  }
}
