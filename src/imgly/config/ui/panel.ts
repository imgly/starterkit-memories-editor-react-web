/**
 * Panel Configuration - Inspector Panel and Asset Library Panel
 *
 * Configure panel positioning (start/end) and floating state.
 * Panels can be docked to push the canvas or float over it.
 *
 * ## Panel IDs
 *
 * - `'ly.img.panel.inspector'` - Inspector panel (block properties)
 * - `'ly.img.panel.assetLibrary'` - Asset library panel
 *
 * ## Panel Options
 *
 * - **Slot**: `'ly.img.panels.start'` | `'ly.img.panels.end'` | `'ly.img.panels.bottom'`
 * - **Floating**: `true` (float over canvas) | `false` (push canvas)
 *
 * @see https://img.ly/docs/cesdk/js/user-interface/ui-extensions/create-custom-panel-d87b83/
 */

import type CreativeEditorSDK from '@cesdk/cesdk-js';

import { MEDIA_PANEL_ID } from './mediaPanel';
import { MUSIC_PANEL_ID } from './musicPanel';
import {
  ANIMATION_PANEL_ID,
  STYLE_PANEL_ID,
  TRANSITION_PANEL_ID
} from './stylePanel';

/**
 * Configure panel positioning and behavior.
 *
 * @param cesdk - The CreativeEditorSDK instance to configure
 */
export function setupPanels(cesdk: CreativeEditorSDK): void {
  // ============================================================================
  // INSPECTOR PANEL
  // Configure the block properties panel
  // ============================================================================

  // #region Inspector Panel
  cesdk.panels.configure('ly.img.panel.inspector', {
    // 'ly.img.panels.start' | 'ly.img.panels.end' | 'ly.img.panels.bottom'
    // A function picks the slot per layout; 'compact' is a phone-sized editor
    slot: ({ layout }) =>
      layout === 'compact' ? 'ly.img.panels.bottom' : 'ly.img.panels.start',
    // true floats over the canvas, false pushes it aside
    floating: false
  });
  // #endregion

  // ============================================================================
  // ASSETS PANEL
  // Configure the asset library panel
  // ============================================================================

  // #region Assets Panel
  cesdk.panels.configure('ly.img.panel.assetLibrary', {
    // 'ly.img.panels.start' | 'ly.img.panels.end' | 'ly.img.panels.bottom'
    // A function picks the slot per layout; 'compact' is a phone-sized editor
    slot: ({ layout }) =>
      layout === 'compact' ? 'ly.img.panels.bottom' : 'ly.img.panels.start',
    // true floats over the canvas, false pushes it aside
    floating: false
  });
  // #endregion

  // ============================================================================
  // STYLE, MOTION, PHOTOS AND MUSIC PANELS
  // The kit's own panels, in the slot of the asset library
  // ============================================================================

  for (const panelId of [
    STYLE_PANEL_ID,
    ANIMATION_PANEL_ID,
    TRANSITION_PANEL_ID,
    MEDIA_PANEL_ID,
    MUSIC_PANEL_ID
  ]) {
    cesdk.panels.configure(panelId, {
      slot: ({ layout }) =>
        layout === 'compact' ? 'ly.img.panels.bottom' : 'ly.img.panels.start',
      floating: false
    });
  }
}
