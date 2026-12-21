/**
 * The slide animations and the transitions as asset sources, so their
 * panels show them as picture cards, as the editor's own animation and
 * transition libraries do. A card sets the motion of the whole slideshow,
 * not of one clip, so these are sources of the kit and not the editor's.
 *
 * The cards use the editor's own thumbnails, from its asset folder.
 */

import type { CreativeEngine } from '@cesdk/cesdk-js';

import type { SlideAnimation, TransitionType } from './styles';

export const ANIMATION_SOURCE_ID = 'ly.img.memories.animation';
export const TRANSITION_SOURCE_ID = 'ly.img.memories.transition';

const ANIMATIONS: { id: SlideAnimation; label: string }[] = [
  { id: 'ken_burns', label: 'Ken Burns' },
  { id: 'zoom', label: 'Zoom' },
  { id: 'pan', label: 'Pan' },
  { id: 'none', label: 'None' }
];

/**
 * The transitions the panel offers. Each style's own transition is one of
 * them. The names are short, so they fit under a small card.
 */
const TRANSITIONS: { id: TransitionType; label: string }[] = [
  { id: 'cross-fade', label: 'Fade' },
  { id: 'cross-blur', label: 'Blur' },
  { id: 'cross-zoom', label: 'Zoom' },
  { id: 'cross-warp', label: 'Warp' },
  { id: 'push', label: 'Push' },
  { id: 'slide', label: 'Slide' },
  { id: 'color-wipe', label: 'Wipe' },
  { id: 'fade-to-black', label: 'Black' }
];

/** The card of "None": the crossed-out circle of the editor's libraries. */
export const NONE_CARD = {
  type: 'svgVectorPath',
  viewBox: '0 0 24 24',
  width: 40,
  height: 40,
  d: 'M3 12a9 9 0 1 1 18 0 9 9 0 0 1-18 0Zm3.394 4.192a7 7 0 0 1 9.799-9.799l-9.8 9.8Zm1.414 1.414a7 7 0 0 0 9.799-9.799l-9.8 9.8Z',
  fillRule: 'evenodd',
  clipRule: 'evenodd'
} as const;

/** The name of an animation, for the row that opens its library. */
export function animationName(id: SlideAnimation): string {
  return ANIMATIONS.find((animation) => animation.id === id)?.label ?? id;
}

/** The name of a transition, for the row that opens its library. */
export function transitionName(id: TransitionType): string {
  return TRANSITIONS.find((transition) => transition.id === id)?.label ?? id;
}

/** Registers the animation and transition sources. */
export function registerMotionAssetSources(engine: CreativeEngine): void {
  // The editor's asset folder, with a trailing slash.
  const base = engine.editor.getSetting('basePath').replace(/\/?$/, '/');
  // "None" has no thumbnail: its card draws a crossed-out circle instead.
  const animationThumb = (id: SlideAnimation) =>
    id === 'none' ? undefined : `${base}ly.img.animation/thumbnails/${id}.png`;
  engine.asset.addLocalSource(ANIMATION_SOURCE_ID);
  for (const { id, label } of ANIMATIONS) {
    engine.asset.addAssetToSource(ANIMATION_SOURCE_ID, {
      id,
      label: { en: label },
      meta: { thumbUri: animationThumb(id) }
    });
  }
  engine.asset.addLocalSource(TRANSITION_SOURCE_ID);
  for (const { id, label } of TRANSITIONS) {
    engine.asset.addAssetToSource(TRANSITION_SOURCE_ID, {
      id,
      label: { en: label },
      meta: { thumbUri: `${base}ly.img.transitions/thumbnails/${id}.png` }
    });
  }
}
