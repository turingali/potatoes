import { describeError } from '@/api/client';
import { File } from 'expo-file-system';
import * as ImagePicker from 'expo-image-picker';

import { retryRecipeWithVideo, uploadRecipe } from '@/api/generated/endpoints';
import type { Recipe, RecipeFailure } from '@/api/generated/model';

import { findReelUrl } from './reel-url';

export { findReelUrl };

/** Server limits for an uploaded video; checked here first so nobody waits on a doomed upload. */
const MAX_VIDEO_BYTES = 100 * 1024 * 1024;
const MAX_VIDEO_MS = 5 * 60 * 1000;

/**
 * Why an import failed, said gently, and whether uploading the video could help. Nothing here
 * blames the person; each one ends with a way forward.
 */
export const FAILURE_COPY: Record<RecipeFailure & string, { title: string; body: string; upload: boolean }> = {
  fetch_failed: {
    title: 'Instagram kept this one to itself',
    body: 'We couldn’t download the reel. It may be private, removed, or Instagram said no for now. Save it to your phone and upload it here, and we’ll cook from that.',
    upload: true,
  },
  too_long: {
    title: 'That’s a long video',
    body: 'We can read videos up to 5 minutes. Trim it to the cooking part and upload that.',
    upload: true,
  },
  no_speech: {
    title: 'The pot came up empty',
    body: 'We didn’t find any talking, caption or clear shots to read a recipe from. A video with someone explaining the steps works best.',
    upload: true,
  },
  not_recipe: {
    title: 'No recipe in this one',
    body: 'We looked, but couldn’t spot ingredients. If it is a recipe, give it another go or upload the video.',
    upload: true,
  },
  error: {
    title: 'The kitchen needs a moment',
    body: 'Something on our side didn’t go to plan. Your reel is safe. Try again in a little while.',
    upload: false,
  },
};

const LOST_FOR_NOW = {
  title: 'The kitchen needs a moment',
  body: 'Something on our side didn’t go to plan. What you wrote is safe. Try again in a little while.',
};

/** The same for recipes people write, where only two things can go wrong. */
export const WRITTEN_FAILURE_COPY: Record<RecipeFailure & string, { title: string; body: string }> = {
  not_recipe: {
    title: 'We couldn’t find a recipe in that',
    body: 'Add what goes in it and how you cook it, then try again. What you wrote is still here.',
  },
  error: LOST_FOR_NOW,
  fetch_failed: LOST_FOR_NOW,
  too_long: LOST_FOR_NOW,
  no_speech: LOST_FOR_NOW,
};

/** Gentle wording for an error from starting an import (before any job exists). */
export function importErrorCopy(error: unknown): { title: string; body: string } {
  const status = (error as { status?: number } | null)?.status;
  if (status === 503) {
    return { title: 'The kitchen is closed right now', body: 'Recipe imports are taking a break. Try again a bit later.' };
  }
  if (status === 401) {
    return { title: 'You’ve been signed out', body: 'Sign in again, then share the reel once more.' };
  }
  if (status === 413) {
    return { title: 'That video is too big', body: 'Pick one under 100 MB, or trim it first.' };
  }
  if (status === 429) {
    return { title: 'That’s enough cooking for now', body: describeError(error) };
  }
  if (status != null && status >= 400 && status < 500) {
    return { title: 'That link didn’t work', body: 'Make sure it’s a link to an Instagram reel or post, then try again.' };
  }
  return { title: 'Couldn’t reach the kitchen', body: 'Check your connection and try again.' };
}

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

/** A web link with nothing else around it. */
export const isOnlyLink = (text: string) => /^(https?:\/\/|www\.)\S+$/i.test(text.trim());

/** The reel in some text, unless the text is a recipe that only mentions one. */
export function sharedReel(text: string): string | null {
  const url = findReelUrl(text);
  return url && text.replace(/https?:\/\/\S+/g, '').trim().length <= 200 ? url : null;
}

/** "1 serving", "2 servings", "1.5 servings". */
export function formatServings(n: number): string {
  return `${Number.isInteger(n) ? n : n.toFixed(1)} ${n === 1 ? 'serving' : 'servings'}`;
}
