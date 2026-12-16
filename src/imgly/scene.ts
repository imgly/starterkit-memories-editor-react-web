/**
 * The slideshow scene. The tracks are the single source of truth: every photo
 * or clip is a sibling on one media track, in the order they play, and blends
 * into the next through its style's transition. The media track is the main
 * track of the editor's timeline, so the user reorders, trims and deletes the
 * slides there.
 *
 * Block IDs are never kept, because the engine can replace them on undo, redo
 * or a scene reload. Everything is found again through the role metadata
 * written here.
 */

import type { CreativeEngine, Typeface } from '@cesdk/cesdk-js';

import { SLIDE_ANIMATIONS } from './animations';
import {
  BURST_IMAGE_COUNT,
  BURST_TITLE_FRACTION,
  PAGE_HEIGHT,
  PAGE_WIDTH,
  TAIL_DURATION,
  TITLE_DURATION,
  TITLE_FONT_SIZE
} from './constants';
import { mediaThumbnail } from './media';
import type { MediaItem } from './media';
import { slideDuration, slideTransition } from './slideshow';
import type { SlideshowSettings } from './slideshow';
import { DEFAULT_STYLE } from './styles';
import type { MemoriesStyle, MemoriesTransition } from './styles';

// ============================================================================
// Metadata keys
// ============================================================================

/**
 * Marks a spacer with its kind, `lead` or `tail`: a block that only takes up
 * time. It shows nothing and is no slide.
 */
const SPACER_TYPE_KEY = 'spacerType';
type SpacerKind = 'lead' | 'tail';
const TITLE_KEY = 'blockType';
const TITLE_VALUE = 'title';
/** Names a track: `media`, `text`, `background`, or `burst` for the flashes of the title. */
const TRACK_ROLE_KEY = 'trackRole';

const IMAGE_FILL_URI = 'fill/image/imageFileURI';
export const VIDEO_FILL_URI = 'fill/video/fileURI';
/** When a picked file was made, in milliseconds since the epoch. */
const DATE_KEY = 'ly.img.memories.date';

const GRAPHIC_TYPE = '//ly.img.ubq/graphic';
const VIDEO_FILL_TYPE = '//ly.img.ubq/fill/video';
const KEN_BURNS_TYPE = '//ly.img.ubq/animation/ken_burns';
export const AUDIO_TYPE = '//ly.img.ubq/audio';

// ============================================================================
// Tracks
// ============================================================================

/**
 * The named tracks of the slideshow, the same as in the mobile kits. `media`
 * carries every slide and the tail, and is undefined before the first media
 * is added. `text` holds the title.
 */
export interface Tracks {
  media?: number;
  text?: number;
  background?: number;
}

/** Builds the slideshow scene in code: a video scene with one sized, black page. */
export function createScene(engine: CreativeEngine): number {
  const scene = engine.scene.create();
  engine.block.setEnum(scene, 'scene/mode', 'Video');
  const page = engine.block.create('page');
  engine.block.setScopeEnabled(page, 'editor/select', false);
  engine.block.appendChild(scene, page);
  engine.block.setWidth(page, PAGE_WIDTH);
  engine.block.setHeight(page, PAGE_HEIGHT);
  // The flashes of the title card reach over the page edge. The export cuts
  // them there, and with this the editor shows the same.
  engine.block.setClipped(page, true);
  const fill = engine.block.createFill('color');
  engine.block.setColor(fill, 'fill/color/value', { r: 0, g: 0, b: 0, a: 1 });
  engine.block.setFill(page, fill);
  return page;
}

/** A track spans the page, so it must not take the clicks on the canvas. */
function createTrack(
  engine: CreativeEngine,
  role: keyof Tracks | 'burst'
): number {
  const track = engine.block.create('track');
  engine.block.setScopeEnabled(track, 'editor/select', false);
  engine.block.setMetadata(track, TRACK_ROLE_KEY, role);
  return track;
}

/**
 * Creates the background track with its hidden full-page backdrop, then the
 * text track above it. The media track comes later and stacks on top.
 */
export function createBaseTracks(engine: CreativeEngine, page: number): void {
  const track = createTrack(engine, 'background');
  engine.block.appendChild(page, track);
  engine.block.appendChild(page, createTrack(engine, 'text'));
  const backdrop = createFullPageBlock(engine, page, createClearFill(engine));
  engine.block.setScopeEnabled(backdrop, 'editor/select', false);
  engine.block.setVisible(backdrop, false);
  engine.block.appendChild(track, backdrop);
}

