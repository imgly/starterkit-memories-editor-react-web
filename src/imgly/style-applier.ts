/**
 * Applies a style to the scene, and serves the bundled style assets.
 */

import type { CreativeEngine } from '@cesdk/cesdk-js';

import { analyseSong, beatsFor } from './beat';
import type { Tempo } from './beat';
import { DEMO_ASSETS_BASE_URL } from './demo-assets';
import {
  VIDEO_FILL_URI,
  findBackdrop,
  findClips,
  findTracks,
  slidesStart,
  prescaleForZoomOut,
  styleTitle,
  timeSlide,
  titleBlocks,
  wireTransitions
} from './scene';
import {
  readSettings,
  slideDuration,
  pacedPhotoDuration,
  slideTransition,
  styleSettings,
  writeSettings
} from './slideshow';
import type { Pace, SlideshowSettings } from './slideshow';
import { DEFAULT_STYLE, styleById } from './styles';
import type { MemoriesStyle } from './styles';

/**
 * The local asset source with the looping backdrops and the style thumbnails,
 * described by `ly.img.memories.style/content.json`. Styles refer to its
 * assets by ID instead of file paths.
 */
export const STYLE_SOURCE_ID = 'ly.img.memories.style';
/** The demo songs, which the styles bring. */
const SONG_SOURCE_ID = 'ly.img.audio';

/** Page metadata that names the applied style, so that Undo and Redo restore it with the scene. */
const STYLE_ID_KEY = 'ly.img.memories.styleID';
/** Marks the effect that a style put on a clip, with the style's ID. */
const STYLE_EFFECT_KEY = 'ly.img.memories.styleEffect';

/**
 * Registers the style asset source from its `content.json`. The default style
 * has no backdrop, so it is no asset in that file. It is put in front here,
 * with its thumbnail, so that the library offers it as the first card.
 */
export async function registerStyleAssetSource(
  engine: CreativeEngine
): Promise<void> {
  const response = await fetch(
    `${DEMO_ASSETS_BASE_URL}/${STYLE_SOURCE_ID}/content.json`
  );
  if (!response.ok) {
    throw new Error(`Loading the styles failed: ${response.status}`);
  }
  const content = await response.json();
  content.assets.unshift({
    id: DEFAULT_STYLE.id,
    label: { en: DEFAULT_STYLE.displayName },
    meta: {
      thumbUri: `{{base_url}}/${STYLE_SOURCE_ID}/thumbnails/${DEFAULT_STYLE.id}.png`
    }
  });
  // `{{base_url}}` in content.json names the folder above the source folder.
  await engine.asset.addLocalAssetSourceFromJSONString(
    JSON.stringify(content),
    DEMO_ASSETS_BASE_URL
  );
}

/** The ID of the style the scene carries, the default style until one is applied. */
export function appliedStyleId(engine: CreativeEngine, page: number): string {
  return engine.block.hasMetadata(page, STYLE_ID_KEY)
    ? engine.block.getMetadata(page, STYLE_ID_KEY)
    : DEFAULT_STYLE.id;
}

/**
 * Applies `style` to the whole slideshow as one undo step: its timing, slide
 * animation and transition, the filter and size of every clip, the backdrop
 * and the title.
 */
export async function applyStyle(
  engine: CreativeEngine,
  page: number,
  style: MemoriesStyle,
  analyse: (uri: string) => Promise<Tempo | null> = analyseSong
): Promise<void> {
  const tracks = findTracks(engine);
  if (tracks == null) {
    return;
  }
  const hasNewTiming = timingWatch(engine);
  // The timing first: a clip's size has to follow its new animation. The
  // pace stays, so it scales the new style's own time per photo.
  const pace = readSettings(engine, page).pace ?? 'normal';
  const previous = styleById(appliedStyleId(engine, page));
  applySettings(engine, page, styleSettings(style, pace));
  for (const clip of findClips(engine, tracks)) {
    styleClip(engine, clip, page, style);
  }

  // Read before the backdrop loads: the tracks can change during a wait.
  const titles = titleBlocks(engine);
  const backdrop = findBackdrop(engine, tracks);
  if (backdrop != null) {
    await applyBackground(engine, backdrop, style);
  }
  fitBackdrop(engine, page);
  for (const title of titles) {
    await styleTitle(engine, title, style);
  }
  engine.block.setMetadata(page, STYLE_ID_KEY, style.id);
  // A new song matches the Beat pace itself, when the kit adopts it.
  const hasNewSong = await applyStyleSong(engine, previous, style);
  if (
    pace === 'beat' &&
    !hasNewSong &&
    !(await matchBeat(engine, page, analyse, undefined, hasNewTiming)) &&
    !hasNewTiming()
  ) {
    // The song is gone or has no clear beat.
    applySettings(engine, page, styleSettings(style));
  }
  engine.editor.addUndoStep();
}

