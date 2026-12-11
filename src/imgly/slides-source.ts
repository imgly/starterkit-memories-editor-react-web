/**
 * The slides of the slideshow as an asset source, so the Photos panel shows
 * them as a grid of asset library cards. A card stands for one slide: its ID
 * is the block ID of the slide, and its label is the place and the name of
 * the slide.
 */

import type { CreativeEngine } from '@cesdk/cesdk-js';

import { addSlide } from './adopt';
import { deleteUnused } from './photo-pool';
import {
  clipFill,
  findClips,
  findTracks,
  slideMedia,
  slideName,
  slideThumbnail
} from './scene';
import { videoStill } from './video-still';

export const SLIDES_SOURCE_ID = 'ly.img.memories.slides';

/** The slide that the user selected, when the selection is one slide. */
export function selectedSlide(engine: CreativeEngine): number | undefined {
  const tracks = findTracks(engine);
  const [selected, ...others] = engine.block.findAllSelected();
  return tracks != null &&
    selected != null &&
    others.length === 0 &&
    findClips(engine, tracks).includes(selected)
    ? selected
    : undefined;
}

/**
 * Registers the asset source of the slides. The source reads the media track
 * on each query, so it has no list of its own to keep in step. The cards are
 * drawn again after a change of the selection. The kit also asks for that
 * after each undo step.
 *
 * `onError` gets the error of an upload that cannot become a slide, such as
 * a video that the browser cannot decode.
 *
 * Returns a function that stops the cards from following the selection.
 */
export function registerSlidesSource(
  engine: CreativeEngine,
  onError: (error: unknown) => void = console.error
): () => void {
  // Decoding a frame takes time, so the still of a video is kept by its file.
  const stills = new Map<string, Promise<string | undefined>>();
  const thumbnail = (clip: number) => {
    const photo = slideThumbnail(engine, clip);
    if (photo != null) {
      return photo;
    }
    const file = engine.block.getString(
      clipFill(engine, clip),
      'fill/video/fileURI'
    );
    if (!stills.has(file)) {
      stills.set(file, videoStill(engine, clip));
    }
    return stills.get(file);
  };

  engine.asset.addSource({
    id: SLIDES_SOURCE_ID,
    async findAssets({ page }) {
      const tracks = findTracks(engine);
      // All slides are on the first page of the result.
      const clips = tracks == null || page > 0 ? [] : findClips(engine, tracks);
      const selected = selectedSlide(engine);
      const assets = await Promise.all(
        clips.map(async (clip, index) => ({
          id: String(clip),
          // The place of the slide, then its name, which shows in the tooltip
          // of the card.
          label: `${index + 1} · ${slideName(engine, clip)}`,
          active: clip === selected,
          meta: { thumbUri: await thumbnail(clip) }
        }))
      );
      return {
        assets,
        total: assets.length,
        currentPage: page,
        nextPage: undefined
      };
    },
    // The upload button of the library adds a file here: it becomes the last
    // slide.
    getSupportedMimeTypes: () => ['image/*', 'video/*'],
    addAsset(asset) {
      const url = asset.meta?.uri;
      if (url == null) {
        return;
      }
      const isVideo =
        asset.meta?.kind === 'video' ||
        String(asset.meta?.mimeType ?? '').startsWith('video/');
      addSlide(engine, {
        id: 0,
        url,
        isVideo,
        name: asset.label?.en
      }).catch(onError);
    },
    // A card stands for a slide that is in the slideshow already. Without
    // this, an apply of the card adds an empty block to the media track.
    async applyAsset(asset) {
      const slide = Number(asset.id);
      if (engine.block.isValid(slide)) {
        engine.block.select(slide);
      }
      return undefined;
    },
    // "Delete" in the menu of a card removes the slide for good: its file
    // does not go to "Not used". Undo brings the slide back.
    removeAsset(assetId) {
      const slide = Number(assetId);
      if (!engine.block.isValid(slide)) {
        return;
      }
      const { url } = slideMedia(engine, slide);
      engine.block.destroy(slide);
      deleteUnused(engine, url);
      engine.editor.addUndoStep();
    }
  });
  return engine.block.onSelectionChanged(() =>
    engine.asset.assetSourceContentsChanged(SLIDES_SOURCE_ID)
  );
}