/**
 * Creates the full-page media track that carries every clip. It gives the
 * page its duration, which makes it the main track of the editor's timeline.
 */
function createMediaTrack(engine: CreativeEngine, page: number): number {
  const track = createTrack(engine, 'media');
  engine.block.appendChild(page, track);
  engine.block.fillParent(track);
  engine.block.setPageDurationSource(page, track);
  return track;
}

/**
 * Seconds of the title that pass before the first slide. The slides start in
 * the last second of the title and cover it, as in the mobile kits.
 *
 * The lead is an empty clip at the start of the media track instead of a time
 * offset of the track, because the timeline draws the main track from 0 s:
 * with an offset, every slide shows 2 s before it plays.
 */
const LEAD_DURATION = TITLE_DURATION - 1;

function findSpacer(
  engine: CreativeEngine,
  tracks: Tracks,
  kind: SpacerKind
): number | undefined {
  return tracks.media == null
    ? undefined
    : engine.block
        .getChildren(tracks.media)
        .find(
          (block) =>
            isSpacer(engine, block) &&
            engine.block.getMetadata(block, SPACER_TYPE_KEY) === kind
        );
}

/**
 * Moves the lead back to the start and the tail back to the end of the media
 * track. A clip that the user adds or moves to an end of the track lands
 * outside of them. Returns whether a spacer moved.
 */
export function keepSpacersInPlace(
  engine: CreativeEngine,
  tracks: Tracks
): boolean {
  if (tracks.media == null) {
    return false;
  }
  let hasMoved = false;
  const lead = findSpacer(engine, tracks, 'lead');
  if (lead != null && engine.block.getChildren(tracks.media)[0] !== lead) {
    engine.block.insertChild(tracks.media, lead, 0);
    hasMoved = true;
  }
  const tail = findSpacer(engine, tracks, 'tail');
  const children = engine.block.getChildren(tracks.media);
  if (tail != null && children[children.length - 1] !== tail) {
    engine.block.appendChild(tracks.media, tail);
    hasMoved = true;
  }
  return hasMoved;
}

/** Finds the slideshow tracks by their role. Returns `null` before the scene is built. */
export function findTracks(engine: CreativeEngine): Tracks | null {
  const tracks: Tracks = {};
  // The timeline can nest tracks below other blocks, so search the scene.
  for (const track of engine.block.findByType('track')) {
    if (!engine.block.hasMetadata(track, TRACK_ROLE_KEY)) {
      continue;
    }
    const role = engine.block.getMetadata(track, TRACK_ROLE_KEY);
    if (role === 'media' || role === 'text' || role === 'background') {
      tracks[role] = track;
    }
  }
  // The editor destroys a track that became empty, and makes a new main track
  // for the next clip. That track has no role, but it gives the page its
  // duration, as the media track does.
  tracks.media ??= engine.block
    .findByType('track')
    .find((track) => engine.block.isPageDurationSource(track));
  return Object.keys(tracks).length === 0 ? null : tracks;
}

/** The full-page backdrop that a style paints, the single child of the background track. */
export function findBackdrop(
  engine: CreativeEngine,
  tracks: Tracks
): number | undefined {
  return tracks.background == null
    ? undefined
    : engine.block.getChildren(tracks.background)[0];
}

/** The title text blocks, which sit on the text track. */
export function titleBlocks(engine: CreativeEngine): number[] {
  return engine.block
    .findByType('text')
    .filter(
      (block) =>
        engine.block.hasMetadata(block, TITLE_KEY) &&
        engine.block.getMetadata(block, TITLE_KEY) === TITLE_VALUE
    );
}

// ============================================================================
// Clips
// ============================================================================

function isSpacer(engine: CreativeEngine, block: number): boolean {
  return engine.block.hasMetadata(block, SPACER_TYPE_KEY);
}

/** A slide is a graphic block on the media track that is no spacer. */
function isClip(engine: CreativeEngine, block: number): boolean {
  return (
    engine.block.getType(block) === GRAPHIC_TYPE && !isSpacer(engine, block)
  );
}

/**
 * Seconds from the start of the media track to its first slide: the lead of
 * a slideshow with a title. It is read from the clips before the first
 * slide, not from the time of that slide, which the engine sets only at its
 * next update.
 */
