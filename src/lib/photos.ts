import { File } from 'expo-file-system';
import { ImageManipulator, SaveFormat } from 'expo-image-manipulator';
import * as ImagePicker from 'expo-image-picker';

import { deleteMealPhoto, setMealPhoto } from '@/api/generated/endpoints';
import type { Meal, Photo } from '@/api/generated/model';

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
  const [picked] = await openPicker(source, options);
  return picked ?? null;
}

/** Most photos that can be chosen in one go. */
const MAX_AT_ONCE = 10;

/** Quick food photos: one from the camera or several from the gallery, with no crop step. Empty if they backed out. */
export function pickFoodPhotos(source: 'camera' | 'library'): Promise<PickedPhoto[]> {
  return openPicker(source, {
    mediaTypes: ['images'],
    quality: 1,
    allowsMultipleSelection: source === 'library',
    selectionLimit: MAX_AT_ONCE,
    orderedSelection: true,
  });
}

async function openPicker(source: 'camera' | 'library', options: ImagePicker.ImagePickerOptions): Promise<PickedPhoto[]> {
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
  if (result.canceled) return [];
  // One at a time: full-size photos are large, and several at once can run a phone out of memory.
  const picked: PickedPhoto[] = [];
  for (const asset of result.assets) picked.push(await shrink(asset));
  return picked;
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
export function uploadMealPhoto(mealId: string, photo: PickedPhoto): Promise<Meal> {
  // Expo's fetch only accepts real Blobs in FormData (not React Native's { uri, name, type }),
  // and expo-file-system's File is one. The generated type says string, hence the cast.
  const file = new File(photo.uri);
  return setMealPhoto(mealId, { photo: file as unknown as string });
}

export function removeMealPhoto(mealId: string): Promise<Meal> {
  return deleteMealPhoto(mealId);
}
