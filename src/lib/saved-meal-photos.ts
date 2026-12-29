import { Directory, File, Paths } from 'expo-file-system';

import type { PickedPhoto } from './photos';

/**
 * Photos that 0.1.22 to 0.1.25 kept on this phone for saved meals. None are added any more: a meal's
 * photo now comes from the last time it was logged. Everything about one is in the file's name:
 * "<saved meal>_<width>x<height>_<when>.jpg". One that can't be read is only missing.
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

export function deleteSavedMealPhoto(savedId: string) {
  try {
    filesOf(savedId).forEach((f) => f.delete());
  } catch (e) {
    console.warn('Could not delete a saved meal’s photo', e);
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