export function slidesStart(engine: CreativeEngine, tracks: Tracks): number {
  if (tracks.media == null) {
    return 0;
  }
  let start = 0;
  for (const block of engine.block.getChildren(tracks.media)) {
    if (isClip(engine, block)) {
      break;
    }
    start += engine.block.getDuration(block);
  }
  return start;
}

/** The slides in the order they play. */
export function findClips(engine: CreativeEngine, tracks: Tracks): number[] {
  if (tracks.media == null) {
    return [];
  }
  return engine.block
    .getChildren(tracks.media)
    .filter((block) => isClip(engine, block));
}

function isVideoClip(engine: CreativeEngine, block: number): boolean {
  const fill = engine.block.getFill(block);
  return fill != null && engine.block.getType(fill) === VIDEO_FILL_TYPE;
}

/** The fill of a clip. The kit gives every clip an image or a video fill. */
export function clipFill(engine: CreativeEngine, clip: number): number {
  const fill = engine.block.getFill(clip);
  if (fill == null) {
    throw new Error(`Clip ${clip} has no fill.`);
  }
  return fill;
}

/**
 * Sets the text of the title card. A text adds the card when the slideshow
 * has none: the title, its flashes, the lead and the tail. An empty text
 * takes all of them away.
 */
export async function setTitle(
  engine: CreativeEngine,
  page: number,
  text: string,
  style: MemoriesStyle
): Promise<void> {
  const tracks = findTracks(engine);
  if (tracks?.media == null) {
    return;
  }
  const [title] = titleBlocks(engine);
  if (text.trim() === '') {
    removeTitle(engine, tracks);
    return;
  }
  if (title != null) {
    engine.block.replaceText(title, text);
    return;
  }
  let textTrack = tracks.text;
  if (textTrack == null) {
    // The editor destroyed the text track when its title was deleted.
    textTrack = createTrack(engine, 'text');
    engine.block.appendChild(page, textTrack);
  }
  // The flashes show the photos of the slides.
  const photos = findClips(engine, tracks).flatMap((clip, index) => {
    const url = slideThumbnail(engine, clip);
    return url == null ? [] : [{ id: index, url, isVideo: false }];
  });
  await createTitle(engine, page, text, photos, textTrack);
  const [newTitle] = titleBlocks(engine);
  if (newTitle != null) {
    await styleTitle(engine, newTitle, style);
  }
  // The slides are drawn over the title and its flashes.
  engine.block.appendChild(page, tracks.media);
  engine.block.insertChild(
    tracks.media,
    createSpacer(engine, page, 'lead', LEAD_DURATION),
    0
  );
  if (findSpacer(engine, tracks, 'tail') == null) {
    engine.block.appendChild(
      tracks.media,
      createSpacer(engine, page, 'tail', TAIL_DURATION)
    );
  }
}

function removeTitle(engine: CreativeEngine, tracks: Tracks): void {
  const flashes = engine.block
    .findByType('track')
    .filter(
      (track) =>
        engine.block.hasMetadata(track, TRACK_ROLE_KEY) &&
        engine.block.getMetadata(track, TRACK_ROLE_KEY) === 'burst'
    );
  const spacers = [
    findSpacer(engine, tracks, 'lead'),
    findSpacer(engine, tracks, 'tail')
  ].filter((spacer) => spacer != null);
  for (const block of [...titleBlocks(engine), ...flashes, ...spacers]) {
    engine.block.destroy(block);
  }
}

/**
 * The name of a slide for a list: the name of its block, which is the name of
 * the picked file or of the library asset, or else the file name in its URL.
 * An upload has a `blob:` URL without a name.
 */
export function slideName(engine: CreativeEngine, clip: number): string {
  const name = engine.block.getName(clip);
  if (name !== '') {
    return name;
  }
  const fill = clipFill(engine, clip);
  const url = engine.block.getString(
    fill,
    isVideoClip(engine, clip) ? VIDEO_FILL_URI : IMAGE_FILL_URI
  );
  return /^(blob|data):/.test(url) ? '' : (url.split('/').pop() ?? '');
}

/** The image that stands for a slide in a list. A video has none. */
export function slideThumbnail(
  engine: CreativeEngine,
  clip: number
): string | undefined {
  return isVideoClip(engine, clip)
    ? undefined
    : engine.block.getString(clipFill(engine, clip), IMAGE_FILL_URI);
}

