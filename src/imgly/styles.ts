/**
 * The catalog of styles. To add, remove or tune a style, edit `STYLES`;
 * `style-applier.ts` reads everything it needs from the style.
 *
 * The files a style needs, its looping backdrop and its thumbnail, come from
 * the `ly.img.memories.style` asset source. A style refers to them by ID.
 */

import type { CreativeEngine, RGBAColor } from '@cesdk/cesdk-js';

export type TransitionType = Parameters<
  CreativeEngine['block']['createTransition']
>[0];

/** How a photo moves while it shows. A video carries its own motion. */
export type SlideAnimation = 'ken_burns' | 'zoom' | 'pan' | 'none';

/** A style's blend, applied to every boundary in the montage. */
export interface MemoriesTransition {
  type: TransitionType;
  /** Seconds the two clips overlap. */
  duration: number;
  /** Sets the type's own properties, keyed `transition/{type}/{property}`. */
  configure?: (engine: CreativeEngine, transition: number) => void;
}

/** The backdrop a style paints behind media that is scaled below full-bleed. */
export type StyleBackground =
  | { kind: 'none' }
  | { kind: 'solid'; color: RGBAColor }
  /** A looping clip from the style asset source, dimmed against the black page. */
  | { kind: 'video'; assetId: string; opacity: number };

export interface MemoriesStyle {
  /** Stable lowercase identifier, also the asset ID of the style's thumbnail. */
  id: string;
  displayName: string;
  /** Typeface name as it appears in the `ly.img.typeface` asset source. */
  typeface: string;
  /** Preferred font sub-families, most preferred first. */
  fontWeights: string[];
  /** Adjustment effect properties and their values. */
  adjustments: [property: string, value: number][];
  /** How much of the page the media fills. 1 is full-bleed. */
  mediaScale: number;
  background: StyleBackground;
  titleColor: RGBAColor;
  /** Seconds from the start of one photo to the start of the next. */
  photoDuration: number;
  transition: MemoriesTransition;
  animation: SlideAnimation;
  /**
   * The song the style brings, as an asset ID of the `ly.img.audio` source.
   * A song that the user picked stays when the style changes.
   */
  songId: string;
}

const WHITE: RGBAColor = { r: 1, g: 1, b: 1, a: 1 };
const BLACK: RGBAColor = { r: 0, g: 0, b: 0, a: 1 };

/** Classic: clean modern sans, full-bleed media, no filter or backdrop. */
export const DEFAULT_STYLE: MemoriesStyle = {
  // The ID stays `default`, so scenes saved with it keep their style.
  id: 'default',
  displayName: 'Classic',
  typeface: 'Montserrat',
  fontWeights: ['SemiBold', 'Medium', 'Regular'],
  adjustments: [],
  mediaScale: 1,
  background: { kind: 'none' },
  titleColor: WHITE,
  photoDuration: 3.2,
  transition: { type: 'cross-fade', duration: 0.3 },
  animation: 'ken_burns',
  songId: 'ly.img.audio.elsewhere'
};

/** Black and white on a white backdrop, with black title type. */
const NOIR_STYLE: MemoriesStyle = {
  id: 'noir',
  displayName: 'Noir',
  typeface: 'Playfair Display',
  fontWeights: ['Bold', 'SemiBold'],
  adjustments: [
    ['effect/adjustments/saturation', -1],
    ['effect/adjustments/contrast', 0.15],
    ['effect/adjustments/clarity', 0.1]
  ],
  mediaScale: 0.8,
  background: { kind: 'solid', color: WHITE },
  titleColor: BLACK,
  photoDuration: 3.6,
  transition: { type: 'fade-to-black', duration: 1.2 },
  animation: 'ken_burns',
  songId: 'ly.img.audio.far_from_home'
};

/** A cool cast over a looping hologram backdrop. */
const HOLOGRAM_STYLE: MemoriesStyle = {
  id: 'hologram',
  displayName: 'Hologram',
  typeface: 'VT323',
  fontWeights: ['Regular'],
  adjustments: [
    ['effect/adjustments/temperature', -0.4],
    ['effect/adjustments/contrast', 0.1]
  ],
  mediaScale: 0.8,
  background: { kind: 'video', assetId: 'hologram', opacity: 0.5 },
  titleColor: WHITE,
  photoDuration: 2,
  animation: 'ken_burns',
  songId: 'ly.img.audio.trapped_in_the_upside_down',
  transition: {
    type: 'cross-warp',
    duration: 0.6,
    configure: (engine, transition) =>
      engine.block.setFloat(transition, 'transition/cross-warp/zoom', 0.85)
  }
};

/** A playful, saturated filter over a looping bubblegum backdrop. */
const BUBBLEGUM_STYLE: MemoriesStyle = {
  id: 'bubblegum',
  displayName: 'Bubblegum',
  typeface: 'Lobster Two',
  fontWeights: ['Bold', 'Regular'],
  adjustments: [
    ['effect/adjustments/saturation', 0.5],
    ['effect/adjustments/brightness', 0.05],
    ['effect/adjustments/contrast', 0.1]
  ],
  mediaScale: 0.8,
  background: { kind: 'video', assetId: 'bubblegum', opacity: 0.5 },
  titleColor: WHITE,
  photoDuration: 1.3,
  animation: 'zoom',
  songId: 'ly.img.audio.dance_harder',
  transition: {
    type: 'color-wipe',
    duration: 0.4,
    configure: (engine, transition) => {
      engine.block.setEnum(transition, 'transition/color-wipe/direction', 'Up');
      engine.block.setColor(transition, 'transition/color-wipe/color', {
        r: 1,
        g: 0.31,
        b: 0.64,
        a: 1
      });
    }
  }
};

/** All styles. The style library shows Classic first, then the order of `content.json`. */
export const STYLES: MemoriesStyle[] = [
  DEFAULT_STYLE,
  NOIR_STYLE,
  HOLOGRAM_STYLE,
  BUBBLEGUM_STYLE
];

/** The style with `id`, or the default style. */
export function styleById(id: string): MemoriesStyle {
  return STYLES.find((style) => style.id === id) ?? DEFAULT_STYLE;
}
