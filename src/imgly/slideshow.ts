/**
 * The settings of the whole slideshow: how long a photo shows, how two slides
 * blend and how a photo moves. Each style brings its own, and the Style panel
 * changes them. They are page metadata, so Undo and Redo restore them with
 * the scene.
 */

import type { CreativeEngine } from '@cesdk/cesdk-js';

import { DEFAULT_STYLE, STYLES } from './styles';
import type {
  MemoriesStyle,
  MemoriesTransition,
  SlideAnimation,
  TransitionType
} from './styles';

/**
 * How fast the photos change. The first three scale the style's own time per
 * photo, so a quick style stays quicker than a slow one. `beat` keeps the
 * style's time and rounds it to whole beats of the song.
 */
export type Pace = 'relaxed' | 'normal' | 'lively' | 'beat';

export const PACES: Pace[] = ['relaxed', 'normal', 'lively', 'beat'];

const PACE_FACTOR: Record<Pace, number> = {
  relaxed: 1.4,
  normal: 1,
  lively: 0.7,
  beat: 1
};

/** Seconds a photo shows at `pace` in `style`, before any beat rounding. */
export function pacedPhotoDuration(style: MemoriesStyle, pace: Pace): number {
  return Math.round(style.photoDuration * PACE_FACTOR[pace] * 10) / 10;
}

export interface SlideshowSettings {
  /** Seconds from the start of one photo to the start of the next. */
  photoDuration: number;
  transitionType: TransitionType;
  /** Seconds two slides overlap. */
  transitionDuration: number;
  animation: SlideAnimation;
  /**
   * The Pace button that set `photoDuration`. Undefined after a time typed in
   * the Timing section, so no Pace button shows as active then.
   */
  pace?: Pace;
  /**
   * What the Beat pace last set: the tempo of the song, the seconds from
   * its start to its first beat, and how many beats a photo shows.
   * `photoDuration` is that many beats then. While the pace is Beat, a new
   * style or a new song matches again; another pace or a typed time takes it
   * away.
   */
  beat?: { bpm: number; phase: number; beats: number };
}

const SETTINGS_KEY = 'ly.img.memories.settings';

/** The settings a style brings. */
export function styleSettings(
  style: MemoriesStyle,
  pace: Pace = 'normal'
): SlideshowSettings {
  return {
    photoDuration: pacedPhotoDuration(style, pace),
    pace,
    transitionType: style.transition.type,
    transitionDuration: style.transition.duration,
    animation: style.animation
  };
}

/** The settings the scene carries, those of the default style until one is written. */
export function readSettings(
  engine: CreativeEngine,
  page: number
): SlideshowSettings {
  return engine.block.hasMetadata(page, SETTINGS_KEY)
    ? JSON.parse(engine.block.getMetadata(page, SETTINGS_KEY))
    : styleSettings(DEFAULT_STYLE);
}

export function writeSettings(
  engine: CreativeEngine,
  page: number,
  settings: SlideshowSettings
): void {
  engine.block.setMetadata(page, SETTINGS_KEY, JSON.stringify(settings));
}

/**
 * Seconds two slides overlap. The engine cuts an overlap to half of the
 * shorter clip, so the overlap never exceeds the time a photo shows alone.
 */
function overlap(settings: SlideshowSettings): number {
  return Math.min(settings.transitionDuration, settings.photoDuration);
}

/**
 * Seconds a slide lasts. It is longer than `photoDuration` by the overlap,
 * so a new photo starts every `photoDuration` seconds.
 */
export function slideDuration(settings: SlideshowSettings): number {
  return settings.photoDuration + overlap(settings);
}

/**
 * The blend between two slides. A transition type that a style uses keeps
 * that style's properties, such as the color of the Bubblegum wipe.
 */
export function slideTransition(
  settings: SlideshowSettings
): MemoriesTransition {
  const type = settings.transitionType;
  return {
    type,
    duration: overlap(settings),
    configure: STYLES.find((style) => style.transition.type === type)
      ?.transition.configure
  };
}