/**
 * Puts the slides in the order they were made. A slide without a date, such
 * as a sample, keeps its place among the others after the dated ones.
 */
export function sortSlidesByDate(engine: CreativeEngine, tracks: Tracks): void {
  const clips = findClips(engine, tracks);
  const [firstClip] = clips;
  if (tracks.media == null || firstClip == null || clips.length < 2) {
    return;
  }
  const date = (clip: number) =>
    engine.block.hasMetadata(clip, DATE_KEY)
      ? Number(engine.block.getMetadata(clip, DATE_KEY))
      : Infinity;
  const first = engine.block.getChildren(tracks.media).indexOf(firstClip);
  // Array sort is stable, so slides with the same date keep their order.
  [...clips]
    .sort((a, b) => date(a) - date(b))
    .forEach((clip, index) =>
      engine.block.insertChild(tracks.media!, clip, first + index)
    );
}

/** The picked file of a slide, so it can return to the slideshow later. */
export function slideMedia(engine: CreativeEngine, clip: number): MediaItem {
  const isVideo = isVideoClip(engine, clip);
  const fill = clipFill(engine, clip);
  return {
    id: clip,
    url: engine.block.getString(
      fill,
      isVideo ? VIDEO_FILL_URI : IMAGE_FILL_URI
    ),
    isVideo,
    name: engine.block.getName(clip) || undefined,
    creationDate: engine.block.hasMetadata(clip, DATE_KEY)
      ? Number(engine.block.getMetadata(clip, DATE_KEY))
      : undefined
  };
}

/**
 * Adds a picked file as a new slide at the end of the slideshow, before the
 * tail. The caller styles it and blends it in, as for a slide from the asset
 * library.
 */
export async function appendSlide(
  engine: CreativeEngine,
  page: number,
  item: MediaItem,
  settings: SlideshowSettings
): Promise<number> {
  const clip = item.isVideo
    ? await createVideoClip(engine, page, item, settings)
    : createImageClip(engine, page, item, settings);
  // The editor destroys the media track when its last slide goes, so the
  // first slide of an empty slideshow needs a new one.
  const tracks = findTracks(engine);
  const media = tracks?.media ?? createMediaTrack(engine, page);
  engine.block.appendChild(media, clip);
  keepSpacersInPlace(engine, { ...tracks, media });
  return clip;
}

/** Puts the slides in a random order that differs from the current one. */
export function shuffleSlides(engine: CreativeEngine, tracks: Tracks): void {
  const clips = findClips(engine, tracks);
  const [firstClip] = clips;
  if (tracks.media == null || firstClip == null || clips.length < 2) {
    return;
  }
  const first = engine.block.getChildren(tracks.media).indexOf(firstClip);
  let shuffled = clips;
  while (shuffled.every((clip, index) => clip === clips[index])) {
    shuffled = [...clips].sort(() => Math.random() - 0.5);
  }
  shuffled.forEach((clip, index) =>
    engine.block.insertChild(tracks.media!, clip, first + index)
  );
}

// ============================================================================
// Blocks
// ============================================================================

/**
 * Every graphic block in the scene needs a fill, because the editor reads the
 * fill of each clip.
 */
function createFullPageBlock(
  engine: CreativeEngine,
  page: number,
  fill: number
): number {
  const block = engine.block.create('graphic');
  engine.block.setShape(block, engine.block.createShape('rect'));
  engine.block.setFill(block, fill);
  engine.block.setWidth(block, engine.block.getWidth(page));
  engine.block.setHeight(block, engine.block.getHeight(page));
  return block;
}

/** A transparent color fill for blocks that show nothing. */
function createClearFill(engine: CreativeEngine): number {
  const fill = engine.block.createFill('color');
  engine.block.setColor(fill, 'fill/color/value', { r: 0, g: 0, b: 0, a: 0 });
  return fill;
}

/**
 * An empty full-page block that only takes up time: the lead and the tail of
 * a slideshow with a title. It cannot be selected, so a click reaches the
 * block under it.
 */
function createSpacer(
  engine: CreativeEngine,
  page: number,
  kind: SpacerKind,
  duration: number
): number {
  const spacer = createFullPageBlock(engine, page, createClearFill(engine));
  engine.block.setScopeEnabled(spacer, 'editor/select', false);
  engine.block.setDuration(spacer, duration);
  engine.block.setMetadata(spacer, SPACER_TYPE_KEY, kind);
  return spacer;
}

