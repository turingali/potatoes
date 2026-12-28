import { Directory, File, Paths } from 'expo-file-system';
import { ImageManipulator, SaveFormat } from 'expo-image-manipulator';

import type { Photo } from '@/api/generated/model';

/** Shortest side of a small copy; the widget shows them far smaller than the full photo. */
const THUMB_EDGE = 160;

/** The widget's folder comes as "file:/data/…"; the file tools want three slashes. */
const folderFrom = (uri: string) => new Directory(uri.replace(/^file:\/+/, 'file:///'));

const thumbs = new Directory(Paths.cache, 'calendar-thumbs');

/** Copies being made right now, so asking twice doesn't download twice. */
const making = new Map<string, Promise<string>>();

/** A small copy of the photo on this phone, made the first time it's needed. */
export async function thumbnailOf(photo: Photo): Promise<string> {
  const thumb = new File(thumbs, `${photo.id}.jpg`);
  if (thumb.exists) return thumb.uri;
  const running = making.get(photo.id);
  if (running) return running;
  const made = makeThumbnail(photo, thumb).finally(() => making.delete(photo.id));
  making.set(photo.id, made);
  return made;
}

async function makeThumbnail(photo: Photo, thumb: File): Promise<string> {
  if (!thumbs.exists) thumbs.create({ intermediates: true });

  const full = await File.downloadFileAsync(photo.url, new File(thumbs, `${photo.id}-full.jpg`), { idempotent: true });
  try {
    const context = ImageManipulator.manipulate(full.uri);
    context.resize(photo.width >= photo.height ? { height: THUMB_EDGE } : { width: THUMB_EDGE });
    const image = await context.renderAsync();
    const small = await image.saveAsync({ format: SaveFormat.JPEG, compress: 0.85 });
    await new File(small.uri).move(thumb);
    return thumb.uri;
  } finally {
    full.delete();
  }
}

export function deleteThumbnails() {
  if (thumbs.exists) thumbs.delete();
}

export function deleteFile(uri: string) {
  new File(uri).delete();
}

const PICTURE_PREFIX = 'calendar-';

/** Puts the drawn month where the widget can read it, under a new name so the old one is never reused. */
export function saveCalendarPicture(uri: string, folder: string): string {
  const file = new File(folderFrom(folder), `${PICTURE_PREFIX}${Date.now()}.jpg`);
  new File(uri).moveSync(file);
  return file.uri;
}

/** Drawn months, newest first. */
function calendarPictures(folder: string) {
  return folderFrom(folder)
    .list()
    .filter((f): f is File => f instanceof File && f.name.startsWith(PICTURE_PREFIX))
    .sort((a, b) => b.name.localeCompare(a.name));
}

/** What the widget shows now, if it has been drawn. */
export function latestCalendarPicture(folder: string): string | null {
  return calendarPictures(folder)[0]?.uri ?? null;
}

/** Removes drawn months, keeping the newest `keep` in case the widget is still reading one. */
export function deleteCalendarPictures(folder: string, keep: number) {
  for (const old of calendarPictures(folder).slice(keep)) old.delete();
}
