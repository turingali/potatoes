import { File, Paths } from 'expo-file-system';
import { ImageManipulator, SaveFormat } from 'expo-image-manipulator';
import * as ImagePicker from 'expo-image-picker';

import { deleteMealPhoto, setMealPhoto, setRecipePhoto } from '@/api/generated/endpoints';
import type { Meal, Photo, Recipe } from '@/api/generated/model';

import { savedMealPhoto } from './saved-meal-photos';
import type { UsualMeal } from './usual-meals';

/** Longest side we upload. The server stores the same size, so bigger only costs data. */
const MAX_EDGE = 1600;

export type PickedPhoto = { uri: string; width: number; height: number };

/** A meal photo while editing: the one already saved, a newly picked one, or none. */
export type PhotoDraft = { kind: 'saved'; photo: Photo } | { kind: 'picked'; picked: PickedPhoto } | null;

/**
 * Lets the person take or choose a photo, crop (and on Android rotate) it in the phone's own
 * editor, then shrinks it to MAX_EDGE as a JPEG. Resolves null if they backed out. The server
 * re-encodes it again and strips all metadata, including location.
 */
export async function pickPhoto(source: 'camera' | 'library'): Promise<PickedPhoto | null> {
  // No `aspect`: the crop is free-form, so a tall plate or a wide table both fit.
  const options: ImagePicker.ImagePickerOptions = { mediaTypes: ['images'], quality: 1, allowsEditing: true };
  let result: ImagePicker.ImagePickerResult;
  if (source === 'camera') {
    const permission = await ImagePicker.requestCameraPermissionsAsync();
    if (!permission.granted) {
      throw new Error('Camera access is off for potatoes. Turn it on in your phone’s settings to take meal photos.');
    }
    result = await ImagePicker.launchCameraAsync(options);
  } else {
    // Android's photo picker and iOS's picker need no permission for picking.
    result = await ImagePicker.launchImageLibraryAsync(options);
  }
  if (result.canceled || !result.assets[0]) return null;
  return shrink(result.assets[0]);
}

async function shrink(asset: ImagePicker.ImagePickerAsset): Promise<PickedPhoto> {
  let width = asset.width;
  let height = asset.height;
  const context = ImageManipulator.manipulate(asset.uri);
  if (!width || !height) {
    // Some Android sources don't report a size; measure it.
    const measured = await ImageManipulator.manipulate(asset.uri).renderAsync();
    width = measured.width;
    height = measured.height;
  }
  if (Math.max(width, height) > MAX_EDGE) {
    context.resize(width >= height ? { width: MAX_EDGE } : { height: MAX_EDGE });
  }
  const image = await context.renderAsync();
  const saved = await image.saveAsync({ format: SaveFormat.JPEG, compress: 0.85 });
  return { uri: saved.uri, width: saved.width, height: saved.height };
}

/** Uploads a picked photo as the meal's photo and returns the updated meal. */
export function uploadMealPhoto(mealId: string, photo: PickedPhoto, signal?: AbortSignal): Promise<Meal> {
  return setMealPhoto(mealId, { photo: asFormFile(photo) }, { signal });
}

/** The same, for a recipe the person wrote. */
export function uploadRecipePhoto(recipeId: string, photo: PickedPhoto): Promise<Recipe> {
  return setRecipePhoto(recipeId, { photo: asFormFile(photo) });
}

// Expo's fetch only accepts real Blobs in FormData (not React Native's { uri, name, type }),
// and expo-file-system's File is one. The generated type says string, hence the cast.
const asFormFile = (photo: PickedPhoto) => new File(photo.uri) as unknown as string;

/** The photo to start with when logging a meal again: from the last time it had one, or kept on this phone. */
export function usualMealPhoto(meal: UsualMeal): PhotoDraft {
  if (meal.photo) return { kind: 'saved', photo: meal.photo };
  const picked = meal.savedId ? savedMealPhoto(meal.savedId) : null;
  return picked && { kind: 'picked', picked };
}

/** Downloads a photo that's already on the server, to upload it again for the meal `mealId`. */
export async function downloadPhoto(photo: Pick<Photo, 'url' | 'width' | 'height'>, mealId: string, signal?: AbortSignal): Promise<PickedPhoto> {
  try {
    const to = new File(Paths.cache, `again-${mealId}.jpg`);
    const file = await File.downloadFileAsync(photo.url, to, { idempotent: true, signal });
    return { uri: file.uri, width: photo.width, height: photo.height };
  } catch {
    throw new Error('Couldn’t copy the photo from last time. Check your internet and try again.');
  }
}

export function removeMealPhoto(mealId: string): Promise<Meal> {
  return deleteMealPhoto(mealId);
}