// ============================================================================
// Montage
// ============================================================================

/**
 * Lays the media out on one media track in the picked order and blends each
 * slide into the next. With a title, the track starts with the lead and ends
 * with the tail, which holds the slideshow for a moment after the last slide,
 * as in the mobile kits. The engine places the clips and sets the page's
 * duration from the track.
 */
export async function createMontage(
  engine: CreativeEngine,
  page: number,
  items: MediaItem[],
  hasTitle: boolean,
  settings: SlideshowSettings
): Promise<void> {
  const track = createMediaTrack(engine, page);
  if (hasTitle) {
    engine.block.appendChild(
      track,
      createSpacer(engine, page, 'lead', LEAD_DURATION)
    );
  }
  const clips: number[] = [];
  for (const item of items) {
    const clip = item.isVideo
      ? await createVideoClip(engine, page, item, settings)
      : createImageClip(engine, page, item, settings);
    engine.block.appendChild(track, clip);
    clips.push(clip);
  }
  if (hasTitle) {
    engine.block.appendChild(
      track,
      createSpacer(engine, page, 'tail', TAIL_DURATION)
    );
  }
  wireTransitions(engine, clips, slideTransition(settings));
}

/**
 * Makes a slide of a photo or video that the asset library added to the media
 * track. A photo gets the slide length and the slide animation. A video is
 * cut to the slide length, as a picked video is.
 */
export async function prepareSlide(
  engine: CreativeEngine,
  block: number,
  settings: SlideshowSettings
): Promise<void> {
  engine.block.setScopeEnabled(block, 'editor/select', true);
  if (isVideoClip(engine, block)) {
    await fitVideoToSlot(engine, block, settings);
    return;
  }
  timeSlide(engine, block, settings);
}

/** Gives a slide the length and the animation of `settings`. */
export function timeSlide(
  engine: CreativeEngine,
  block: number,
  settings: SlideshowSettings
): void {
  const slot = slideDuration(settings);
  if (!isVideoClip(engine, block)) {
    engine.block.setDuration(block, slot);
    applySlideAnimation(engine, block, settings);
    return;
  }
  // The engine rejects a trim on a video that is still loading. Such a clip
  // only takes the length here, and is cut once its load ends.
  try {
    engine.block.getAVResourceTotalDuration(clipFill(engine, block));
  } catch {
    engine.block.setDuration(block, slot);
    return;
  }
  cutVideoToSlot(engine, block, settings);
}

/**
 * Puts the slideshow in order after the user moved, added or removed a slide
 * in the timeline. Returns whether anything changed.
 *
 * - The lead goes back to the start of the track, and the tail to its end.
 * - The lead goes away after the user deleted the title, otherwise the
 *   slideshow starts with 2 s of nothing.
 * - The last slide blends into nothing. With a tail behind it, the engine
 *   does not remove its transition, because the tail is the last clip.
 * - `previousLast`, the slide that was last before the edit, had no
 *   transition. When it is not last any more, it cuts hard into its new
 *   neighbour, so it gets the style's transition.
 *
 * Every other transition stays as it is, also one that the user removed.
 */
export function settleSlides(
  engine: CreativeEngine,
  tracks: Tracks,
  previousLast: number | undefined,
  transition: MemoriesTransition
): boolean {
  let hasChanged = keepSpacersInPlace(engine, tracks);
  const lead = findSpacer(engine, tracks, 'lead');
  if (lead != null && titleBlocks(engine).length === 0) {
    engine.block.destroy(lead);
    hasChanged = true;
  }
  const clips = findClips(engine, tracks);
  const last = clips[clips.length - 1];
  const hasTransition = (clip: number) =>
    engine.block.supportsTransition(clip) &&
    engine.block.isValid(engine.block.getTransition(clip));
  if (last != null && hasTransition(last)) {
    clearTransitions(engine, [last]);
    hasChanged = true;
  }
  const hasLostItsPlace =
    previousLast != null &&
    previousLast !== last &&
    clips.includes(previousLast) &&
    !hasTransition(previousLast);
  if (hasLostItsPlace) {
    wireTransition(engine, previousLast, transition);
    hasChanged = true;
  }
  return hasChanged;
}