/**
 * Song metadata: the ID of the style song, on a song that a style brought.
 * A song that the user picked has none, also when it is the same file.
 */
export const SONG_ID_KEY = 'ly.img.memories.songId';
/** Page metadata: the user removed the music, so a style brings no song. */
const MUSIC_REMOVED_KEY = 'ly.img.memories.musicRemoved';

/** Records that the user removed the music, or that the slideshow has a song again. */
export function setMusicRemoved(
  engine: CreativeEngine,
  page: number,
  isRemoved: boolean
): void {
  if (isRemoved) {
    engine.block.setMetadata(page, MUSIC_REMOVED_KEY, 'true');
  } else if (engine.block.hasMetadata(page, MUSIC_REMOVED_KEY)) {
    engine.block.removeMetadata(page, MUSIC_REMOVED_KEY);
  }
}

/**
 * Puts the song of `style` in, when the slideshow has no song or still has
 * the song of the `previous` style. A song that the user picked stays, and
 * so does a slideshow without music after the user removed the song.
 * Returns whether the song changed.
 */
export async function applyStyleSong(
  engine: CreativeEngine,
  previous: MemoriesStyle | undefined,
  style: MemoriesStyle
): Promise<boolean> {
  const [song] = engine.block.findByType('audio');
  const songId =
    song != null && engine.block.hasMetadata(song, SONG_ID_KEY)
      ? engine.block.getMetadata(song, SONG_ID_KEY)
      : undefined;
  const page = engine.scene.getCurrentPage();
  if (
    (song != null && songId !== previous?.songId) ||
    (song == null &&
      page != null &&
      engine.block.hasMetadata(page, MUSIC_REMOVED_KEY)) ||
    songId === style.songId ||
    !engine.asset.findAllSources().includes(SONG_SOURCE_ID)
  ) {
    return false;
  }
  const asset = await engine.asset.fetchAsset(SONG_SOURCE_ID, style.songId);
  if (asset == null) {
    return false;
  }
  // The apply middleware of the kit makes it the one soundtrack. The apply
  // selects the song, but the user did not pick it.
  const block = await engine.asset.apply(SONG_SOURCE_ID, asset);
  if (block != null && engine.block.isValid(block)) {
    engine.block.setSelected(block, false);
    engine.block.setMetadata(block, SONG_ID_KEY, style.songId);
  }
  return true;
}

/**
 * The last pace or time per photo that the user asked for, by engine. The
 * Beat pace waits for the analysis of the song, and a choice made during
 * that wait must win.
 */
const timingRequests = new WeakMap<CreativeEngine, number>();

function newTimingRequest(engine: CreativeEngine): number {
  const request = (timingRequests.get(engine) ?? 0) + 1;
  timingRequests.set(engine, request);
  return request;
}

/**
 * Returns a test that is true once the user picked a pace or typed a time
 * after this call. A style or a song that waits must not undo that choice.
 */
function timingWatch(engine: CreativeEngine): () => boolean {
  const request = timingRequests.get(engine);
  return () => timingRequests.get(engine) !== request;
}

/**
 * Sets how fast the photos change, as one undo step. Beat puts the slides on
 * the beat of the song; it returns false, and changes nothing, without a song
 * or without a clear beat.
 */
export async function setPace(
  engine: CreativeEngine,
  page: number,
  pace: Pace,
  analyse: (uri: string) => Promise<Tempo | null> = analyseSong
): Promise<boolean> {
  const request = newTimingRequest(engine);
  const isStale = () => timingRequests.get(engine) !== request;
  const style = styleById(appliedStyleId(engine, page));
  const paced = {
    ...readSettings(engine, page),
    photoDuration: pacedPhotoDuration(style, pace),
    pace,
    beat: undefined
  };
  if (pace === 'beat') {
    // The beat rounds the style's own time, not the time of the pace before.
    const hasMatched = await matchBeat(
      engine,
      page,
      analyse,
      paced.photoDuration,
      isStale
    );
    // The user picked another pace or typed a time during the analysis.
    if (isStale()) {
      return true;
    }
    if (!hasMatched) {
      return false;
    }
  } else {
    applySettings(engine, page, paced);
  }
  engine.editor.addUndoStep();
  return true;
}

