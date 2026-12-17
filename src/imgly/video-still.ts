/**
 * A still frame of a video, for a card or a preview.
 */

import type { CreativeEngine } from '@cesdk/cesdk-js';

/** Pixels of a still. A card and a preview are smaller. */
const STILL_HEIGHT = 160;
/** Seconds into a video block where its still is taken. */
const STILL_TIME = 3;

/**
 * A still of the video `block` as a data URL, 3 s into the block or in its
 * middle when it is shorter. Undefined when the video gives no frame.
 */
export function videoStill(
  engine: CreativeEngine,
  block: number
): Promise<string | undefined> {
  const time = Math.min(STILL_TIME, engine.block.getDuration(block) / 2);
  return new Promise((resolve) => {
    engine.block.generateVideoThumbnailSequence(
      block,
      STILL_HEIGHT,
      time,
      time + 0.1,
      1,
      (_, frame) => {
        // The frame is drawn on a canvas, which only a browser has.
        if (frame instanceof Error || typeof document === 'undefined') {
          resolve(undefined);
          return;
        }
        const canvas = document.createElement('canvas');
        canvas.width = frame.width;
        canvas.height = frame.height;
        canvas.getContext('2d')?.putImageData(frame, 0, 0);
        resolve(canvas.toDataURL('image/jpeg'));
      }
    );
  });
}