// ============================================================================
// Transitions
// ============================================================================

/**
 * Blends each clip into the next. A transition belongs to the outgoing clip.
 * Assigning one overlaps the pair and pulls every later clip earlier, so the
 * engine owns the timeline and nothing here computes a start time.
 *
 * `clips` must be in playing order and already on the media track.
 */
export function wireTransitions(
  engine: CreativeEngine,
  clips: number[],
  transition: MemoriesTransition
): void {
  clearTransitions(engine, clips);
  for (const outgoing of clips.slice(0, -1)) {
    wireTransition(engine, outgoing, transition);
  }
}

/** Blends `outgoing` into the clip after it. It replaces a transition the clip has. */
export function wireTransition(
  engine: CreativeEngine,
  outgoing: number,
  transition: MemoriesTransition
): void {
  if (!engine.block.supportsTransition(outgoing)) {
    return;
  }
  clearTransitions(engine, [outgoing]);
  const block = engine.block.createTransition(transition.type);
  engine.block.setDuration(block, transition.duration);
  transition.configure?.(engine, block);
  engine.block.setTransition(outgoing, block);
}

/**
 * `removeTransition` only detaches, so the block stays alive until it is
 * destroyed. Without the destroy, each style change leaks one transition per
 * clip.
 */
function clearTransitions(engine: CreativeEngine, clips: number[]): void {
  for (const clip of clips) {
    if (!engine.block.supportsTransition(clip)) {
      continue;
    }
    const existing = engine.block.getTransition(clip);
    if (!engine.block.isValid(existing)) {
      continue;
    }
    engine.block.removeTransition(clip);
    engine.block.destroy(existing);
  }
}

// ============================================================================
// Clip creation
// ============================================================================

function createImageClip(
  engine: CreativeEngine,
  page: number,
  item: MediaItem,
  settings: SlideshowSettings
): number {
  const fill = engine.block.createFill('image');
  engine.block.setString(fill, IMAGE_FILL_URI, item.url);
  const block = createFullPageBlock(engine, page, fill);
  engine.block.setScopeEnabled(block, 'editor/select', true);
  if (item.name != null) {
    engine.block.setName(block, item.name);
  }
  if (item.creationDate != null) {
    engine.block.setMetadata(block, DATE_KEY, String(item.creationDate));
  }
  timeSlide(engine, block, settings);
  return block;
}

/**
 * A video clip without a slide animation, because a video carries its own
 * motion.
 */
async function createVideoClip(
  engine: CreativeEngine,
  page: number,
  item: MediaItem,
  settings: SlideshowSettings
): Promise<number> {
  const fill = engine.block.createFill('video');
  engine.block.setString(fill, VIDEO_FILL_URI, item.url);
  const block = createFullPageBlock(engine, page, fill);
  engine.block.setScopeEnabled(block, 'editor/select', true);
  if (item.name != null) {
    engine.block.setName(block, item.name);
  }
  if (item.creationDate != null) {
    engine.block.setMetadata(block, DATE_KEY, String(item.creationDate));
  }
  try {
    await fitVideoToSlot(engine, block, settings);
  } catch (error) {
    engine.block.destroy(block);
    throw error;
  }
  return block;
}

/** Loads a video clip, then cuts it to a slide of `settings`. */
async function fitVideoToSlot(
  engine: CreativeEngine,
  block: number,
  settings: SlideshowSettings
): Promise<void> {
  engine.block.setDuration(block, slideDuration(settings));
  // The video needs the loaded resource to report its duration.
  await engine.block.forceLoadAVResource(clipFill(engine, block));
  // An Undo or a delete during the load takes the clip away.
  if (engine.block.isValid(block)) {
    cutVideoToSlot(engine, block, settings);
  }
}

/**
 * Cuts a video clip to a slide. Its trim follows the source length:
 * - Shorter than a slot: plays once at its own length, and the clip shrinks.
 *   On the Beat pace it plays the whole beats that fit, so the next cut
 *   stays on a beat.
 * - Longer than a slot: plays the middle `slot` seconds.
 * - Unknown: plays one slot from the start and loops.
 */
