import { File } from 'expo-file-system';
import * as ImagePicker from 'expo-image-picker';

import { retryRecipeWithVideo, uploadRecipe } from '@/api/generated/endpoints';
import type { Recipe, RecipeFailure } from '@/api/generated/model';

export { findReelUrl } from './reel-url';

/** Server limits for an uploaded video; checked here first so nobody waits on a doomed upload. */
const MAX_VIDEO_BYTES = 100 * 1024 * 1024;
const MAX_VIDEO_MS = 5 * 60 * 1000;

/** Why an import failed, in words, and whether uploading the video could help. */
export const FAILURE_COPY: Record<RecipeFailure & string, { title: string; body: string; upload: boolean }> = {
  fetch_failed: {
    title: 'Couldn’t get the video',
    body: 'Instagram didn’t let us download this reel. It may be private or removed. Save it to your phone and upload it here instead.',
    upload: true,
  },
  too_long: {
    title: 'That video is too long',
    body: 'Recipes can come from videos up to 5 minutes long. Trim it and upload it instead.',
    upload: true,
  },
  no_speech: {
    title: 'Nothing to read in this video',
    body: 'There was no speech, caption or clear picture to take a recipe from.',
    upload: true,
  },
  not_recipe: {
    title: 'This doesn’t look like a recipe',
    body: 'We couldn’t find ingredients in it. If it is a recipe, try again or upload the video.',
    upload: true,
  },
  error: {
    title: 'Something went wrong',
    body: 'We couldn’t finish this import. Try again in a minute.',
    upload: false,
  },
};

export type PickedVideo = { uri: string };

/** Lets the person choose a video from their phone. Resolves null if they backed out. */
export async function pickVideo(): Promise<PickedVideo | null> {
  // Android's photo picker and iOS's picker need no permission for picking.
  const result = await ImagePicker.launchImageLibraryAsync({ mediaTypes: ['videos'], quality: 1 });
  const asset = result.canceled ? undefined : result.assets[0];
  if (!asset) return null;
  if (asset.fileSize && asset.fileSize > MAX_VIDEO_BYTES) {
    throw new Error('That video is over 100 MB. Pick a shorter one, or trim it first.');
  }
  if (asset.duration && asset.duration > MAX_VIDEO_MS) {
    throw new Error('That video is over 5 minutes. Trim it to the recipe part and try again.');
  }
  return { uri: asset.uri };
}

// Expo's fetch only accepts real Blobs in FormData, and expo-file-system's File is one.
// The generated type says string, hence the cast (same as meal photos).
const asFormFile = (video: PickedVideo) => new File(video.uri) as unknown as string;

/** Starts an import from an uploaded video. */
export function importFromVideo(video: PickedVideo): Promise<Recipe> {
  return uploadRecipe({ video: asFormFile(video) });
}

/** Retries a failed import with a video the person uploaded. */
export function retryWithVideo(recipeId: string, video: PickedVideo): Promise<Recipe> {
  return retryRecipeWithVideo(recipeId, { video: asFormFile(video) });
}

/** "1 serving", "2 servings", "1.5 servings". */
export function formatServings(n: number): string {
  return `${Number.isInteger(n) ? n : n.toFixed(1)} ${n === 1 ? 'serving' : 'servings'}`;
}
