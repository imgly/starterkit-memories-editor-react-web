/**
 * Fits a block into the slideshow: a photo or video that the asset library
 * added becomes a slide, a song becomes the soundtrack, and a file from "Not
 * used" comes back as the last slide.
 */

import type { CreativeEngine } from '@cesdk/cesdk-js';

import type { MediaItem } from './media';
import { unusedMedia } from './photo-pool';
import { readSettings, slideTransition } from './slideshow';
import {
  AUDIO_TYPE,
  appendSlide,
  findClips,
  findTracks,
  keepSpacersInPlace,
  prepareSlide,
  timeSlide,
  wireTransition
} from './scene';
import {
  SONG_ID_KEY,
  appliedStyleId,
  followSong,
  setMusicRemoved,
  styleClip
} from './style-applier';
import { styleById } from './styles';

/**
 * Adds a file as the last slide, styled and blended in like a slide from the
 * asset library, as one undo step.
 */
export async function addSlide(
  engine: CreativeEngine,
  item: MediaItem
): Promise<void> {
  const page = engine.scene.getCurrentPage();
  const tracks = findTracks(engine);
  if (page == null || tracks == null) {
    return;
  }
  const clip = await appendSlide(
    engine,
    page,
    item,
    readSettings(engine, page)
  );
  if (!engine.block.isValid(clip)) {
    return;
  }
  await adoptBlock(engine, clip);
  engine.editor.addUndoStep();
}

/** Puts a file from "Not used" back as the last slide. */
export async function restoreSlide(
  engine: CreativeEngine,
  url: string
): Promise<void> {
  const item = unusedMedia(engine).find((unused) => unused.url === url);
  if (item != null) {
    await addSlide(engine, item);
  }
}

/**
 * Follows a song that Replace put into the block of the soundtrack. The song
 * is the user's now, so the next style keeps it, and the Beat pace matches
 * it.
 */
export async function adoptReplacedSong(
  engine: CreativeEngine,
  block: number
): Promise<void> {
  const page = engine.scene.getCurrentPage();
  if (page == null || engine.block.getType(block) !== AUDIO_TYPE) {
    return;
  }
  if (engine.block.hasMetadata(block, SONG_ID_KEY)) {
    engine.block.removeMetadata(block, SONG_ID_KEY);
  }
  await followSong(engine, page);
}

/**
 * Fits a block that the asset library added into the slideshow.
 *
 * - A photo or video on the media track becomes a slide: it gets the slide
 *   length, a photo also the slide animation, both the applied style, and
 *   the slide before it blends into it.
 * - A song replaces the soundtrack and starts with the slideshow.
 */
export async function adoptBlock(
  engine: CreativeEngine,
  block: number
): Promise<void> {
  const page = engine.scene.getCurrentPage();
  const tracks = findTracks(engine);
  if (page == null || tracks == null) {
    return;
  }
  if (engine.block.getType(block) === AUDIO_TYPE) {
    engine.block.setTimeOffset(block, 0);
    engine.block.setScopeEnabled(block, 'editor/select', true);
    for (const audio of engine.block.findByType('audio')) {
      if (audio !== block) {
        engine.block.destroy(audio);
      }
    }
    setMusicRemoved(engine, page, false);
    // The Beat pace follows the new song.
    await followSong(engine, page);
    return;
  }
  if (!findClips(engine, tracks).includes(block)) {
    return;
  }
  // The library puts the clip at the end, behind the tail.
  keepSpacersInPlace(engine, tracks);
  try {
    await prepareSlide(engine, block, readSettings(engine, page));
  } catch (error) {
    // A video that does not load is no slide. The editor shows the error.
    if (engine.block.isValid(block)) {
      engine.block.destroy(block);
    }
    throw error;
  }
  // A video has to load. An Undo or a delete during that time takes the
  // clip away, and then nothing is left to do.
  if (!engine.block.isValid(block)) {
    return;
  }
  // Read after the load, so a style or a timing picked meanwhile is the one
  // applied.
  timeSlide(engine, block, readSettings(engine, page));
  const style = styleById(appliedStyleId(engine, page));
  const clips = findClips(engine, tracks);
  styleClip(engine, block, page, style);
  const previous = clips[clips.indexOf(block) - 1];
  if (previous != null) {
    wireTransition(
      engine,
      previous,
      slideTransition(readSettings(engine, page))
    );
  }
}