function cutVideoToSlot(
  engine: CreativeEngine,
  block: number,
  settings: SlideshowSettings
): void {
  const slot = slideDuration(settings);
  const fill = clipFill(engine, block);
  engine.block.setDuration(block, slot);
  let sourceDuration = 0;
  try {
    sourceDuration = engine.block.getAVResourceTotalDuration(fill);
  } catch {
    // The length is unknown, so the clip plays one slot and loops.
  }

  if (sourceDuration > 0 && sourceDuration <= slot) {
    const length = shortClipLength(sourceDuration, settings);
    engine.block.setTrimOffset(fill, (sourceDuration - length) / 2);
    engine.block.setTrimLength(fill, length);
    engine.block.setLooping(fill, false);
    engine.block.setDuration(block, length);
  } else if (sourceDuration > slot) {
    engine.block.setTrimOffset(fill, (sourceDuration - slot) / 2);
    engine.block.setTrimLength(fill, slot);
    engine.block.setLooping(fill, false);
  } else {
    engine.block.setTrimOffset(fill, 0);
    engine.block.setTrimLength(fill, slot);
    engine.block.setLooping(fill, true);
  }
}

/**
 * Seconds a video plays that is shorter than its slot. On the Beat pace the
 * next slide has to start a whole number of beats after this one, so the
 * clip plays the whole beats that fit, plus the overlap. A clip shorter than
 * one beat and the overlap keeps its length.
 */
function shortClipLength(
  sourceDuration: number,
  settings: SlideshowSettings
): number {
  if (settings.pace !== 'beat' || settings.beat == null) {
    return sourceDuration;
  }
  const period = 60 / settings.beat.bpm;
  const overlap = slideDuration(settings) - settings.photoDuration;
  // The margin keeps a clip of exactly whole beats at its length.
  const beats = Math.floor((sourceDuration - overlap) / period + 1e-6);
  return beats < 1 ? sourceDuration : beats * period + overlap;
}

// ============================================================================
// Slide animation
// ============================================================================

/**
 * Gives a photo clip a fresh slide animation, or none. Animations the block
 * already owns are destroyed first, because setting a new one does not
 * destroy the old one.
 */
function applySlideAnimation(
  engine: CreativeEngine,
  block: number,
  settings: SlideshowSettings
): void {
  for (const animation of [
    engine.block.getInAnimation(block),
    engine.block.getOutAnimation(block)
  ]) {
    if (animation != null && engine.block.isValid(animation)) {
      engine.block.destroy(animation);
    }
  }
  if (settings.animation === 'none') {
    return;
  }
  const recipe = SLIDE_ANIMATIONS[settings.animation];
  engine.block.setInAnimation(block, recipe(engine, slideDuration(settings)));
  prescaleForZoomOut(engine, block);
}

/**
 * A Ken Burns zoom-out must start enlarged, otherwise its pan reveals the
 * clip's edges.
 */
export function prescaleForZoomOut(
  engine: CreativeEngine,
  block: number
): void {
  const animation = engine.block.getInAnimation(block);
  // The user can give a slide another animation, which has no zoom to read.
  if (
    animation == null ||
    !engine.block.isValid(animation) ||
    engine.block.getType(animation) !== KEN_BURNS_TYPE
  ) {
    return;
  }
  const zoom = engine.block.getFloat(
    animation,
    'animation/ken_burns/zoomIntensity'
  );
  if (zoom < 0) {
    engine.block.scale(block, 1 + Math.abs(zoom), 0.5, 0.5);
  }
}

// ============================================================================
// Title card
// ============================================================================

/**
 * Sets the title's color and the style's font. A typeface missing from the
 * asset source keeps the current font.
 */
export async function styleTitle(
  engine: CreativeEngine,
  block: number,
  style: MemoriesStyle
): Promise<void> {
  engine.block.setTextColor(block, style.titleColor);
  const result = await engine.asset.findAssets('ly.img.typeface', {
    query: style.typeface,
    page: 0,
    perPage: 100
  });
  // The query also finds families whose name only contains the style's name.
  const typeface = result.assets
    .map((asset) => asset.payload?.typeface as Typeface | undefined)
    .find((candidate) => candidate?.name === style.typeface);
  if (typeface == null) {
    return;
  }
  const font =
    style.fontWeights
      .map((weight) => typeface.fonts.find((f) => f.subFamily === weight))
      .find((f) => f != null) ?? typeface.fonts[0];
  if (font != null) {
    engine.block.setFont(block, font.uri, typeface);
  }
}

