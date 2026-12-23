// A product's photos: storage paths in order, the cover first.
import { newKey } from "./recipe";

export const MAX_PHOTOS = 6;

/** The saved photos are not the ones a change started from. Trying the same change again cannot work. */
export class PhotosChangedError extends Error {
  constructor() {
    super("These photos were changed somewhere else. Look again and repeat your change.");
  }
}

export const samePhotos = (a: string[], b: string[]): boolean => a.length === b.length && a.every((p, i) => p === b[i]);

/**
 * The list to save, given her list, the one it started from, and the one saved
 * by now. A photo added on another device is kept; when both changed it, or it
 * is not known what hers started from, nothing is overwritten.
 */
export function photosToSave(mine: string[], basedOn: string[] | undefined, saved: string[]): string[] {
  // Not changed by her, or already saved and only the answer was lost.
  if ((basedOn && samePhotos(mine, basedOn)) || samePhotos(mine, saved)) return saved;
  if (!basedOn || !samePhotos(basedOn, saved)) throw new PhotosChangedError();
  return mine;
}

export const makeCover = (photos: string[], i: number): string[] => [photos[i], ...removePhoto(photos, i)];

export const replacePhoto = (photos: string[], i: number, path: string): string[] => photos.map((p, j) => (j === i ? path : p));

export const removePhoto = (photos: string[], i: number): string[] => photos.filter((_, j) => j !== i);

/** Where a new photo is stored. The database only takes files in the person's own folder. */
export const newPhotoPath = (userId: string, productId: string): string => `${userId}/${productId}/${Date.now()}-${newKey().slice(0, 8)}.jpg`;

/** The files that can go: photos it had before or that were added since, and that it does not have now. */
export const unusedPhotos = (before: string[], added: string[], now: string[]): string[] => [...before, ...added].filter((p) => !now.includes(p));