/**
 * Shows each photo for `beats` beats of the song, as one undo step. Returns
 * false, and changes nothing, without a song or without a clear beat.
 */
export async function setBeatsPerPhoto(
  engine: CreativeEngine,
  page: number,
  beats: number,
  analyse: (uri: string) => Promise<Tempo | null> = analyseSong
): Promise<boolean> {
  const { beat } = readSettings(engine, page);
  if (
    beat == null ||
    !(await matchBeat(engine, page, analyse, (beats * 60) / beat.bpm))
  ) {
    return false;
  }
  engine.editor.addUndoStep();
  return true;
}

/**
 * Applies `settings` to every slide: its length, its animation and the blend
 * into the next slide. The page takes its duration from the media track, so
 * the slideshow ends somewhere new.
 */
export function applySettings(
  engine: CreativeEngine,
  page: number,
  settings: SlideshowSettings
): void {
  const tracks = findTracks(engine);
  if (tracks == null) {
    return;
  }
  const clips = findClips(engine, tracks);
  // A slide is timed again only when its length or its animation changes.
  // Otherwise a new transition type or a new song resets a slide that the
  // user trimmed or animated in the editor.
  const previous = readSettings(engine, page);
  if (
    slideDuration(previous) !== slideDuration(settings) ||
    previous.animation !== settings.animation
  ) {
    for (const clip of clips) {
      timeSlide(engine, clip, settings);
    }
  }
  wireTransitions(engine, clips, slideTransition(settings));
  writeSettings(engine, page, settings);
  fitBackdrop(engine, page);
}

/** Changes some settings of the slideshow, as one undo step. */
export function changeSettings(
  engine: CreativeEngine,
  page: number,
  change: Partial<SlideshowSettings>
): void {
  if ('photoDuration' in change) {
    newTimingRequest(engine);
  }
  applySettings(engine, page, { ...readSettings(engine, page), ...change });
  engine.editor.addUndoStep();
}

/** Gives one clip the style's filter and size. */
export function styleClip(
  engine: CreativeEngine,
  clip: number,
  page: number,
  style: MemoriesStyle
): void {
  // Only the filter of the style before goes. An effect that the user added
  // in the editor stays.
  const effects = engine.block.getEffects(clip);
  // From the last to the first, so a removal moves no index that follows.
  for (let index = effects.length - 1; index >= 0; index--) {
    const effect = effects[index];
    if (effect != null && engine.block.hasMetadata(effect, STYLE_EFFECT_KEY)) {
      engine.block.removeEffect(clip, index);
      engine.block.destroy(effect);
    }
  }
  applyEffects(engine, clip, style);
  applyMediaScale(engine, clip, page, style);
}

/**
 * Stretches the backdrop to the page, otherwise a longer montage outruns it
 * and its tail shows the black page.
 */
export function fitBackdrop(engine: CreativeEngine, page: number): void {
  const tracks = findTracks(engine);
  const backdrop = tracks == null ? undefined : findBackdrop(engine, tracks);
  if (backdrop == null) {
    return;
  }
  const duration = engine.block.getDuration(page);
  if (engine.block.getDuration(backdrop) !== duration) {
    engine.block.setDuration(backdrop, duration);
  }
}

function applyEffects(
  engine: CreativeEngine,
  block: number,
  style: MemoriesStyle
): void {
  if (style.adjustments.length === 0) {
    return;
  }
  const adjustments = engine.block.createEffect('adjustments');
  engine.block.setMetadata(adjustments, STYLE_EFFECT_KEY, style.id);
  engine.block.appendEffect(block, adjustments);
  for (const [property, value] of style.adjustments) {
    engine.block.setFloat(adjustments, property, value);
  }
}

/**
 * Sizes and centers a clip for the style's `mediaScale`. This sets the size
 * and position instead of a scale transform, so applying a style again never
 * compounds the scale. The Ken Burns zoom-out compensation is applied again
 * on top.
 */
function applyMediaScale(
  engine: CreativeEngine,
  block: number,
  page: number,
  style: MemoriesStyle
): void {
  const pageWidth = engine.block.getWidth(page);
  const pageHeight = engine.block.getHeight(page);
  const scale = Math.min(Math.max(style.mediaScale, 0.1), 1);
  engine.block.setWidth(block, pageWidth * scale);
  engine.block.setHeight(block, pageHeight * scale);
  engine.block.setPositionX(block, (pageWidth * (1 - scale)) / 2);
  engine.block.setPositionY(block, (pageHeight * (1 - scale)) / 2);
  prescaleForZoomOut(engine, block);
}

