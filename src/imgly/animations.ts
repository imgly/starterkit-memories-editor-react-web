/**
 * The slide animations of the slideshow. This is the file to edit.
 *
 * A slide's motion is one move that runs the whole clip, such as a slow Ken
 * Burns drift or a slow zoom, or a short move at its start. The blend into the next slide is the transition, not
 * an animation, so a slide needs no out-animation.
 *
 * A recipe builds a fresh engine animation on each call. An engine animation
 * belongs to one block, so sharing one between slides re-points it to the
 * newest slide only.
 */

import type { CreativeEngine } from '@cesdk/cesdk-js';

import type { SlideAnimation } from './styles';

/** Builds an animation that runs `duration` seconds. */
export type AnimationRecipe = (
  engine: CreativeEngine,
  duration: number
) => number;

/**
 * One slow Ken Burns across the whole clip, at a constant rate. An eased
 * curve spends its speed early or late, so the photo lurches and then crawls.
 *
 * `animation/ken_burns/fade` stays at its `false` default, otherwise both
 * clips are semi-transparent through the transition and the backdrop shows.
 */
const kenBurnsDrift: AnimationRecipe = (engine, duration) => {
  const animation = engine.block.createAnimation('ken_burns');
  engine.block.setDuration(animation, duration);
  engine.block.setFloat(animation, 'animation/ken_burns/zoomIntensity', 0.2);
  // A full crop-length of travel reads as the photo sliding past.
  engine.block.setFloat(
    animation,
    'animation/ken_burns/travelDistanceRatio',
    0.3
  );
  engine.block.setEnum(animation, 'animationEasing', 'Linear');
  return animation;
};

/**
 * One slow zoom into the photo across the whole clip, at a constant rate.
 * `animation/crop_zoom/fade` is off for the same reason as the Ken Burns fade.
 */
const slowZoom: AnimationRecipe = (engine, duration) => {
  const animation = engine.block.createAnimation('crop_zoom');
  engine.block.setDuration(animation, duration);
  engine.block.setFloat(animation, 'animation/crop_zoom/scale', 1.2);
  engine.block.setBool(animation, 'animation/crop_zoom/fade', false);
  engine.block.setEnum(animation, 'animationEasing', 'Linear');
  return animation;
};

/**
 * One slow pan across the photo, without a zoom: the Ken Burns move with its
 * travel only.
 */
const slowPan: AnimationRecipe = (engine, duration) => {
  const animation = engine.block.createAnimation('ken_burns');
  engine.block.setDuration(animation, duration);
  engine.block.setFloat(animation, 'animation/ken_burns/zoomIntensity', 0);
  engine.block.setFloat(
    animation,
    'animation/ken_burns/travelDistanceRatio',
    0.6
  );
  engine.block.setEnum(animation, 'animationEasing', 'Linear');
  return animation;
};

/** The recipe of each slide animation. `none` has no recipe. */
export const SLIDE_ANIMATIONS: Record<
  Exclude<SlideAnimation, 'none'>,
  AnimationRecipe
> = {
  ken_burns: kenBurnsDrift,
  zoom: slowZoom,
  pan: slowPan
};
