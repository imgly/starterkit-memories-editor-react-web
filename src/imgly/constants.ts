/**
 * The values that time, size and title the slideshow. Change these to retime
 * or resize the montage.
 */

/** The slideshow page size. Portrait; square is 1080 x 1080, landscape 1920 x 1080. */
export const PAGE_WIDTH = 1080;
export const PAGE_HEIGHT = 1920;

/** Seconds the title card stays on screen. */
export const TITLE_DURATION = 3;
/** Seconds the slideshow holds after the last slide, when it has a title. */
export const TAIL_DURATION = 1;
export const TITLE_FONT_SIZE = 48;

/** Images flashed over the title. */
export const BURST_IMAGE_COUNT = 10;
/** One flash of the burst lasts a sixth of this fraction of the title duration. */
export const BURST_TITLE_FRACTION = 0.9;

/** Milliseconds the loading screen stays at least, so that it does not flash. */
export const MINIMUM_LOADING_MS = 2000;

/** The title of a slideshow when the user gave none. Clear it in the Style panel to hide the title card. */
export const DEFAULT_TITLE = 'My Memories';

/** The editor's source of uploaded audio. The kit adds its demo songs to it. */
export const SONG_SOURCE_ID = 'ly.img.audio.upload';