function timedAnimation(
  engine: CreativeEngine,
  type: 'blur' | 'fade',
  duration: number
): number {
  const animation = engine.block.createAnimation(type);
  engine.block.setDuration(animation, duration);
  if (type === 'blur') {
    engine.block.setEnum(animation, 'textAnimationWritingStyle', 'Character');
  }
  return animation;
}

/**
 * Creates the title as the mobile kits do: the centered title with a blur in
 * and out on the text track, over flashes of the picked photos. Returns
 * whether a title was added.
 */
export async function createTitle(
  engine: CreativeEngine,
  page: number,
  title: string,
  items: MediaItem[],
  textTrack: number
): Promise<boolean> {
  // A title of spaces would show nothing, so it counts as no title.
  if (title.trim() === '') {
    return false;
  }
  const text = engine.block.create('text');
  engine.block.setScopeEnabled(text, 'editor/select', true);
  engine.block.replaceText(text, title);
  engine.block.setTextFontSize(text, TITLE_FONT_SIZE);
  engine.block.setMetadata(text, TITLE_KEY, TITLE_VALUE);
  await styleTitle(engine, text, DEFAULT_STYLE);
  engine.block.setInAnimation(text, timedAnimation(engine, 'blur', 0.8));
  engine.block.setOutAnimation(text, timedAnimation(engine, 'blur', 0.6));
  engine.block.appendChild(textTrack, text);
  // The title spans the page, so its centered text is in the middle.
  engine.block.setWidthMode(text, 'Absolute');
  engine.block.setHeightMode(text, 'Absolute');
  engine.block.setWidth(text, engine.block.getWidth(page));
  engine.block.setHeight(text, engine.block.getHeight(page));
  engine.block.setPositionX(text, 0);
  engine.block.setPositionY(text, 0);
  engine.block.setEnum(text, 'text/horizontalAlignment', 'Center');
  engine.block.setEnum(text, 'text/verticalAlignment', 'Center');
  engine.block.setDuration(text, TITLE_DURATION);

  createBurst(engine, page, items);
  return true;
}

/**
 * Flashes random photos over the title. An image fill cannot show a video,
 * so a picked video flashes its poster frame, or is skipped when it has none.
 *
 * The mobile kits give each flash its own track. Here the flashes are one
 * group on one track instead, otherwise the timeline shows a row for each.
 */
function createBurst(
  engine: CreativeEngine,
  page: number,
  items: MediaItem[]
): void {
  if (items.length === 0) {
    return;
  }
  const shuffled = [...items].sort(() => Math.random() - 0.5);
  const urls = Array.from({ length: BURST_IMAGE_COUNT }).flatMap((_, index) => {
    const item = shuffled[index % shuffled.length];
    const url = item == null ? undefined : mediaThumbnail(item);
    return url == null ? [] : [url];
  });

  const flashDuration = (TITLE_DURATION * BURST_TITLE_FRACTION) / 6;
  const pageWidth = engine.block.getWidth(page);
  const pageHeight = engine.block.getHeight(page);
  const size = Math.min(pageWidth, pageHeight) * 0.6;

  const flashes = urls.map((url, index) => {
    const fill = engine.block.createFill('image');
    engine.block.setString(fill, IMAGE_FILL_URI, url);
    const block = createFullPageBlock(engine, page, fill);
    engine.block.setScopeEnabled(block, 'editor/select', false);
    engine.block.appendChild(page, block);
    engine.block.setWidth(block, size);
    engine.block.setHeight(block, size);
    engine.block.setPositionX(block, -size / 2 + Math.random() * pageWidth);
    engine.block.setPositionY(block, -size / 2 + Math.random() * pageHeight);
    // Each flash starts a quarter of its length after the one before.
    engine.block.setTimeOffset(block, index * flashDuration * 0.25);
    engine.block.setDuration(block, flashDuration);
    engine.block.setInAnimation(block, timedAnimation(engine, 'fade', 0.1));
    engine.block.setOutAnimation(block, timedAnimation(engine, 'fade', 0.15));
    return block;
  });
  if (flashes.length === 0) {
    return;
  }
  const burst = engine.block.group(flashes);
  engine.block.setScopeEnabled(burst, 'editor/select', true);
  engine.block.setDuration(burst, TITLE_DURATION);
  const track = createTrack(engine, 'burst');
  engine.block.appendChild(page, track);
  engine.block.appendChild(track, burst);
}
