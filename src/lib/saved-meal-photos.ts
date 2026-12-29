import { Directory, File, Paths } from 'expo-file-system';

import type { PickedPhoto } from './photos';

/**
 * The photo last added to each saved meal, kept on this phone so it's there the next time the meal
 * is logged. Everything it needs is in the file's name: "<saved meal>_<width>x<height>_<when>.jpg".
 * A photo that can't be kept or read is only missing next time, so failures are logged and ignored.
 */
const folder = () => new Directory(Paths.document, 'saved-meal-photos');

const NAME = /_(\d+)x(\d+)_\d+\.jpg$/;

function filesOf(savedId: string): File[] {
  const dir = folder();
  if (!dir.exists) return [];
  return dir.list().filter((f): f is File => f instanceof File && f.name.startsWith(`${savedId}_`));
}

export function savedMealPhoto(savedId: string): PickedPhoto | null {
  try {
    const file = filesOf(savedId)[0];
    const size = file && NAME.exec(file.name);
    return size ? { uri: file.uri, width: Number(size[1]), height: Number(size[2]) } : null;
  } catch (e) {
    console.warn('Could not read a saved meal’s photo', e);
    return null;
  }
}

/** Keeps a copy of the photo in place of the last one; null keeps none. */
export function keepSavedMealPhoto(savedId: string, photo: PickedPhoto | null) {
  try {
    const old = filesOf(savedId);
    if (photo) {
      // It may already be the kept one, picked up when the meal was opened.
      if (old.some((f) => f.uri === photo.uri)) return;
      const dir = folder();
      if (!dir.exists) dir.create({ intermediates: true });
      new File(photo.uri).copySync(new File(dir, `${savedId}_${photo.width}x${photo.height}_${Date.now()}.jpg`));
    }
    old.forEach((f) => f.delete());
  } catch (e) {
    console.warn('Could not keep a saved meal’s photo', e);
  }
}

/** On signing out, so the next person doesn't find them here. */
export function deleteSavedMealPhotos() {
  try {
    const dir = folder();
    if (dir.exists) dir.delete();
  } catch (e) {
    console.warn('Could not delete saved meals’ photos', e);
  }
}