/**
 * Puts the slides on the beat of the song, once: a photo shows for the whole
 * number of beats that is closest to its time now, and the song starts so
 * that the middle of each transition is on a beat. Each slide starts a whole
 * number of beats after the first, so one start of the song fits every
 * transition.
 *
 * A later edit of the slideshow stays as the user made it, and can move the
 * transitions off the beat until the next call.
 *
 * Returns false, and changes nothing, without a song or without a clear beat.
 */
export async function matchBeat(
  engine: CreativeEngine,
  page: number,
  analyse: (uri: string) => Promise<Tempo | null> = analyseSong,
  /** The time per photo to round to beats. Default: the time now. */
  photoTime?: number,
  /** Asked after each wait. True leaves the slideshow as it is. */
  isStale: () => boolean = () => false
): Promise<boolean> {
  const [song] = engine.block.findByType('audio');
  if (song == null) {
    return false;
  }
  const tempo = await analyse(engine.block.getString(song, 'audio/fileURI'));
  // Another song can replace this one during the analysis.
  if (tempo == null || !engine.block.isValid(song) || isStale()) {
    return false;
  }
  // The engine takes the start of the song only once the song is loaded.
  await engine.block.forceLoadAVResource(song);
  const tracks = findTracks(engine);
  if (tracks == null || !engine.block.isValid(song) || isStale()) {
    return false;
  }
  const previous = readSettings(engine, page);
  const beats = beatsFor(photoTime ?? previous.photoDuration, tempo.period);
  const photoDuration = beats * tempo.period;
  const settings: SlideshowSettings = {
    ...previous,
    photoDuration,
    pace: 'beat',
    beat: { bpm: tempo.bpm, phase: tempo.phase, beats }
  };
  applySettings(engine, page, settings);
  // The title puts its lead before the slides, so the first transition is
  // later with a title. The transition of the new settings, because a short
  // time per photo also shortens the overlap.
  const firstCut =
    slidesStart(engine, tracks) +
    photoDuration +
    slideTransition(settings).duration / 2;
  const { period } = tempo;
  engine.block.setTrimOffset(
    song,
    (((tempo.phase - firstCut) % period) + period) % period
  );
  return true;
}

/**
 * Matches the beat again after an edit that moved the cuts, such as a new
 * transition time or a title card that came or went. It keeps the beats per
 * photo. Without the Beat pace it does nothing.
 */
export async function rematchBeat(
  engine: CreativeEngine,
  page: number,
  analyse: (uri: string) => Promise<Tempo | null> = analyseSong
): Promise<void> {
  const { pace, beat } = readSettings(engine, page);
  if (pace === 'beat' && beat != null) {
    await matchBeat(
      engine,
      page,
      analyse,
      (beat.beats * 60) / beat.bpm,
      timingWatch(engine)
    );
  }
}

/**
 * Sets the seconds two slides overlap, as one undo step. With the Beat pace
 * the slides match the song again, because every cut moves.
 */
export async function setTransitionDuration(
  engine: CreativeEngine,
  page: number,
  transitionDuration: number,
  analyse: (uri: string) => Promise<Tempo | null> = analyseSong
): Promise<void> {
  applySettings(engine, page, {
    ...readSettings(engine, page),
    transitionDuration
  });
  await rematchBeat(engine, page, analyse);
  engine.editor.addUndoStep();
}

/**
 * Goes back from the Beat pace to the Normal pace of the style, when the
 * slideshow has no song any more. Returns whether it changed the pace.
 */
export function leaveBeatWithoutSong(
  engine: CreativeEngine,
  page: number
): boolean {
  const settings = readSettings(engine, page);
  if (settings.pace !== 'beat' || engine.block.findByType('audio').length > 0) {
    return false;
  }
  const style = styleById(appliedStyleId(engine, page));
  applySettings(engine, page, {
    ...settings,
    photoDuration: pacedPhotoDuration(style, 'normal'),
    pace: 'normal',
    beat: undefined
  });
  return true;
}

/**
 * Follows a song that the user deleted in the timeline: a style brings no
 * song back, and the Beat pace goes back to Normal. Returns whether it
 * changed the page.
 */
