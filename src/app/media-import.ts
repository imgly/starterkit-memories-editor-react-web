/**
 * Turns picked files into media items. A file stays in the browser: the
 * editor reads it through an object URL.
 */

import type { MediaItem } from '../imgly';
import { exifCaptureDate } from './capture-date';

/** How long a video may take to give its still frame, in milliseconds. */
const POSTER_TIMEOUT_MS = 10000;

/** What the browser reads from a video: its size and a still frame. */
interface VideoInfo {
  /** Undefined when the video gives no frame in time. */
  posterUrl?: string;
  width?: number;
  height?: number;
}

/**
 * Reads a video's size and a still frame from its middle. The result is
 * `null` when the browser cannot read the video at all.
 */
async function readVideo(url: string): Promise<VideoInfo | null> {
  const video = document.createElement('video');
  video.muted = true;
  video.preload = 'auto';
  video.src = url;
  let timer: number | undefined;
  try {
    const isSeeked = await new Promise<boolean | null>((resolve) => {
      // A browser can hold back the data of a video that never plays.
      timer = window.setTimeout(() => resolve(false), POSTER_TIMEOUT_MS);
      video.onloadedmetadata = () => {
        // A recorded WebM reports an infinite duration, which is no seek target.
        const middle = Number.isFinite(video.duration) ? video.duration / 2 : 0;
        video.currentTime = middle;
      };
      video.onseeked = () => resolve(true);
      video.onerror = () => resolve(null);
    });
    if (isSeeked == null) {
      return null;
    }
    if (!isSeeked) {
      return {};
    }
    const { videoWidth: width, videoHeight: height } = video;
    const canvas = document.createElement('canvas');
    canvas.width = width;
    canvas.height = height;
    canvas.getContext('2d')?.drawImage(video, 0, 0);
    const blob = await new Promise<Blob | null>((resolve) =>
      canvas.toBlob(resolve, 'image/jpeg', 0.8)
    );
    const posterUrl = blob == null ? undefined : URL.createObjectURL(blob);
    return { posterUrl, width, height };
  } finally {
    window.clearTimeout(timer);
    video.removeAttribute('src');
    video.load();
  }
}

/** The size of a photo, or `null` when the browser cannot read it. */
async function readPhoto(
  file: File
): Promise<{ width: number; height: number } | null> {
  try {
    const bitmap = await createImageBitmap(file);
    const { width, height } = bitmap;
    bitmap.close();
    return { width, height };
  } catch {
    return null;
  }
}

/** The EXIF data of a JPEG sits within this many bytes from its start. */
const EXIF_READ_BYTES = 128 * 1024;

/**
 * When the file was made: the capture date of a photo, as on mobile. A video
 * and a photo without EXIF data have none, so the file date stands in.
 */
async function creationDate(file: File): Promise<number | undefined> {
  const captured = file.type.startsWith('image/')
    ? exifCaptureDate(await file.slice(0, EXIF_READ_BYTES).arrayBuffer())
    : undefined;
  return captured ?? (file.lastModified || undefined);
}

/** The result of an import: the new items, and the files that were left out. */
export interface MediaImport {
  items: MediaItem[];
  /** The names of the files that the browser cannot read. */
  skipped: string[];
}

/**
 * Imports the photos and videos among `files`. `firstId` is the ID of the
 * first new item. A file that the browser cannot read is skipped, because
 * the editor decodes media with the browser too.
 */
export async function importMedia(
  files: File[],
  firstId: number
): Promise<MediaImport> {
  const isMedia = (file: File) =>
    file.type.startsWith('image/') || file.type.startsWith('video/');
  const media = files.filter(isMedia);
  const imported = await Promise.all(
    media.map(async (file) => {
      const url = URL.createObjectURL(file);
      const isVideo = file.type.startsWith('video/');
      const info = isVideo ? await readVideo(url) : await readPhoto(file);
      if (info == null) {
        URL.revokeObjectURL(url);
        return file.name;
      }
      return {
        url,
        creationDate: await creationDate(file),
        isVideo,
        name: file.name,
        ...info
      };
    })
  );
  const items: MediaItem[] = [];
  // A file of another kind, or one the browser gives no kind for, is named
  // in the notice too. Otherwise it disappears without a word.
  const skipped = files.filter((file) => !isMedia(file)).map((f) => f.name);
  for (const entry of imported) {
    if (typeof entry === 'string') {
      skipped.push(entry);
    } else {
      items.push({ id: firstId + items.length, ...entry });
    }
  }
  return { items, skipped };
}

/**
 * Frees the files behind `items`. Call it only for items that no scene holds:
 * the editor reads a clip's file again on Undo.
 */
export function releaseMedia(items: MediaItem[]): void {
  for (const item of items) {
    URL.revokeObjectURL(item.url);
    if (item.posterUrl != null) {
      URL.revokeObjectURL(item.posterUrl);
    }
  }
}