export function settleWithoutSong(
  engine: CreativeEngine,
  page: number
): boolean {
  if (engine.block.findByType('audio').length > 0) {
    return false;
  }
  const isMarked = engine.block.hasMetadata(page, MUSIC_REMOVED_KEY);
  setMusicRemoved(engine, page, true);
  const hasLeftBeat = leaveBeatWithoutSong(engine, page);
  return hasLeftBeat || !isMarked;
}

/**
 * Follows a new or a removed song. With the Beat pace the slides match the
 * new song, or go back to the Normal pace without a song or a clear beat.
 * Another pace keeps its timing, and the last beat matching is forgotten.
 */
export async function followSong(
  engine: CreativeEngine,
  page: number,
  analyse: (uri: string) => Promise<Tempo | null> = analyseSong
): Promise<void> {
  const settings = readSettings(engine, page);
  if (settings.pace !== 'beat') {
    writeSettings(engine, page, { ...settings, beat: undefined });
    return;
  }
  const style = styleById(appliedStyleId(engine, page));
  const normal = pacedPhotoDuration(style, 'normal');
  const hasNewTiming = timingWatch(engine);
  const hasMatched = await matchBeat(
    engine,
    page,
    analyse,
    normal,
    hasNewTiming
  );
  if (!hasMatched && !hasNewTiming()) {
    applySettings(engine, page, {
      ...readSettings(engine, page),
      photoDuration: normal,
      pace: 'normal',
      beat: undefined
    });
  }
}

/**
 * Paints the persistent backdrop: hidden, a flat color, or a muted looping
 * clip.
 */
async function applyBackground(
  engine: CreativeEngine,
  backdrop: number,
  style: MemoriesStyle
): Promise<void> {
  const background = style.background;
  if (background.kind === 'none') {
    engine.block.setVisible(backdrop, false);
    return;
  }
  if (background.kind === 'solid') {
    const fill = ensureFill(engine, backdrop, 'color');
    engine.block.setColor(fill, 'fill/color/value', background.color);
    engine.block.setOpacity(backdrop, 1);
    engine.block.setVisible(backdrop, true);
    return;
  }
  const asset = await engine.asset.fetchAsset(
    STYLE_SOURCE_ID,
    background.assetId
  );
  const uri = asset?.meta?.uri;
  if (uri == null) {
    engine.block.setVisible(backdrop, false);
    return;
  }
  await paintClip(engine, backdrop, uri, background.opacity);
}

/**
 * Paints the backdrop with a muted clip that loops for the whole slideshow.
 * The backdrop is the only block above the black page, so `opacity` darkens
 * the clip.
 */
async function paintClip(
  engine: CreativeEngine,
  backdrop: number,
  uri: string,
  opacity: number
): Promise<void> {
  const fill = ensureFill(engine, backdrop, 'video');
  // Loading the same backdrop again costs a decode, so only a new source loads.
  if (engine.block.getString(fill, VIDEO_FILL_URI) !== uri) {
    engine.block.setString(fill, VIDEO_FILL_URI, uri);
    await engine.block.forceLoadAVResource(fill);
    // Another style applied during the load replaced this fill.
    if (!engine.block.isValid(fill)) {
      return;
    }
  }
  let sourceDuration = 0;
  try {
    sourceDuration = engine.block.getAVResourceTotalDuration(fill);
  } catch {
    // A backdrop that Undo restored is still loading, so its trim stays.
  }
  engine.block.setLooping(fill, true);
  engine.block.setMuted(fill, true);
  engine.block.setTrimOffset(fill, 0);
  if (sourceDuration > 0) {
    engine.block.setTrimLength(fill, sourceDuration);
  }
  engine.block.setOpacity(backdrop, Math.min(Math.max(opacity, 0), 1));
  engine.block.setVisible(backdrop, true);
}

/**
 * The block's fill when it already has `type`, otherwise a new fill of
 * `type`. The replaced fill is destroyed, so the backdrop can switch between
 * a color and a video without leaking.
 */
function ensureFill(
  engine: CreativeEngine,
  block: number,
  type: 'color' | 'video'
): number {
  const existing = engine.block.getFill(block);
  if (
    existing != null &&
    engine.block.getType(existing) === `//ly.img.ubq/fill/${type}`
  ) {
    return existing;
  }
  const fill = engine.block.createFill(type);
  engine.block.setFill(block, fill);
  if (existing != null) {
    engine.block.destroy(existing);
  }
  return fill;
}
